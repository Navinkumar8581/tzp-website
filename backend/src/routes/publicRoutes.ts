import { Router } from 'express';
import { pool } from '../config/db.js';
import { admissionRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { admissionSubmitSchema } from '../validators/schemas.js';
import { getAccessUrl } from '../services/storageService.js';
import { AppError, sendSuccess } from '../utils/errors.js';
import { sha256 } from '../utils/security.js';
import crypto from 'node:crypto';

export const publicRouter = Router();

function parseJsonSafe<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

function formatCourse(row: Record<string, unknown>) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    category: row.category,
    short_description: row.short_description,
    detailed_description: row.detailed_description,
    duration: row.duration || null,
    eligibility: row.eligibility || null,
    fee_display: row.fee_visible ? row.fee_display || null : null,
    fee_visible: Boolean(row.fee_visible),
    syllabus: parseJsonSafe<string[]>(row.syllabus_json, []),
    highlights: parseJsonSafe<string[]>(row.highlights_json, []),
    image_url: row.image_url || null,
    display_order: row.display_order,
    is_featured: Boolean(row.is_featured),
  };
}

// Combined site settings, content & announcements for initial public shell
publicRouter.get('/site-data', async (_req, res, next) => {
  try {
    const [contactRows] = await pool.query('SELECT * FROM contact_settings WHERE id = 1 LIMIT 1');
    const [contentRows] = await pool.query('SELECT content_key, content_value, content_json FROM website_content');
    const [announcementRows] = await pool.query(
      `SELECT id, title, message, link_url, display_order
       FROM announcements
       WHERE is_published = 1
         AND target_audience IN ('ALL', 'PUBLIC')
         AND (starts_at IS NULL OR starts_at <= NOW())
         AND (ends_at IS NULL OR ends_at >= NOW())
       ORDER BY display_order ASC, created_at DESC
       LIMIT 10`
    );

    const contactRaw = (contactRows as Array<Record<string, unknown>>)[0] ?? null;
    const contact = contactRaw
      ? {
          institute_name: contactRaw.institute_name,
          short_name: contactRaw.short_name,
          director_name: contactRaw.director_name,
          institute_type: contactRaw.institute_type,
          phone_number: contactRaw.phone_number,
          whatsapp_number: contactRaw.whatsapp_number,
          email: contactRaw.email,
          address: contactRaw.address,
          google_maps_link: contactRaw.google_maps_link,
          google_maps_embed_url: contactRaw.google_maps_embed_url || null,
          social_links: parseJsonSafe<Record<string, string | null>>(contactRaw.social_links_json, {}),
        }
      : null;

    const content: Record<string, unknown> = {};
    for (const row of contentRows as Array<{ content_key: string; content_value: string | null; content_json: unknown }>) {
      content[row.content_key] =
        row.content_json !== null && row.content_json !== undefined
          ? parseJsonSafe(row.content_json, null)
          : row.content_value;
    }

    sendSuccess(res, {
      contact,
      content,
      announcements: announcementRows,
    });
  } catch (err) {
    next(err);
  }
});

// Public Computer Courses (Published ONLY)
publicRouter.get('/computer-courses', async (req, res, next) => {
  try {
    const featured = req.query.featured === 'true';
    const sql = featured
      ? `SELECT * FROM computer_courses WHERE status = 'published' AND is_featured = 1 ORDER BY display_order ASC, id ASC`
      : `SELECT * FROM computer_courses WHERE status = 'published' ORDER BY display_order ASC, id ASC`;
    const [rows] = await pool.query(sql);
    sendSuccess(res, (rows as Array<Record<string, unknown>>).map(formatCourse));
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/computer-courses/:slug', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM computer_courses WHERE slug = ? AND status = 'published' LIMIT 1`,
      [req.params.slug]
    );
    const row = (rows as Array<Record<string, unknown>>)[0];
    if (!row) throw new AppError(404, 'Computer course not found.', 'COURSE_NOT_FOUND');
    sendSuccess(res, formatCourse(row));
  } catch (err) {
    next(err);
  }
});

