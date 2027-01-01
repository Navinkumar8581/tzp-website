import path from 'node:path';
import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAdminAuth, requireCsrf } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { uploadDocumentMiddleware, uploadImageMiddleware } from '../middleware/upload.js';
import {
  admissionStatusUpdateSchema,
  announcementSchema,
  coachingClassSchema,
  contactSettingsSchema,
  courseSchema,
  galleryMetaSchema,
  libraryChapterSchema,
  libraryClassSchema,
  libraryResourceMetaSchema,
  libraryResourceUpdateSchema,
  librarySubjectSchema,
  websiteContentUpdateSchema,
} from '../validators/schemas.js';
import {
  deleteStoredObject,
  getAccessUrl,
  getPermanentMediaUrl,
  getStorageStatus,
  uploadBuffer,
} from '../services/storageService.js';
import { logActivity } from '../services/auditService.js';
import { AppError, sendSuccess } from '../utils/errors.js';
import { csvEscape, slugify, verifyFileMagicBytes } from '../utils/security.js';

export const adminRouter = Router();

// Every admin route requires server-side authentication AND CSRF protection on mutations!
adminRouter.use(requireAdminAuth);
adminRouter.use(requireCsrf);

// Helper to parse JSON fields safely
function parseJson<T>(v: unknown, fallback: T): T {
  if (v === null || v === undefined) return fallback;
  if (typeof v === 'string') {
    try {
      return JSON.parse(v) as T;
    } catch {
      return fallback;
    }
  }
  return v as T;
}

// ---------- DASHBOARD ----------
adminRouter.get('/dashboard', async (_req, res, next) => {
  try {
    const [[counts]] = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM computer_courses) AS total_courses,
        (SELECT COUNT(*) FROM computer_courses WHERE status = 'published') AS published_courses,
        (SELECT COUNT(*) FROM coaching_classes) AS total_coaching_classes,
        (SELECT COUNT(*) FROM gallery_items WHERE status = 'published') AS published_gallery_items,
        (SELECT COUNT(*) FROM library_resources WHERE status = 'published') AS published_library_resources,
        (SELECT COUNT(*) FROM admissions) AS total_admissions,
        (SELECT COUNT(*) FROM admissions WHERE status IN ('New', 'Under Review')) AS pending_admissions,
        (SELECT COUNT(*) FROM admissions WHERE status = 'New') AS new_admissions
    `) as [Array<Record<string, number>>, unknown];

    const [recentAdmissions] = await pool.query(
      `SELECT id, application_number, student_full_name, admission_category, selected_program_name, student_mobile, status, created_at
       FROM admissions
       ORDER BY created_at DESC
       LIMIT 8`
    );

    sendSuccess(res, {
      metrics: counts,
      recentAdmissions,
      storage: getStorageStatus(),
    });
  } catch (err) {
    next(err);
  }
});

// ---------- COMPUTER COURSES ----------
adminRouter.get('/computer-courses', async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM computer_courses ORDER BY display_order ASC, id ASC');
    sendSuccess(
      res,
      (rows as Array<Record<string, unknown>>).map((r) => ({
        ...r,
        fee_visible: Boolean(r.fee_visible),
        is_featured: Boolean(r.is_featured),
        syllabus: parseJson<string[]>(r.syllabus_json, []),
        highlights: parseJson<string[]>(r.highlights_json, []),
      }))
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/computer-courses', validateBody(courseSchema), async (req, res, next) => {
  try {
    const b = req.body;
    const slug = b.slug ? slugify(b.slug) : slugify(b.title);
    const [result] = await pool.query(
      `INSERT INTO computer_courses
        (title, slug, category, short_description, detailed_description, duration, eligibility, fee_display, fee_visible, syllabus_json, highlights_json, image_url, display_order, status, is_featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.title,
        slug,
        b.category,
        b.short_description,
        b.detailed_description,
        b.duration || null,
        b.eligibility || null,
        b.fee_display || null,
        b.fee_visible ? 1 : 0,
        JSON.stringify(b.syllabus),
        JSON.stringify(b.highlights),
        b.image_url || null,
        b.display_order,
        b.status,
        b.is_featured ? 1 : 0,
      ]
    );
    const insertId = (result as { insertId: number }).insertId;
    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'create_course',
      entityType: 'computer_course',
      entityId: insertId,
      details: { title: b.title, slug },
      ipAddress: req.ip,
    });
    sendSuccess(res, { id: insertId, slug }, 201);
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/computer-courses/:id', validateBody(courseSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const b = req.body;
    const slug = b.slug ? slugify(b.slug) : slugify(b.title);
    const [result] = await pool.query(
      `UPDATE computer_courses
       SET title=?, slug=?, category=?, short_description=?, detailed_description=?,
           duration=?, eligibility=?, fee_display=?, fee_visible=?,
           syllabus_json=?, highlights_json=?, image_url=?, display_order=?, status=?, is_featured=?
       WHERE id=?`,
      [
        b.title,
        slug,
        b.category,
        b.short_description,
        b.detailed_description,
        b.duration || null,
        b.eligibility || null,
        b.fee_display || null,
        b.fee_visible ? 1 : 0,
        JSON.stringify(b.syllabus),
        JSON.stringify(b.highlights),
        b.image_url || null,
        b.display_order,
        b.status,
        b.is_featured ? 1 : 0,
        id,
      ]
    );
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Course not found.', 'NOT_FOUND');
    }
    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'update_course',
      entityType: 'computer_course',
      entityId: id,
      details: { title: b.title, status: b.status },
      ipAddress: req.ip,
    });
    sendSuccess(res, { id, slug });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/computer-courses/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [result] = await pool.query('DELETE FROM computer_courses WHERE id = ?', [id]);
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Course not found.', 'NOT_FOUND');
    }
    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'delete_course',
      entityType: 'computer_course',
      entityId: id,
      ipAddress: req.ip,
    });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

