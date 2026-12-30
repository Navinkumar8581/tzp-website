import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requirePermission, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { uploadImageMiddleware } from '../middleware/upload.js';
import { uploadBuffer } from '../services/storageService.js';
import {
  bulkImportCsvSchema,
  questionCreateSchema,
  questionUpdateSchema,
  topicCreateSchema,
} from '../validators/imsPhase4aSchemas.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { logAudit } from '../services/auditService.js';

export const imsQuestionBankRouter = Router();

imsQuestionBankRouter.use(requireAuth);
imsQuestionBankRouter.use(requireCsrf);

// ==========================================
// HIERARCHY TOPICS
// ==========================================
imsQuestionBankRouter.get('/topics', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const courseId = req.query.courseId ? Number(req.query.courseId) : null;
    const subjectId = req.query.subjectId ? Number(req.query.subjectId) : null;
    const conditions = ['qt.is_active = 1'];
    const params: unknown[] = [];
    if (courseId) {
      conditions.push('qt.course_id = ?');
      params.push(courseId);
    }
    if (subjectId) {
      conditions.push('qt.subject_id = ?');
      params.push(subjectId);
    }
    const [rows] = await pool.query(
      `SELECT qt.*, c.name AS course_name, s.name AS subject_name
       FROM question_topics qt
       INNER JOIN courses c ON c.id = qt.course_id
       LEFT JOIN subjects s ON s.id = qt.subject_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY qt.chapter_name ASC, qt.topic_name ASC`,
      params
    );
    sendSuccess(res, { topics: rows });
  } catch (err) {
    next(err);
  }
});