// Public Coaching Classes (SEPARATE from Computer Courses!)
publicRouter.get('/coaching-classes', async (_req, res, next) => {
  try {
    const [classes] = await pool.query(
      `SELECT * FROM coaching_classes WHERE status = 'published' ORDER BY display_order ASC, id ASC`
    );
    const [subjects] = await pool.query(
      `SELECT id, coaching_class_id, name, display_order FROM coaching_subjects WHERE is_active = 1 ORDER BY display_order ASC, id ASC`
    );

    const subjectMap = new Map<number, Array<{ id: number; name: string }>>();
    for (const s of subjects as Array<{ id: number; coaching_class_id: number; name: string }>) {
      const list = subjectMap.get(s.coaching_class_id) ?? [];
      list.push({ id: s.id, name: s.name });
      subjectMap.set(s.coaching_class_id, list);
    }

    const result = (classes as Array<Record<string, unknown>>).map((row) => ({
      id: row.id,
      title: row.title,
      slug: row.slug,
      track: row.track,
      class_range: row.class_range,
      boards: parseJsonSafe<string[]>(row.boards_json, []),
      short_description: row.short_description,
      detailed_description: row.detailed_description,
      highlights: parseJsonSafe<string[]>(row.highlights_json, []),
      image_url: row.image_url || null,
      display_order: row.display_order,
      subjects: subjectMap.get(row.id as number) ?? [],
    }));

    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

// Public Permanent Redirect for Branding / Hero Images (safe for Private Backblaze B2 buckets!)
publicRouter.get('/media/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!id || id < 1) throw new AppError(400, 'Invalid media ID.', 'INVALID_ID');

    const [rows] = await pool.query(
      `SELECT storage_provider, object_key, public_url
       FROM media_assets
       WHERE id = ? AND visibility = 'public' AND category IN ('logo', 'hero')
       LIMIT 1`,
      [id]
    );
    const row = (rows as Array<Record<string, unknown>>)[0];
    if (!row) throw new AppError(404, 'Media asset not found.', 'NOT_FOUND');

    const signedUrl = await getAccessUrl({
      storageProvider: row.storage_provider as 'b2' | 'local',
      objectKey: row.object_key as string,
      publicUrl: (row.public_url as string) || null,
    });

    res.setHeader('Cache-Control', 'public, max-age=300');
    res.redirect(302, signedUrl);
  } catch (err) {
    next(err);
  }
});

// Public Gallery (Published ONLY, no B2 private credentials!)
publicRouter.get('/gallery', async (req, res, next) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));
    const offset = (page - 1) * limit;

    const validCategories = ['Institute', 'Classroom', 'Computer Lab', 'Students', 'Events', 'Achievements'];
    const hasCategory = validCategories.includes(category);

    const whereClause = hasCategory
      ? `WHERE g.status = 'published' AND g.category = ?`
      : `WHERE g.status = 'published'`;
    const params: unknown[] = hasCategory ? [category] : [];

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM gallery_items g ${whereClause}`,
      params
    );
    const total = Number((countRows as Array<{ total: number }>)[0]?.total ?? 0);

    const [rows] = await pool.query(
      `SELECT g.id, g.title, g.caption, g.category, g.alt_text, g.media_type, g.sort_order, g.created_at,
              m.storage_provider, m.object_key, m.public_url, m.mime_type, m.file_size_bytes
       FROM gallery_items g
       INNER JOIN media_assets m ON m.id = g.media_asset_id
       ${whereClause}
       ORDER BY g.sort_order ASC, g.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const items = await Promise.all(
      (rows as Array<Record<string, unknown>>).map(async (row) => {
        const url = await getAccessUrl({
          storageProvider: row.storage_provider as 'b2' | 'local',
          objectKey: row.object_key as string,
          publicUrl: (row.public_url as string) || null,
        });
        return {
          id: row.id,
          title: row.title,
          caption: row.caption,
          category: row.category,
          alt_text: row.alt_text,
          media_type: row.media_type,
          url,
          mime_type: row.mime_type,
          created_at: row.created_at,
        };
      })
    );

    sendSuccess(res, items, 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    next(err);
  }
});