// ---------- COACHING CLASSES & SUBJECTS ----------
adminRouter.get('/coaching-classes', async (_req, res, next) => {
  try {
    const [classes] = await pool.query('SELECT * FROM coaching_classes ORDER BY display_order ASC, id ASC');
    const [subjects] = await pool.query(
      'SELECT * FROM coaching_subjects ORDER BY display_order ASC, id ASC'
    );
    const map = new Map<number, Array<Record<string, unknown>>>();
    for (const s of subjects as Array<Record<string, unknown>>) {
      const cid = s.coaching_class_id as number;
      const arr = map.get(cid) ?? [];
      arr.push(s);
      map.set(cid, arr);
    }
    sendSuccess(
      res,
      (classes as Array<Record<string, unknown>>).map((c) => ({
        ...c,
        boards: parseJson<string[]>(c.boards_json, []),
        highlights: parseJson<string[]>(c.highlights_json, []),
        subjects: (map.get(c.id as number) ?? []).map((s) => s.name),
        subject_rows: map.get(c.id as number) ?? [],
      }))
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/coaching-classes', validateBody(coachingClassSchema), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const b = req.body;
    const slug = b.slug ? slugify(b.slug) : slugify(b.title);
    await conn.beginTransaction();
    const [result] = await conn.query(
      `INSERT INTO coaching_classes
        (title, slug, track, class_range, boards_json, short_description, detailed_description, highlights_json, image_url, display_order, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.title,
        slug,
        b.track,
        b.class_range,
        JSON.stringify(b.boards),
        b.short_description,
        b.detailed_description || null,
        JSON.stringify(b.highlights),
        b.image_url || null,
        b.display_order,
        b.status,
      ]
    );
    const classId = (result as { insertId: number }).insertId;
    if (Array.isArray(b.subjects)) {
      for (let i = 0; i < b.subjects.length; i++) {
        await conn.query(
          'INSERT INTO coaching_subjects (coaching_class_id, name, display_order, is_active) VALUES (?, ?, ?, 1)',
          [classId, b.subjects[i], i + 1]
        );
      }
    }
    await conn.commit();
    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'create_coaching_class',
      entityType: 'coaching_class',
      entityId: classId,
      details: { title: b.title },
      ipAddress: req.ip,
    });
    sendSuccess(res, { id: classId, slug }, 201);
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

adminRouter.put('/coaching-classes/:id', validateBody(coachingClassSchema), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const b = req.body;
    const slug = b.slug ? slugify(b.slug) : slugify(b.title);
    await conn.beginTransaction();
    const [result] = await conn.query(
      `UPDATE coaching_classes
       SET title=?, slug=?, track=?, class_range=?, boards_json=?, short_description=?,
           detailed_description=?, highlights_json=?, image_url=?, display_order=?, status=?
       WHERE id=?`,
      [
        b.title,
        slug,
        b.track,
        b.class_range,
        JSON.stringify(b.boards),
        b.short_description,
        b.detailed_description || null,
        JSON.stringify(b.highlights),
        b.image_url || null,
        b.display_order,
        b.status,
        id,
      ]
    );
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Coaching class not found.', 'NOT_FOUND');
    }
    if (Array.isArray(b.subjects)) {
      await conn.query('DELETE FROM coaching_subjects WHERE coaching_class_id = ?', [id]);
      for (let i = 0; i < b.subjects.length; i++) {
        await conn.query(
          'INSERT INTO coaching_subjects (coaching_class_id, name, display_order, is_active) VALUES (?, ?, ?, 1)',
          [id, b.subjects[i], i + 1]
        );
      }
    }
    await conn.commit();
    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'update_coaching_class',
      entityType: 'coaching_class',
      entityId: id,
      details: { title: b.title },
      ipAddress: req.ip,
    });
    sendSuccess(res, { id, slug });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

adminRouter.delete('/coaching-classes/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [result] = await pool.query('DELETE FROM coaching_classes WHERE id = ?', [id]);
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Coaching class not found.', 'NOT_FOUND');
    }
    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'delete_coaching_class',
      entityType: 'coaching_class',
      entityId: id,
      ipAddress: req.ip,
    });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

// ---------- GALLERY (Backblaze B2 / Local Dev Metadata + Upload) ----------
adminRouter.get('/gallery', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT g.*, m.storage_provider, m.object_key, m.public_url, m.mime_type, m.file_size_bytes, m.original_filename
       FROM gallery_items g
       INNER JOIN media_assets m ON m.id = g.media_asset_id
       ORDER BY g.sort_order ASC, g.created_at DESC`
    );
    const items = await Promise.all(
      (rows as Array<Record<string, unknown>>).map(async (row) => ({
        ...row,
        url: await getAccessUrl({
          storageProvider: row.storage_provider as 'b2' | 'local',
          objectKey: row.object_key as string,
          publicUrl: (row.public_url as string) || null,
        }),
      }))
    );
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/gallery', uploadImageMiddleware.single('file'), async (req, res, next) => {
  let uploaded: Awaited<ReturnType<typeof uploadBuffer>> | null = null;
  try {
    if (!req.file) throw new AppError(400, 'Please attach an image file.', 'FILE_REQUIRED');

    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!verifyFileMagicBytes(req.file.buffer, ext)) {
      throw new AppError(400, 'Uploaded image file content does not match its extension.', 'INVALID_FILE_SIGNATURE');
    }

    const meta = galleryMetaSchema.safeParse(req.body);
    if (!meta.success) {
      throw new AppError(400, 'Invalid gallery metadata.', 'VALIDATION_ERROR', meta.error.flatten().fieldErrors);
    }

    uploaded = await uploadBuffer({
      buffer: req.file.buffer,
      originalFilename: req.file.originalname,
      mimeType: req.file.mimetype,
      prefix: 'gallery',
      visibility: 'public',
    });

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [assetRes] = await conn.query(
        `INSERT INTO media_assets
          (storage_provider, bucket_name, object_key, original_filename, mime_type, file_extension, file_size_bytes, visibility, category, public_url, checksum_sha256, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'public', 'gallery', ?, ?, ?)`,
        [
          uploaded.storageProvider,
          uploaded.bucketName,
          uploaded.objectKey,
          uploaded.originalFilename,
          uploaded.mimeType,
          uploaded.fileExtension,
          uploaded.fileSizeBytes,
          uploaded.publicUrl,
          uploaded.checksumSha256,
          req.admin!.sub,
        ]
      );
      const assetId = (assetRes as { insertId: number }).insertId;

      const [galRes] = await conn.query(
        `INSERT INTO gallery_items (title, caption, category, media_asset_id, alt_text, media_type, sort_order, status)
         VALUES (?, ?, ?, ?, ?, 'image', ?, ?)`,
        [
          meta.data.title,
          meta.data.caption || null,
          meta.data.category,
          assetId,
          meta.data.alt_text,
          meta.data.sort_order,
          meta.data.status,
        ]
      );
      const galleryId = (galRes as { insertId: number }).insertId;
      await conn.commit();

      await logActivity({
        adminId: req.admin!.sub,
        adminEmail: req.admin!.email,
        action: 'upload_gallery_item',
        entityType: 'gallery_item',
        entityId: galleryId,
        details: { category: meta.data.category, provider: uploaded.storageProvider },
        ipAddress: req.ip,
      });

      sendSuccess(res, { id: galleryId, media_asset_id: assetId, storage_provider: uploaded.storageProvider }, 201);
    } catch (dbErr) {
      await conn.rollback();
      // Consistency recovery: clean up orphaned object in B2/local!
      if (uploaded) {
        await deleteStoredObject({
          storageProvider: uploaded.storageProvider,
          objectKey: uploaded.objectKey,
        }).catch((e) => console.error('[STORAGE_ROLLBACK_ERROR]', e));
      }
      throw dbErr;
    } finally {
      conn.release();
    }
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/gallery/:id', validateBody(galleryMetaSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const m = req.body;
    const [result] = await pool.query(
      `UPDATE gallery_items SET title=?, caption=?, category=?, alt_text=?, sort_order=?, status=? WHERE id=?`,
      [m.title, m.caption || null, m.category, m.alt_text, m.sort_order, m.status, id]
    );
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Gallery item not found.', 'NOT_FOUND');
    }
    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'update_gallery_item',
      entityType: 'gallery_item',
      entityId: id,
      details: { status: m.status },
      ipAddress: req.ip,
    });
    sendSuccess(res, { id });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/gallery/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT g.id, g.media_asset_id, m.storage_provider, m.object_key
       FROM gallery_items g
       INNER JOIN media_assets m ON m.id = g.media_asset_id
       WHERE g.id = ? LIMIT 1`,
      [id]
    );
    const row = (rows as Array<{ id: number; media_asset_id: number; storage_provider: 'b2' | 'local'; object_key: string }>)[0];
    if (!row) throw new AppError(404, 'Gallery item not found.', 'NOT_FOUND');

    // Delete DB record first, then object; log error if object deletion needs recovery retry
    await pool.query('DELETE FROM gallery_items WHERE id = ?', [row.id]);
    await pool.query('DELETE FROM media_assets WHERE id = ?', [row.media_asset_id]);

    let storageCleanupOk = true;
    try {
      await deleteStoredObject({
        storageProvider: row.storage_provider,
        objectKey: row.object_key,
      });
    } catch (storageErr) {
      storageCleanupOk = false;
      console.error('[B2_DELETE_RECOVERY_NEEDED]', row.object_key, storageErr);
    }

    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'delete_gallery_item',
      entityType: 'gallery_item',
      entityId: id,
      outcome: storageCleanupOk ? 'success' : 'failure',
      details: { objectKey: row.object_key, storageCleanupOk },
      ipAddress: req.ip,
    });

    sendSuccess(res, { deleted: true, storageCleanupOk });
  } catch (err) {
    next(err);
  }
});

// ---------- LIBRARY MANAGEMENT ----------
adminRouter.get('/library/structure', async (_req, res, next) => {
  try {
    const [classes] = await pool.query('SELECT * FROM library_classes ORDER BY track ASC, display_order ASC, id ASC');
    const [subjects] = await pool.query('SELECT * FROM library_subjects ORDER BY display_order ASC, id ASC');
    const [chapters] = await pool.query('SELECT * FROM library_chapters ORDER BY display_order ASC, chapter_number ASC, id ASC');
    sendSuccess(res, { classes, subjects, chapters });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/library/classes', validateBody(libraryClassSchema), async (req, res, next) => {
  try {
    const b = req.body;
    const slug = b.slug ? slugify(b.slug) : slugify(`${b.track}-${b.name}`);
    const [result] = await pool.query(
      `INSERT INTO library_classes (track, name, slug, description, display_order, is_active) VALUES (?, ?, ?, ?, ?, ?)`,
      [b.track, b.name, slug, b.description || null, b.display_order, b.is_active ? 1 : 0]
    );
    sendSuccess(res, { id: (result as { insertId: number }).insertId, slug }, 201);
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/library/classes/:id', validateBody(libraryClassSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const b = req.body;
    const slug = b.slug ? slugify(b.slug) : slugify(`${b.track}-${b.name}`);
    const [result] = await pool.query(
      `UPDATE library_classes SET track=?, name=?, slug=?, description=?, display_order=?, is_active=? WHERE id=?`,
      [b.track, b.name, slug, b.description || null, b.display_order, b.is_active ? 1 : 0, id]
    );
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Class / Course not found.', 'NOT_FOUND');
    }
    sendSuccess(res, { id, slug });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/library/classes/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [resRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM library_resources WHERE library_class_id = ?',
      [id]
    );
    if (Number((resRows as Array<{ cnt: number }>)[0]?.cnt ?? 0) > 0) {
      throw new AppError(409, 'Please delete or move files inside this class/course first.', 'HAS_RESOURCES');
    }
    const [result] = await pool.query('DELETE FROM library_classes WHERE id = ?', [id]);
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Class / Course not found.', 'NOT_FOUND');
    }
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/library/subjects', validateBody(librarySubjectSchema), async (req, res, next) => {
  try {
    const b = req.body;
    const slug = b.slug ? slugify(b.slug) : slugify(b.name);
    const [result] = await pool.query(
      `INSERT INTO library_subjects (library_class_id, name, slug, display_order, is_active) VALUES (?, ?, ?, ?, ?)`,
      [b.library_class_id, b.name, slug, b.display_order, b.is_active ? 1 : 0]
    );
    sendSuccess(res, { id: (result as { insertId: number }).insertId, slug }, 201);
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/library/subjects/:id', validateBody(librarySubjectSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const b = req.body;
    const slug = b.slug ? slugify(b.slug) : slugify(b.name);
    const [result] = await pool.query(
      `UPDATE library_subjects SET library_class_id=?, name=?, slug=?, display_order=?, is_active=? WHERE id=?`,
      [b.library_class_id, b.name, slug, b.display_order, b.is_active ? 1 : 0, id]
    );
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Subject not found.', 'NOT_FOUND');
    }
    sendSuccess(res, { id, slug });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/library/subjects/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [resRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM library_resources WHERE library_subject_id = ?',
      [id]
    );
    if (Number((resRows as Array<{ cnt: number }>)[0]?.cnt ?? 0) > 0) {
      throw new AppError(409, 'Please delete or move files inside this subject first.', 'HAS_RESOURCES');
    }
    const [result] = await pool.query('DELETE FROM library_subjects WHERE id = ?', [id]);
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Subject not found.', 'NOT_FOUND');
    }
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/library/chapters', validateBody(libraryChapterSchema), async (req, res, next) => {
  try {
    const b = req.body;
    const [result] = await pool.query(
      `INSERT INTO library_chapters (library_class_id, library_subject_id, title, chapter_number, display_order, is_active) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        b.library_class_id,
        b.library_subject_id ?? null,
        b.title,
        b.chapter_number ?? null,
        b.display_order,
        b.is_active ? 1 : 0,
      ]
    );
    sendSuccess(res, { id: (result as { insertId: number }).insertId }, 201);
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/library/chapters/:id', validateBody(libraryChapterSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const b = req.body;
    const [result] = await pool.query(
      `UPDATE library_chapters SET library_class_id=?, library_subject_id=?, title=?, chapter_number=?, display_order=?, is_active=? WHERE id=?`,
      [
        b.library_class_id,
        b.library_subject_id ?? null,
        b.title,
        b.chapter_number ?? null,
        b.display_order,
        b.is_active ? 1 : 0,
        id,
      ]
    );
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Chapter / Module not found.', 'NOT_FOUND');
    }
    sendSuccess(res, { id });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/library/chapters/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [resRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM library_resources WHERE library_chapter_id = ?',
      [id]
    );
    if (Number((resRows as Array<{ cnt: number }>)[0]?.cnt ?? 0) > 0) {
      throw new AppError(409, 'Please delete or move files inside this chapter first.', 'HAS_RESOURCES');
    }
    const [result] = await pool.query('DELETE FROM library_chapters WHERE id = ?', [id]);
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Chapter / Module not found.', 'NOT_FOUND');
    }
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/library/resources', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT r.*, lc.name AS class_name, ls.name AS subject_name, lch.title AS chapter_title,
              m.storage_provider, m.object_key, m.original_filename
       FROM library_resources r
       INNER JOIN library_classes lc ON lc.id = r.library_class_id
       LEFT JOIN library_subjects ls ON ls.id = r.library_subject_id
       LEFT JOIN library_chapters lch ON lch.id = r.library_chapter_id
       INNER JOIN media_assets m ON m.id = r.media_asset_id
       ORDER BY r.created_at DESC`
    );
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/library/resources', uploadDocumentMiddleware.single('file'), async (req, res, next) => {
  let uploaded: Awaited<ReturnType<typeof uploadBuffer>> | null = null;
  try {
    if (!req.file) throw new AppError(400, 'Please attach a PDF, PPT, or PPTX file.', 'FILE_REQUIRED');

    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!verifyFileMagicBytes(req.file.buffer, ext)) {
      throw new AppError(400, 'Uploaded document file signature does not match its extension.', 'INVALID_FILE_SIGNATURE');
    }

    const meta = libraryResourceMetaSchema.safeParse(req.body);
    if (!meta.success) {
      throw new AppError(400, 'Invalid library resource fields.', 'VALIDATION_ERROR', meta.error.flatten().fieldErrors);
    }

    const fileType = ext === '.pdf' ? 'PDF' : ext === '.pptx' ? 'PPTX' : 'PPT';

    uploaded = await uploadBuffer({
      buffer: req.file.buffer,
      originalFilename: req.file.originalname,
      mimeType: req.file.mimetype,
      prefix: meta.data.track === 'school' ? 'library/school' : 'library/computer',
      visibility: 'public',
    });

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [assetRes] = await conn.query(
        `INSERT INTO media_assets
          (storage_provider, bucket_name, object_key, original_filename, mime_type, file_extension, file_size_bytes, visibility, category, public_url, checksum_sha256, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'public', 'library', ?, ?, ?)`,
        [
          uploaded.storageProvider,
          uploaded.bucketName,
          uploaded.objectKey,
          uploaded.originalFilename,
          uploaded.mimeType,
          uploaded.fileExtension,
          uploaded.fileSizeBytes,
          uploaded.publicUrl,
          uploaded.checksumSha256,
          req.admin!.sub,
        ]
      );
      const assetId = (assetRes as { insertId: number }).insertId;

      const [resInsert] = await conn.query(
        `INSERT INTO library_resources
          (title, description, track, library_class_id, library_subject_id, library_chapter_id, media_asset_id, file_type, file_size_bytes, status, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          meta.data.title,
          meta.data.description || null,
          meta.data.track,
          meta.data.library_class_id,
          meta.data.library_subject_id ?? null,
          meta.data.library_chapter_id ?? null,
          assetId,
          fileType,
          uploaded.fileSizeBytes,
          meta.data.status,
          meta.data.status === 'published' ? new Date() : null,
        ]
      );
      const resourceId = (resInsert as { insertId: number }).insertId;
      await conn.commit();

      await logActivity({
        adminId: req.admin!.sub,
        adminEmail: req.admin!.email,
        action: 'upload_library_resource',
        entityType: 'library_resource',
        entityId: resourceId,
        details: { title: meta.data.title, fileType, provider: uploaded.storageProvider },
        ipAddress: req.ip,
      });

      sendSuccess(res, { id: resourceId, file_type: fileType }, 201);
    } catch (dbErr) {
      await conn.rollback();
      if (uploaded) {
        await deleteStoredObject({
          storageProvider: uploaded.storageProvider,
          objectKey: uploaded.objectKey,
        }).catch((e) => console.error('[STORAGE_ROLLBACK_ERROR]', e));
      }
      throw dbErr;
    } finally {
      conn.release();
    }
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/library/resources/:id', validateBody(libraryResourceUpdateSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const b = req.body;
    const [result] = await pool.query(
      `UPDATE library_resources
       SET title = ?, description = ?, track = ?, library_class_id = ?, library_subject_id = ?, library_chapter_id = ?,
           status = ?, published_at = CASE WHEN ? = 'published' AND published_at IS NULL THEN NOW() ELSE published_at END
       WHERE id = ?`,
      [
        b.title,
        b.description || null,
        b.track,
        b.library_class_id,
        b.library_subject_id ?? null,
        b.library_chapter_id ?? null,
        b.status,
        b.status,
        id,
      ]
    );
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Library resource not found.', 'NOT_FOUND');
    }
    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'update_library_resource',
      entityType: 'library_resource',
      entityId: id,
      details: { title: b.title, status: b.status },
      ipAddress: req.ip,
    });
    sendSuccess(res, { id });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/library/resources/:id/preview', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT r.id, r.title, r.file_type, r.file_size_bytes, m.storage_provider, m.object_key, m.public_url, m.original_filename
       FROM library_resources r
       INNER JOIN media_assets m ON m.id = r.media_asset_id
       WHERE r.id = ? LIMIT 1`,
      [id]
    );
    const row = (rows as Array<Record<string, unknown>>)[0];
    if (!row) throw new AppError(404, 'Library resource not found.', 'NOT_FOUND');

    const url = await getAccessUrl({
      storageProvider: row.storage_provider as 'b2' | 'local',
      objectKey: row.object_key as string,
      publicUrl: (row.public_url as string) || null,
      downloadFilename: row.original_filename as string,
      forceAttachment: req.query.mode === 'download',
    });

    sendSuccess(res, { id: row.id, title: row.title, file_type: row.file_type, url });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/library/resources/:id/replace', uploadDocumentMiddleware.single('file'), async (req, res, next) => {
  let uploaded: Awaited<ReturnType<typeof uploadBuffer>> | null = null;
  try {
    const id = Number(req.params.id);
    if (!req.file) throw new AppError(400, 'Please attach a replacement PDF, PPT, or PPTX file.', 'FILE_REQUIRED');

    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!verifyFileMagicBytes(req.file.buffer, ext)) {
      throw new AppError(400, 'Uploaded document file signature does not match its extension.', 'INVALID_FILE_SIGNATURE');
    }

    const [existingRows] = await pool.query(
      `SELECT r.id, r.track, r.title, r.media_asset_id, m.storage_provider, m.object_key
       FROM library_resources r
       INNER JOIN media_assets m ON m.id = r.media_asset_id
       WHERE r.id = ? LIMIT 1`,
      [id]
    );
    const existing = (existingRows as Array<{
      id: number;
      track: 'school' | 'computer';
      title: string;
      media_asset_id: number;
      storage_provider: 'b2' | 'local';
      object_key: string;
    }>)[0];
    if (!existing) throw new AppError(404, 'Library resource not found.', 'NOT_FOUND');

    const fileType = ext === '.pdf' ? 'PDF' : ext === '.pptx' ? 'PPTX' : 'PPT';
    uploaded = await uploadBuffer({
      buffer: req.file.buffer,
      originalFilename: req.file.originalname,
      mimeType: req.file.mimetype,
      prefix: existing.track === 'school' ? 'library/school' : 'library/computer',
      visibility: 'public',
    });

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(
        `UPDATE media_assets
         SET storage_provider = ?, bucket_name = ?, object_key = ?, original_filename = ?, mime_type = ?,
             file_extension = ?, file_size_bytes = ?, public_url = ?, checksum_sha256 = ?, uploaded_by = ?
         WHERE id = ?`,
        [
          uploaded.storageProvider,
          uploaded.bucketName,
          uploaded.objectKey,
          uploaded.originalFilename,
          uploaded.mimeType,
          uploaded.fileExtension,
          uploaded.fileSizeBytes,
          uploaded.publicUrl,
          uploaded.checksumSha256,
          req.admin!.sub,
          existing.media_asset_id,
        ]
      );
      await conn.query(
        `UPDATE library_resources SET file_type = ?, file_size_bytes = ? WHERE id = ?`,
        [fileType, uploaded.fileSizeBytes, existing.id]
      );
      await conn.commit();
    } catch (dbErr) {
      await conn.rollback();
      if (uploaded) {
        await deleteStoredObject({
          storageProvider: uploaded.storageProvider,
          objectKey: uploaded.objectKey,
        }).catch((e) => console.error('[STORAGE_ROLLBACK_ERROR]', e));
      }
      throw dbErr;
    } finally {
      conn.release();
    }

    // Best-effort cleanup of old replaced file in Backblaze B2
    await deleteStoredObject({
      storageProvider: existing.storage_provider,
      objectKey: existing.object_key,
    }).catch((e) => console.error('[B2_OLD_REPLACE_CLEANUP]', existing.object_key, e));

    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'replace_library_file',
      entityType: 'library_resource',
      entityId: id,
      details: { title: existing.title, fileType, filename: uploaded.originalFilename },
      ipAddress: req.ip,
    });

    sendSuccess(res, { id, file_type: fileType, original_filename: uploaded.originalFilename });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/library/resources/:id/status', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const status = req.body?.status === 'published' ? 'published' : 'draft';
    const [result] = await pool.query(
      `UPDATE library_resources
       SET status = ?, published_at = CASE WHEN ? = 'published' AND published_at IS NULL THEN NOW() ELSE published_at END
       WHERE id = ?`,
      [status, status, id]
    );
    if ((result as { affectedRows: number }).affectedRows === 0) {
      throw new AppError(404, 'Library resource not found.', 'NOT_FOUND');
    }
    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'update_library_status',
      entityType: 'library_resource',
      entityId: id,
      details: { status },
      ipAddress: req.ip,
    });
    sendSuccess(res, { id, status });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/library/resources/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT r.id, r.media_asset_id, m.storage_provider, m.object_key
       FROM library_resources r
       INNER JOIN media_assets m ON m.id = r.media_asset_id
       WHERE r.id = ? LIMIT 1`,
      [id]
    );
    const row = (rows as Array<{ id: number; media_asset_id: number; storage_provider: 'b2' | 'local'; object_key: string }>)[0];
    if (!row) throw new AppError(404, 'Library resource not found.', 'NOT_FOUND');

    await pool.query('DELETE FROM library_resources WHERE id = ?', [row.id]);
    await pool.query('DELETE FROM media_assets WHERE id = ?', [row.media_asset_id]);

    let storageCleanupOk = true;
    try {
      await deleteStoredObject({ storageProvider: row.storage_provider, objectKey: row.object_key });
    } catch (storageErr) {
      storageCleanupOk = false;
      console.error('[B2_DELETE_RECOVERY_NEEDED]', row.object_key, storageErr);
    }

    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'delete_library_resource',
      entityType: 'library_resource',
      entityId: id,
      outcome: storageCleanupOk ? 'success' : 'failure',
      details: { objectKey: row.object_key, storageCleanupOk },
      ipAddress: req.ip,
    });

    sendSuccess(res, { deleted: true, storageCleanupOk });
  } catch (err) {
    next(err);
  }
});