imsQuestionBankRouter.post(
  '/topics',
  requireRole('ADMIN', 'TEACHER'),
  validateBody(topicCreateSchema),
  async (req, res, next) => {
    try {
      const { academicSession, courseId, subjectId, chapterName, topicName } = req.body as {
        academicSession: string;
        courseId: number;
        subjectId?: number | null;
        chapterName: string;
        topicName: string;
      };
      const [result] = await pool.query(
        `INSERT INTO question_topics (academic_session, course_id, subject_id, chapter_name, topic_name, created_by)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE is_active = 1`,
        [academicSession, courseId, subjectId ?? null, chapterName, topicName, req.user!.id]
      );
      sendSuccess(res, { id: (result as { insertId: number }).insertId }, 201);
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// CSV IMPORT TEMPLATE & EXPORT
// ==========================================
imsQuestionBankRouter.get('/import-template', requireRole('ADMIN', 'TEACHER'), (_req, res) => {
  const header =
    'chapter_name,topic_name,question_type,difficulty,title,description,option_a,option_b,option_c,option_d,correct_answer,marks,negative_marks,explanation\n';
  const sample =
    '"Number Systems","Real Numbers","MCQ","Easy","What is the HCF of 12 and 18?","","4","6","12","2","B",1,0,"6 divides both 12 and 18"\n';
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="tzp-question-import-template.csv"');
  res.send('\uFEFF' + header + sample);
});

imsQuestionBankRouter.get(
  '/export/csv',
  requireRole('ADMIN', 'TEACHER'),
  async (req, res, next) => {
    try {
      const courseId = req.query.courseId ? Number(req.query.courseId) : null;
      const conditions = ['qb.deleted_at IS NULL'];
      const params: unknown[] = [];
      if (courseId) {
        conditions.push('qb.course_id = ?');
        params.push(courseId);
      }
      const [rows] = await pool.query(
        `SELECT qb.id, c.name AS course, s.name AS subject, qb.chapter_name, qb.topic_name,
                qb.question_type, qb.difficulty, qb.title, qb.marks, qb.negative_marks, qb.status
         FROM question_bank qb
         INNER JOIN courses c ON c.id = qb.course_id
         LEFT JOIN subjects s ON s.id = qb.subject_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY qb.id DESC`,
        params
      );
      const list = rows as Array<Record<string, unknown>>;
      if (list.length === 0) {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="tzp-question-bank.csv"');
        res.send('\uFEFFNo questions found\n');
        return;
      }
      const headers = Object.keys(list[0]);
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = [headers.join(','), ...list.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="tzp-question-bank.csv"');
      res.send('\uFEFF' + csv);
    } catch (err) {
      next(err);
    }
  }
);

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

imsQuestionBankRouter.post(
  '/import-csv',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.create'),
  validateBody(bulkImportCsvSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const { courseId, subjectId, csvText } = req.body as {
        courseId: number;
        subjectId?: number | null;
        csvText: string;
      };

      const lines = csvText
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length < 2) {
        sendError(res, 400, 'CSV must include header row and at least one question row.', 'EMPTY_CSV');
        return;
      }

      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const validTypes = new Set([
        'MCQ',
        'MSQ',
        'TRUE_FALSE',
        'FILL_BLANK',
        'ONE_WORD',
        'SHORT_ANSWER',
        'LONG_ANSWER',
        'MATCH',
        'NUMERICAL',
        'IMAGE_BASED',
      ]);
      const validDiffs = new Set(['Easy', 'Medium', 'Hard']);

      const errors: Array<{ row: number; message: string }> = [];
      let importedCount = 0;
      const seenTitles = new Set<string>();

      await conn.beginTransaction();

      for (let idx = 1; idx < lines.length; idx += 1) {
        const vals = parseCsvLine(lines[idx]);
        const rowObj: Record<string, string> = {};
        headers.forEach((h, i) => {
          rowObj[h] = vals[i] ?? '';
        });

        const rowNum = idx + 1;
        const title = rowObj.title || '';
        const chapterName = rowObj.chapter_name || 'General';
        const qType = (rowObj.question_type || 'MCQ').toUpperCase();
        const diff = rowObj.difficulty || 'Medium';
        const marks = Number(rowObj.marks || '1');
        const negMarks = Number(rowObj.negative_marks || '0');
        const correct = rowObj.correct_answer || '';

        if (!title) {
          errors.push({ row: rowNum, message: 'Missing question title' });
          continue;
        }
        if (!validTypes.has(qType)) {
          errors.push({ row: rowNum, message: `Invalid question type: ${qType}` });
          continue;
        }
        if (!Number.isFinite(marks) || marks <= 0) {
          errors.push({ row: rowNum, message: `Invalid marks: ${rowObj.marks}` });
          continue;
        }
        if (!correct && ['MCQ', 'MSQ', 'TRUE_FALSE', 'FILL_BLANK'].includes(qType)) {
          errors.push({ row: rowNum, message: 'Missing correct_answer for objective question' });
          continue;
        }
        if (seenTitles.has(title.toLowerCase())) {
          errors.push({ row: rowNum, message: 'Duplicate question title in CSV' });
          continue;
        }

        const [dupDb] = await conn.query(
          `SELECT id FROM question_bank WHERE course_id = ? AND LOWER(title) = LOWER(?) AND deleted_at IS NULL LIMIT 1`,
          [courseId, title]
        );
        if ((dupDb as Array<unknown>).length > 0) {
          errors.push({ row: rowNum, message: 'Question already exists in Question Bank' });
          continue;
        }

        seenTitles.add(title.toLowerCase());
        const normalizedDiff = validDiffs.has(diff) ? diff : 'Medium';

        const [qRes] = await conn.query(
          `INSERT INTO question_bank (
             course_id, subject_id, chapter_name, topic_name, question_type, difficulty,
             title, description, correct_answer_json, explanation, marks, negative_marks, status, created_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Published', ?)`,
          [
            courseId,
            subjectId ?? null,
            chapterName,
            rowObj.topic_name || null,
            qType,
            normalizedDiff,
            title,
            rowObj.description || null,
            JSON.stringify(correct),
            rowObj.explanation || null,
            marks,
            Number.isFinite(negMarks) && negMarks >= 0 ? negMarks : 0,
            req.user!.id,
          ]
        );
        const qId = (qRes as { insertId: number }).insertId;

        const optKeys = [
          ['A', rowObj.option_a],
          ['B', rowObj.option_b],
          ['C', rowObj.option_c],
          ['D', rowObj.option_d],
        ];
        const correctLabels = correct
          .split(',')
          .map((s) => s.trim().toUpperCase());

        let order = 1;
        for (const [label, text] of optKeys) {
          if (text) {
            await conn.query(
              `INSERT INTO question_options (question_id, option_label, option_text, is_correct, sort_order)
               VALUES (?, ?, ?, ?, ?)`,
              [qId, label, text, correctLabels.includes(label) ? 1 : 0, order++]
            );
          }
        }
        importedCount += 1;
      }

      await conn.commit();
      sendSuccess(res, { importedCount, errorCount: errors.length, errors });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// ==========================================
// QUESTION BANK CRUD
// ==========================================
imsQuestionBankRouter.get('/', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const courseId = req.query.courseId ? Number(req.query.courseId) : null;
    const subjectId = req.query.subjectId ? Number(req.query.subjectId) : null;
    const chapter = typeof req.query.chapter === 'string' ? req.query.chapter.trim() : '';
    const questionType = typeof req.query.questionType === 'string' ? req.query.questionType : '';
    const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const conditions = ['qb.deleted_at IS NULL'];
    const params: unknown[] = [];

    if (courseId) {
      conditions.push('qb.course_id = ?');
      params.push(courseId);
    }
    if (subjectId) {
      conditions.push('qb.subject_id = ?');
      params.push(subjectId);
    }
    if (chapter) {
      conditions.push('qb.chapter_name LIKE ?');
      params.push(`%${chapter}%`);
    }
    if (questionType) {
      conditions.push('qb.question_type = ?');
      params.push(questionType);
    }
    if (difficulty) {
      conditions.push('qb.difficulty = ?');
      params.push(difficulty);
    }
    if (status) {
      conditions.push('qb.status = ?');
      params.push(status);
    }
    if (q) {
      conditions.push('(qb.title LIKE ? OR qb.chapter_name LIKE ? OR qb.topic_name LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }

    const [rows] = await pool.query(
      `SELECT qb.*, c.name AS course_name, s.name AS subject_name, u.full_name AS created_by_name
       FROM question_bank qb
       INNER JOIN courses c ON c.id = qb.course_id
       LEFT JOIN subjects s ON s.id = qb.subject_id
       INNER JOIN users u ON u.id = qb.created_by
       WHERE ${conditions.join(' AND ')}
       ORDER BY qb.created_at DESC
       LIMIT 200`,
      params
    );
    sendSuccess(res, { questions: rows });
  } catch (err) {
    next(err);
  }
});

imsQuestionBankRouter.get('/:id', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT qb.*, c.name AS course_name, s.name AS subject_name
       FROM question_bank qb
       INNER JOIN courses c ON c.id = qb.course_id
       LEFT JOIN subjects s ON s.id = qb.subject_id
       WHERE qb.id = ? AND qb.deleted_at IS NULL LIMIT 1`,
      [id]
    );
    const question = (rows as Array<Record<string, unknown>>)[0];
    if (!question) {
      sendError(res, 404, 'Question not found.', 'NOT_FOUND');
      return;
    }
    const [options] = await pool.query(
      `SELECT * FROM question_options WHERE question_id = ? ORDER BY sort_order ASC`,
      [id]
    );
    sendSuccess(res, { question, options });
  } catch (err) {
    next(err);
  }
});

imsQuestionBankRouter.post(
  '/',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.create'),
  validateBody(questionCreateSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const body = req.body as {
        academicSession: string;
        courseId: number;
        subjectId?: number | null;
        chapterName: string;
        topicName?: string | null;
        questionType: string;
        difficulty: string;
        title: string;
        description?: string | null;
        correctAnswer?: unknown;
        explanation?: string | null;
        marks: number;
        negativeMarks: number;
        status: string;
        options: Array<{ optionLabel: string; optionText: string; isCorrect: boolean }>;
      };

      await conn.beginTransaction();

      const [resQ] = await conn.query(
        `INSERT INTO question_bank (
           academic_session, course_id, subject_id, chapter_name, topic_name,
           question_type, difficulty, title, description, correct_answer_json,
           explanation, marks, negative_marks, status, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          body.academicSession,
          body.courseId,
          body.subjectId ?? null,
          body.chapterName,
          body.topicName ?? null,
          body.questionType,
          body.difficulty,
          body.title,
          body.description ?? null,
          body.correctAnswer !== undefined && body.correctAnswer !== null
            ? JSON.stringify(body.correctAnswer)
            : null,
          body.explanation ?? null,
          body.marks,
          body.negativeMarks,
          body.status,
          req.user!.id,
        ]
      );
      const questionId = (resQ as { insertId: number }).insertId;

      for (let i = 0; i < body.options.length; i += 1) {
        const opt = body.options[i];
        await conn.query(
          `INSERT INTO question_options (question_id, option_label, option_text, is_correct, sort_order)
           VALUES (?, ?, ?, ?, ?)`,
          [questionId, opt.optionLabel, opt.optionText, opt.isCorrect ? 1 : 0, i + 1]
        );
      }

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'create_question',
        entityType: 'question_bank',
        entityId: questionId,
        newValues: { title: body.title, type: body.questionType, marks: body.marks },
        ipAddress: req.ip,
      });

      sendSuccess(res, { id: questionId }, 201);
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

imsQuestionBankRouter.patch(
  '/:id',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.create'),
  validateBody(questionUpdateSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const id = Number(req.params.id);
      const [rows] = await conn.query(
        `SELECT * FROM question_bank WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
        [id]
      );
      const existing = (rows as Array<Record<string, unknown>>)[0];
      if (!existing) {
        sendError(res, 404, 'Question not found.', 'NOT_FOUND');
        return;
      }

      const body = req.body as Record<string, unknown>;
      await conn.beginTransaction();

      await conn.query(
        `UPDATE question_bank
         SET course_id = ?, subject_id = ?, chapter_name = ?, topic_name = ?,
             question_type = ?, difficulty = ?, title = ?, description = ?,
             correct_answer_json = ?, explanation = ?, marks = ?, negative_marks = ?, status = ?
         WHERE id = ?`,
        [
          body.courseId ?? existing.course_id,
          body.subjectId !== undefined ? body.subjectId : existing.subject_id,
          body.chapterName ?? existing.chapter_name,
          body.topicName !== undefined ? body.topicName : existing.topic_name,
          body.questionType ?? existing.question_type,
          body.difficulty ?? existing.difficulty,
          body.title ?? existing.title,
          body.description !== undefined ? body.description : existing.description,
          body.correctAnswer !== undefined
            ? body.correctAnswer !== null
              ? JSON.stringify(body.correctAnswer)
              : null
            : existing.correct_answer_json,
          body.explanation !== undefined ? body.explanation : existing.explanation,
          body.marks ?? existing.marks,
          body.negativeMarks ?? existing.negative_marks,
          body.status ?? existing.status,
          id,
        ]
      );

      if (Array.isArray(body.options)) {
        await conn.query(`DELETE FROM question_options WHERE question_id = ?`, [id]);
        for (let i = 0; i < body.options.length; i += 1) {
          const opt = body.options[i] as { optionLabel: string; optionText: string; isCorrect: boolean };
          await conn.query(
            `INSERT INTO question_options (question_id, option_label, option_text, is_correct, sort_order)
             VALUES (?, ?, ?, ?, ?)`,
            [id, opt.optionLabel, opt.optionText, opt.isCorrect ? 1 : 0, i + 1]
          );
        }
      }

      await conn.commit();
      sendSuccess(res, { message: 'Question updated.' });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

imsQuestionBankRouter.post(
  '/:id/duplicate',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.create'),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const id = Number(req.params.id);
      const [rows] = await conn.query(
        `SELECT * FROM question_bank WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
        [id]
      );
      const orig = (rows as Array<Record<string, unknown>>)[0];
      if (!orig) {
        sendError(res, 404, 'Question not found.', 'NOT_FOUND');
        return;
      }

      await conn.beginTransaction();
      const [ins] = await conn.query(
        `INSERT INTO question_bank (
           academic_session, course_id, subject_id, chapter_name, topic_name,
           question_type, difficulty, title, description, image_url, correct_answer_json,
           explanation, marks, negative_marks, status, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?)`,
        [
          orig.academic_session,
          orig.course_id,
          orig.subject_id,
          orig.chapter_name,
          orig.topic_name,
          orig.question_type,
          orig.difficulty,
          `${orig.title} (Copy)`,
          orig.description,
          orig.image_url,
          orig.correct_answer_json ? JSON.stringify(orig.correct_answer_json) : null,
          orig.explanation,
          orig.marks,
          orig.negative_marks,
          req.user!.id,
        ]
      );
      const newId = (ins as { insertId: number }).insertId;

      const [opts] = await conn.query(
        `SELECT option_label, option_text, is_correct, sort_order FROM question_options WHERE question_id = ?`,
        [id]
      );
      for (const o of opts as Array<Record<string, unknown>>) {
        await conn.query(
          `INSERT INTO question_options (question_id, option_label, option_text, is_correct, sort_order)
           VALUES (?, ?, ?, ?, ?)`,
          [newId, o.option_label, o.option_text, o.is_correct, o.sort_order]
        );
      }
      await conn.commit();
      sendSuccess(res, { id: newId }, 201);
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

imsQuestionBankRouter.delete(
  '/:id',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.create'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const [used] = await pool.query(
        `SELECT ex.id FROM exam_questions eq
         INNER JOIN exams ex ON ex.id = eq.exam_id
         WHERE eq.question_id = ? AND ex.status NOT IN ('Draft', 'Cancelled')
         LIMIT 1`,
        [id]
      );
      if ((used as Array<unknown>).length > 0) {
        sendError(
          res,
          409,
          'Cannot delete question already used in scheduled, active, or completed tests.',
          'QUESTION_IN_USE'
        );
        return;
      }

      await pool.query(`UPDATE question_bank SET deleted_at = NOW() WHERE id = ?`, [id]);
      sendSuccess(res, { message: 'Question deleted.' });
    } catch (err) {
      next(err);
    }
  }
);

imsQuestionBankRouter.post(
  '/:id/image',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.create'),
  uploadImageMiddleware.single('image'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!req.file) {
        sendError(res, 400, 'Image file is required.', 'FILE_REQUIRED');
        return;
      }
      const stored = await uploadBuffer({
        buffer: req.file.buffer,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        prefix: 'questions/images',
        visibility: 'public',
      });
      await pool.query(`UPDATE question_bank SET image_url = ? WHERE id = ?`, [stored.publicUrl, id]);
      sendSuccess(res, { imageUrl: stored.publicUrl });
    } catch (err) {
      next(err);
    }
  }
);