// Public TZP Library Structure (NO student login required!)
publicRouter.get('/library/structure', async (_req, res, next) => {
  try {
    const [classes] = await pool.query(
      `SELECT lc.id, lc.track, lc.name, lc.slug, lc.description, lc.display_order,
              COUNT(CASE WHEN r.status = 'published' THEN 1 END) AS resource_count
       FROM library_classes lc
       LEFT JOIN library_resources r ON r.library_class_id = lc.id
       WHERE lc.is_active = 1
       GROUP BY lc.id
       ORDER BY lc.track ASC, lc.display_order ASC, lc.id ASC`
    );
    const [subjects] = await pool.query(
      `SELECT ls.id, ls.library_class_id, ls.name, ls.slug, ls.display_order,
              COUNT(CASE WHEN r.status = 'published' THEN 1 END) AS resource_count
       FROM library_subjects ls
       LEFT JOIN library_resources r ON r.library_subject_id = ls.id
       WHERE ls.is_active = 1
       GROUP BY ls.id
       ORDER BY ls.display_order ASC, ls.id ASC`
    );
    const [chapters] = await pool.query(
      `SELECT lch.id, lch.library_class_id, lch.library_subject_id, lch.title, lch.chapter_number, lch.display_order,
              COUNT(CASE WHEN r.status = 'published' THEN 1 END) AS resource_count
       FROM library_chapters lch
       LEFT JOIN library_resources r ON r.library_chapter_id = lch.id
       WHERE lch.is_active = 1
       GROUP BY lch.id
       ORDER BY lch.display_order ASC, lch.chapter_number ASC, lch.id ASC`
    );
    const [statsRows] = await pool.query(
      `SELECT
         COUNT(*) AS total_resources,
         SUM(CASE WHEN file_type = 'PDF' THEN 1 ELSE 0 END) AS total_pdf,
         SUM(CASE WHEN file_type IN ('PPT', 'PPTX') THEN 1 ELSE 0 END) AS total_ppt,
         COALESCE(SUM(download_count), 0) AS total_downloads
       FROM library_resources
       WHERE status = 'published'`
    );
    const s = (statsRows as Array<Record<string, unknown>>)[0] ?? {};
    sendSuccess(res, {
      classes,
      subjects,
      chapters,
      stats: {
        total_resources: Number(s.total_resources ?? 0),
        total_pdf: Number(s.total_pdf ?? 0),
        total_ppt: Number(s.total_ppt ?? 0),
        total_downloads: Number(s.total_downloads ?? 0),
      },
    });
  } catch (err) {
    next(err);
  }
});