// ---------- ADMISSIONS (PRIVATE ADMIN-ONLY!) ----------
adminRouter.get('/admissions', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (['New', 'Contacted', 'Under Review', 'Approved', 'Rejected'].includes(status)) {
      conditions.push('status = ?');
      params.push(status);
    }
    if (category === 'computer_course' || category === 'coaching_class') {
      conditions.push('admission_category = ?');
      params.push(category);
    }
    if (search) {
      conditions.push('(application_number LIKE ? OR student_full_name LIKE ? OR student_mobile LIKE ? OR selected_program_name LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM admissions ${where}`, params);
    const total = Number((countRows as Array<{ total: number }>)[0]?.total ?? 0);

    const [rows] = await pool.query(
      `SELECT * FROM admissions ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    sendSuccess(res, rows, 200, { page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/admissions/export/csv', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT application_number, student_full_name, date_of_birth, gender, student_mobile, whatsapp_number, email,
              father_guardian_name, mother_name, parent_mobile, full_address, previous_qualification,
              school_or_board_name, admission_category, selected_program_name, board_selection,
              additional_message, status, admin_notes, created_at
       FROM admissions
       ORDER BY created_at DESC`
    );

    const headers = [
      'Application Number',
      'Student Name',
      'DOB',
      'Gender',
      'Student Mobile',
      'WhatsApp',
      'Email',
      'Father/Guardian',
      'Mother',
      'Parent Mobile',
      'Address',
      'Previous Qualification',
      'School/Board',
      'Category',
      'Selected Program',
      'Board',
      'Message',
      'Status',
      'Admin Notes',
      'Submitted At',
    ];

    const lines = [headers.map(csvEscape).join(',')];
    for (const r of rows as Array<Record<string, unknown>>) {
      lines.push(
        [
          r.application_number,
          r.student_full_name,
          r.date_of_birth,
          r.gender,
          r.student_mobile,
          r.whatsapp_number,
          r.email,
          r.father_guardian_name,
          r.mother_name,
          r.parent_mobile,
          r.full_address,
          r.previous_qualification,
          r.school_or_board_name,
          r.admission_category,
          r.selected_program_name,
          r.board_selection,
          r.additional_message,
          r.status,
          r.admin_notes,
          r.created_at,
        ]
          .map(csvEscape)
          .join(',')
      );
    }

    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'export_admissions_csv',
      entityType: 'admissions',
      details: { rowCount: (rows as unknown[]).length },
      ipAddress: req.ip,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="tzp-admissions-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    res.send('\uFEFF' + lines.join('\r\n'));
  } catch (err) {
    next(err);
  }
});