// Public TZP Library Resources (Published ONLY!)
publicRouter.get('/library/resources', async (req, res, next) => {
  try {
    const track = req.query.track === 'school' || req.query.track === 'computer' ? req.query.track : '';
    const classId = Number(req.query.classId) || 0;
    const subjectId = Number(req.query.subjectId) || 0;
    const chapterId = Number(req.query.chapterId) || 0;
    const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const fileType =
      req.query.fileType === 'PDF' || req.query.fileType === 'PPT' || req.query.fileType === 'PPTX'
        ? req.query.fileType
        : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
    const offset = (page - 1) * limit;
    const sortKey = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const orderByMap: Record<string, string> = {
      newest: 'COALESCE(r.published_at, r.created_at) DESC, r.id DESC',
      oldest: 'COALESCE(r.published_at, r.created_at) ASC, r.id ASC',
      popular: 'r.download_count DESC, COALESCE(r.published_at, r.created_at) DESC',
      title_asc: 'r.title ASC, r.id DESC',
      size_asc: 'r.file_size_bytes ASC, r.id DESC',
      size_desc: 'r.file_size_bytes DESC, r.id DESC',
    };
    const orderBy = orderByMap[sortKey] ?? orderByMap.newest;

    const conditions: string[] = [`r.status = 'published'`];
    const params: unknown[] = [];

    if (track) {
      conditions.push('r.track = ?');
      params.push(track);
    }
    if (classId > 0) {
      conditions.push('r.library_class_id = ?');
      params.push(classId);
    }
    if (subjectId > 0) {
      conditions.push('r.library_subject_id = ?');
      params.push(subjectId);
    }
    if (chapterId > 0) {
      conditions.push('r.library_chapter_id = ?');
      params.push(chapterId);
    }
    if (fileType) {
      conditions.push('r.file_type = ?');
      params.push(fileType);
    }
    if (search) {
      conditions.push('(r.title LIKE ? OR r.description LIKE ? OR lc.name LIKE ? OR ls.name LIKE ? OR lch.title LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM library_resources r
       INNER JOIN library_classes lc ON lc.id = r.library_class_id
       LEFT JOIN library_subjects ls ON ls.id = r.library_subject_id
       LEFT JOIN library_chapters lch ON lch.id = r.library_chapter_id
       ${where}`,
      params
    );
    const total = Number((countRows as Array<{ total: number }>)[0]?.total ?? 0);

    const [rows] = await pool.query(
      `SELECT r.id, r.title, r.description, r.track, r.file_type, r.file_size_bytes,
              r.library_class_id, r.library_subject_id, r.library_chapter_id,
              r.download_count, r.published_at, r.created_at,
              lc.name AS class_name,
              ls.name AS subject_name,
              lch.title AS chapter_title,
              lch.chapter_number,
              m.original_filename
       FROM library_resources r
       INNER JOIN library_classes lc ON lc.id = r.library_class_id
       INNER JOIN media_assets m ON m.id = r.media_asset_id
       LEFT JOIN library_subjects ls ON ls.id = r.library_subject_id
       LEFT JOIN library_chapters lch ON lch.id = r.library_chapter_id
       ${where}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    sendSuccess(res, rows, 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    next(err);
  }
});

// Public Cross-Level Library Search (classes, subjects, chapters, courses & materials)
publicRouter.get('/library/search', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    if (!q) {
      sendSuccess(res, []);
      return;
    }
    const like = `%${q}%`;

    const [classMatches] = await pool.query(
      `SELECT lc.id, lc.track, lc.name, lc.description,
              COUNT(CASE WHEN r.status = 'published' THEN 1 END) AS resource_count
       FROM library_classes lc
       LEFT JOIN library_resources r ON r.library_class_id = lc.id
       WHERE lc.is_active = 1 AND (lc.name LIKE ? OR COALESCE(lc.description, '') LIKE ?)
       GROUP BY lc.id
       ORDER BY lc.track ASC, lc.display_order ASC
       LIMIT 20`,
      [like, like]
    );

    const [subjectMatches] = await pool.query(
      `SELECT ls.id, ls.library_class_id, ls.name, lc.track, lc.name AS class_name
       FROM library_subjects ls
       INNER JOIN library_classes lc ON lc.id = ls.library_class_id
       WHERE ls.is_active = 1 AND lc.is_active = 1 AND ls.name LIKE ?
       ORDER BY ls.display_order ASC
       LIMIT 25`,
      [like]
    );

    const [chapterMatches] = await pool.query(
      `SELECT lch.id, lch.library_class_id, lch.library_subject_id, lch.title, lch.chapter_number,
              lc.track, lc.name AS class_name, ls.name AS subject_name
       FROM library_chapters lch
       INNER JOIN library_classes lc ON lc.id = lch.library_class_id
       LEFT JOIN library_subjects ls ON ls.id = lch.library_subject_id
       WHERE lch.is_active = 1 AND lc.is_active = 1
         AND (lch.title LIKE ? OR CONCAT(COALESCE(lch.chapter_number, ''), ' ', lch.title) LIKE ?)
       ORDER BY lch.display_order ASC, lch.chapter_number ASC
       LIMIT 30`,
      [like, like]
    );

    const [materialMatches] = await pool.query(
      `SELECT r.id, r.title, r.description, r.track, r.file_type, r.file_size_bytes,
              r.library_class_id, r.library_subject_id, r.library_chapter_id, r.download_count,
              lc.name AS class_name, ls.name AS subject_name, lch.title AS chapter_title, lch.chapter_number,
              m.original_filename
       FROM library_resources r
       INNER JOIN library_classes lc ON lc.id = r.library_class_id
       INNER JOIN media_assets m ON m.id = r.media_asset_id
       LEFT JOIN library_subjects ls ON ls.id = r.library_subject_id
       LEFT JOIN library_chapters lch ON lch.id = r.library_chapter_id
       WHERE r.status = 'published'
         AND (r.title LIKE ? OR COALESCE(r.description, '') LIKE ? OR m.original_filename LIKE ?)
       ORDER BY COALESCE(r.published_at, r.created_at) DESC
       LIMIT 40`,
      [like, like, like]
    );

    const results: Array<Record<string, unknown>> = [];

    for (const row of classMatches as Array<Record<string, unknown>>) {
      results.push({
        kind: row.track === 'computer' ? 'course' : 'class',
        id: row.id,
        track: row.track,
        title: row.name,
        detail: `${row.track === 'computer' ? 'Computer Courses' : 'Academic'} • ${Number(row.resource_count || 0)} files`,
        class_id: row.id,
        subject_id: null,
        chapter_id: null,
      });
    }

    for (const row of subjectMatches as Array<Record<string, unknown>>) {
      results.push({
        kind: 'subject',
        id: row.id,
        track: row.track,
        title: row.name,
        detail: `${row.track === 'computer' ? 'Computer Courses' : 'Academic'} • ${row.class_name}`,
        class_id: row.library_class_id,
        subject_id: row.id,
        chapter_id: null,
      });
    }

    for (const row of chapterMatches as Array<Record<string, unknown>>) {
      const prefix = row.chapter_number ? `${row.chapter_number}. ` : '';
      const parts = [row.class_name, row.subject_name].filter(Boolean).join(' • ');
      results.push({
        kind: row.track === 'computer' ? 'module' : 'chapter',
        id: row.id,
        track: row.track,
        title: `${prefix}${row.title}`,
        detail: parts || (row.track === 'computer' ? 'Computer Courses' : 'Academic'),
        class_id: row.library_class_id,
        subject_id: row.library_subject_id,
        chapter_id: row.id,
      });
    }

    for (const row of materialMatches as Array<Record<string, unknown>>) {
      const chapterLabel = row.chapter_title
        ? `${row.chapter_number ? `${row.chapter_number}. ` : ''}${row.chapter_title}`
        : null;
      const parts = [row.class_name, row.subject_name, chapterLabel, row.file_type].filter(Boolean).join(' • ');
      results.push({
        kind: 'material',
        id: row.id,
        track: row.track,
        title: row.title,
        detail: parts,
        class_id: row.library_class_id,
        subject_id: row.library_subject_id,
        chapter_id: row.library_chapter_id,
        file_type: row.file_type,
        file_size_bytes: row.file_size_bytes,
        download_count: row.download_count,
        class_name: row.class_name,
        subject_name: row.subject_name,
        chapter_title: row.chapter_title,
        original_filename: row.original_filename,
      });
    }

    sendSuccess(res, results.slice(0, 100));
  } catch (err) {
    next(err);
  }
});

// Public Resource Preview / Download Access URL
publicRouter.get('/library/resources/:id/access', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!id || id < 1) throw new AppError(400, 'Invalid resource ID.', 'INVALID_ID');
    const mode = req.query.mode === 'download' ? 'download' : 'preview';

    const [rows] = await pool.query(
      `SELECT r.id, r.title, r.file_type, m.storage_provider, m.object_key, m.public_url, m.original_filename
       FROM library_resources r
       INNER JOIN media_assets m ON m.id = r.media_asset_id
       WHERE r.id = ? AND r.status = 'published'
       LIMIT 1`,
      [id]
    );
    const row = (rows as Array<Record<string, unknown>>)[0];
    if (!row) throw new AppError(404, 'Library resource not found or unavailable.', 'NOT_FOUND');

    const url = await getAccessUrl({
      storageProvider: row.storage_provider as 'b2' | 'local',
      objectKey: row.object_key as string,
      publicUrl: (row.public_url as string) || null,
      downloadFilename: row.original_filename as string,
      forceAttachment: mode === 'download',
    });

    if (mode === 'download') {
      await pool.query('UPDATE library_resources SET download_count = download_count + 1 WHERE id = ?', [
        id,
      ]);
    }

    sendSuccess(res, {
      id: row.id,
      title: row.title,
      file_type: row.file_type,
      url,
      mode,
    });
  } catch (err) {
    next(err);
  }
});

// Public Online Admission Submission (NO public GET of applicant records!)
publicRouter.post(
  '/admissions',
  admissionRateLimiter,
  validateBody(admissionSubmitSchema),
  async (req, res, next) => {
    try {
      const body = req.body;

      // Duplicate submission protection within last 10 minutes
      const fingerprint = sha256(
        `${body.student_full_name.toLowerCase()}|${body.student_mobile}|${body.admission_category}|${body.selected_program_name.toLowerCase()}`
      );
      const [dupRows] = await pool.query(
        `SELECT application_number, created_at
         FROM admissions
         WHERE submission_fingerprint = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)
         LIMIT 1`,
        [fingerprint]
      );
      if (Array.isArray(dupRows) && dupRows.length > 0) {
        throw new AppError(
          409,
          `आपका आवेदन पहले ही प्राप्त हो चुका है (Application No: ${(dupRows[0] as { application_number: string }).application_number})। कृपया दोबारा जमा न करें।`,
          'DUPLICATE_SUBMISSION'
        );
      }

      const year = new Date().getFullYear();
      const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
      const [countRows] = await pool.query('SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM admissions');
      const nextNum = Number((countRows as Array<{ next_id: number }>)[0]?.next_id ?? 1);
      const applicationNumber = `TZP-${year}-${String(nextNum).padStart(4, '0')}-${randSuffix}`;

      const ipHash = req.ip ? sha256(req.ip) : null;

      await pool.query(
        `INSERT INTO admissions (
          application_number, student_full_name, date_of_birth, gender, student_mobile,
          whatsapp_number, email, father_guardian_name, mother_name, parent_mobile,
          full_address, previous_qualification, school_or_board_name, admission_category,
          selected_program_id, selected_program_name, board_selection, additional_message,
          consent_accepted, consent_at, status, submission_fingerprint, source_ip_hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NOW(), 'New', ?, ?)`,
        [
          applicationNumber,
          body.student_full_name,
          body.date_of_birth ?? null,
          body.gender ?? null,
          body.student_mobile,
          body.whatsapp_number ?? null,
          body.email ?? null,
          body.father_guardian_name,
          body.mother_name ?? null,
          body.parent_mobile,
          body.full_address,
          body.previous_qualification ?? null,
          body.school_or_board_name ?? null,
          body.admission_category,
          body.selected_program_id ?? null,
          body.selected_program_name,
          body.board_selection,
          body.additional_message ?? null,
          fingerprint,
          ipHash,
        ]
      );

      sendSuccess(
        res,
        {
          application_number: applicationNumber,
          student_full_name: body.student_full_name,
          admission_category: body.admission_category,
          selected_program_name: body.selected_program_name,
          board_selection: body.board_selection,
          submitted_at: new Date().toISOString(),
          message:
            'आपका Admission Application सफलतापूर्वक जमा हो गया है। हमारी टीम जल्द ही आपसे संपर्क करेगी।',
        },
        201
      );
    } catch (err) {
      next(err);
    }
  }
);