adminRouter.patch(
  '/admissions/:id/status',
  validateBody(admissionStatusUpdateSchema),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const { status, admin_notes } = req.body;
      const [result] = await pool.query(
        'UPDATE admissions SET status = ?, admin_notes = ? WHERE id = ?',
        [status, admin_notes ?? null, id]
      );
      if ((result as { affectedRows: number }).affectedRows === 0) {
        throw new AppError(404, 'Admission record not found.', 'NOT_FOUND');
      }
      await logActivity({
        adminId: req.admin!.sub,
        adminEmail: req.admin!.email,
        action: 'update_admission_status',
        entityType: 'admission',
        entityId: id,
        details: { status },
        ipAddress: req.ip,
      });
      sendSuccess(res, { id, status });
    } catch (err) {
      next(err);
    }
  }
);

// ---------- WEBSITE CONTENT, LOGO & HERO IMAGE ----------
adminRouter.get('/content', async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT content_key, content_value, content_json, updated_at FROM website_content');
    sendSuccess(
      res,
      (rows as Array<Record<string, unknown>>).map((r) => ({
        content_key: r.content_key,
        content_value: r.content_value,
        content_json: parseJson(r.content_json, null),
        updated_at: r.updated_at,
      }))
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/content', validateBody(websiteContentUpdateSchema), async (req, res, next) => {
  try {
    for (const item of req.body.items) {
      await pool.query(
        `INSERT INTO website_content (content_key, content_value, content_json, updated_by)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           content_value = VALUES(content_value),
           content_json = VALUES(content_json),
           updated_by = VALUES(updated_by)`,
        [
          item.content_key,
          item.content_value ?? null,
          item.content_json !== undefined && item.content_json !== null
            ? JSON.stringify(item.content_json)
            : null,
          req.admin!.sub,
        ]
      );
    }
    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'update_website_content',
      entityType: 'website_content',
      details: { keys: req.body.items.map((i: { content_key: string }) => i.content_key) },
      ipAddress: req.ip,
    });
    sendSuccess(res, { updated: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/content/upload-image', uploadImageMiddleware.single('file'), async (req, res, next) => {
  let uploaded: Awaited<ReturnType<typeof uploadBuffer>> | null = null;
  try {
    if (!req.file) throw new AppError(400, 'Please attach an image file.', 'FILE_REQUIRED');
    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!verifyFileMagicBytes(req.file.buffer, ext)) {
      throw new AppError(400, 'Invalid image file signature.', 'INVALID_FILE_SIGNATURE');
    }
    const target = req.body.target === 'logo' ? 'logo' : 'hero';
    uploaded = await uploadBuffer({
      buffer: req.file.buffer,
      originalFilename: req.file.originalname,
      mimeType: req.file.mimetype,
      prefix: target === 'logo' ? 'branding' : 'hero',
      visibility: 'public',
    });

    const [insertResult] = await pool.query(
      `INSERT INTO media_assets
        (storage_provider, bucket_name, object_key, original_filename, mime_type, file_extension, file_size_bytes, visibility, category, public_url, checksum_sha256, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'public', ?, ?, ?, ?)`,
      [
        uploaded.storageProvider,
        uploaded.bucketName,
        uploaded.objectKey,
        uploaded.originalFilename,
        uploaded.mimeType,
        uploaded.fileExtension,
        uploaded.fileSizeBytes,
        target,
        uploaded.publicUrl,
        uploaded.checksumSha256,
        req.admin!.sub,
      ]
    );
    const mediaAssetId = Number((insertResult as { insertId: number }).insertId);

    const permanentUrl = await getPermanentMediaUrl({
      mediaAssetId,
      storageProvider: uploaded.storageProvider,
      publicUrl: uploaded.publicUrl,
    });

    const contentKey = target === 'logo' ? 'logo_url' : 'hero_image_url';
    await pool.query(
      `INSERT INTO website_content (content_key, content_value, updated_by)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE content_value = VALUES(content_value), updated_by = VALUES(updated_by)`,
      [contentKey, permanentUrl, req.admin!.sub]
    );

    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: `upload_${target}_image`,
      entityType: 'website_content',
      details: { contentKey, provider: uploaded.storageProvider, mediaAssetId },
      ipAddress: req.ip,
    });

    const previewUrl = await getAccessUrl({
      storageProvider: uploaded.storageProvider,
      objectKey: uploaded.objectKey,
      publicUrl: uploaded.publicUrl,
    });

    sendSuccess(res, { target, url: permanentUrl, previewUrl }, 201);
  } catch (err) {
    if (uploaded) {
      await deleteStoredObject({
        storageProvider: uploaded.storageProvider,
        objectKey: uploaded.objectKey,
      }).catch((cleanupErr) => {
        console.error('[B2_DELETE_RECOVERY_NEEDED] Failed rollback after content image DB error:', {
          objectKey: uploaded!.objectKey,
          err: cleanupErr,
        });
      });
    }
    next(err);
  }
});

// ---------- CONTACT SETTINGS ----------
adminRouter.get('/contact-settings', async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM contact_settings WHERE id = 1 LIMIT 1');
    const r = (rows as Array<Record<string, unknown>>)[0];
    sendSuccess(res, r ? { ...r, social_links: parseJson(r.social_links_json, {}) } : null);
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/contact-settings', validateBody(contactSettingsSchema), async (req, res, next) => {
  try {
    const b = req.body;
    await pool.query(
      `UPDATE contact_settings
       SET institute_name=?, short_name=?, director_name=?, institute_type=?,
           phone_number=?, whatsapp_number=?, email=?, address=?,
           google_maps_link=?, google_maps_embed_url=?, social_links_json=?, updated_by=?
       WHERE id=1`,
      [
        b.institute_name,
        b.short_name,
        b.director_name,
        b.institute_type,
        b.phone_number,
        b.whatsapp_number,
        b.email,
        b.address,
        b.google_maps_link,
        b.google_maps_embed_url || null,
        JSON.stringify(b.social_links ?? {}),
        req.admin!.sub,
      ]
    );
    await logActivity({
      adminId: req.admin!.sub,
      adminEmail: req.admin!.email,
      action: 'update_contact_settings',
      entityType: 'contact_settings',
      entityId: 1,
      ipAddress: req.ip,
    });
    sendSuccess(res, { updated: true });
  } catch (err) {
    next(err);
  }
});

// ---------- ANNOUNCEMENTS ----------
adminRouter.get('/announcements', async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM announcements ORDER BY display_order ASC, created_at DESC');
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/announcements', validateBody(announcementSchema), async (req, res, next) => {
  try {
    const b = req.body;
    const toSqlDt = (val?: string | null) =>
      val && val.trim() ? val.trim().replace('T', ' ').slice(0, 19) : null;
    const [result] = await pool.query(
      `INSERT INTO announcements (title, message, link_url, is_published, display_order, target_audience, starts_at, ends_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.title,
        b.message || null,
        b.link_url || null,
        b.is_published ? 1 : 0,
        b.display_order,
        b.target_audience || 'ALL',
        toSqlDt(b.starts_at),
        toSqlDt(b.ends_at),
      ]
    );
    sendSuccess(res, { id: (result as { insertId: number }).insertId }, 201);
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/announcements/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await pool.query('DELETE FROM announcements WHERE id = ?', [id]);
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

// ---------- ACTIVITY LOGS ----------
adminRouter.get('/activity-logs', async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 50));
    const [rows] = await pool.query(
      'SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT ?',
      [limit]
    );
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});
