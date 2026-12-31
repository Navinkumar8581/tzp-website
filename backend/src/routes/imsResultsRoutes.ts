import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requirePermission, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  gradingScaleCreateSchema,
  marksCorrectSchema,
  marksEntrySchema,
  marksImportCsvSchema,
  publishResultSchema,
} from '../validators/imsPhase4bSchemas.js';
import { calculateAndSaveResults } from '../services/resultCalculationService.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { logAudit } from '../services/auditService.js';

export const imsResultsRouter = Router();

imsResultsRouter.use(requireAuth);
imsResultsRouter.use(requireCsrf);

async function isTeacherAllowedForExamOrBatch(
  userId: number,
  examId: number,
  batchId?: number | null
): Promise<boolean> {
  if (batchId) {
    const [bRows] = await pool.query(
      `SELECT 1 FROM batch_teachers bt INNER JOIN teachers t ON t.id = bt.teacher_id
       WHERE bt.batch_id = ? AND t.user_id = ? LIMIT 1`,
      [batchId, userId]
    );
    return (bRows as Array<unknown>).length > 0;
  }
  const [exRows] = await pool.query(
    `SELECT 1 FROM exams ex
     LEFT JOIN batch_teachers bt ON bt.batch_id = ex.batch_id
     LEFT JOIN teachers t ON t.id = bt.teacher_id
     WHERE ex.id = ? AND (ex.created_by = ? OR t.user_id = ?) LIMIT 1`,
    [examId, userId, userId]
  );
  return (exRows as Array<unknown>).length > 0;
}

// ==========================================
// GRADING SCALES
// ==========================================
imsResultsRouter.get('/grading-scales', requireRole('ADMIN', 'TEACHER'), async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT gs.*, c.name AS course_name
       FROM grading_scales gs
       LEFT JOIN courses c ON c.id = gs.course_id
       ORDER BY gs.is_default DESC, gs.id ASC`
    );
    sendSuccess(res, { scales: rows });
  } catch (err) {
    next(err);
  }
});

imsResultsRouter.post(
  '/grading-scales',
  requireRole('ADMIN'),
  validateBody(gradingScaleCreateSchema),
  async (req, res, next) => {
    try {
      const { name, courseId, isDefault, rules } = req.body as {
        name: string;
        courseId?: number | null;
        isDefault: boolean;
        rules: Array<{ minPct: number; grade: string; division: string }>;
      };
      if (isDefault) {
        await pool.query(`UPDATE grading_scales SET is_default = 0`);
      }
      const [result] = await pool.query(
        `INSERT INTO grading_scales (name, course_id, rules_json, is_default, created_by)
         VALUES (?, ?, ?, ?, ?)`,
        [name, courseId ?? null, JSON.stringify(rules), isDefault ? 1 : 0, req.user!.id]
      );
      sendSuccess(res, { id: (result as { insertId: number }).insertId }, 201);
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// MARKS ENTRY SHEET, SAVE, IMPORT & CORRECTION
// ==========================================
imsResultsRouter.get(
  '/marks/sheet',
  requireRole('ADMIN', 'TEACHER'),
  async (req, res, next) => {
    try {
      const examId = Number(req.query.examId);
      const batchId = req.query.batchId ? Number(req.query.batchId) : null;
      const subjectId = req.query.subjectId ? Number(req.query.subjectId) : null;
      const subjectKey = subjectId ?? 0;

      if (!Number.isInteger(examId) || examId <= 0) {
        sendError(res, 400, 'Valid examId is required.', 'INVALID_EXAM');
        return;
      }

      if (req.user!.role === 'TEACHER') {
        const ok = await isTeacherAllowedForExamOrBatch(req.user!.id, examId, batchId);
        if (!ok) {
          sendError(res, 403, 'You are not authorized for this exam or batch.', 'FORBIDDEN');
          return;
        }
      }

      const [examRows] = await pool.query(`SELECT * FROM exams WHERE id = ? LIMIT 1`, [examId]);
      const exam = (examRows as Array<{ id: number; course_id: number; batch_id: number | null }>)[0];
      if (!exam) {
        sendError(res, 404, 'Exam not found.', 'NOT_FOUND');
        return;
      }

      const effectiveBatchId = batchId ?? exam.batch_id;
      const batchFilter = effectiveBatchId ? 'AND e.batch_id = ?' : '';
      const params: unknown[] = [examId, subjectKey, exam.course_id];
      if (effectiveBatchId) params.push(effectiveBatchId);

      const [students] = await pool.query(
        `SELECT st.id AS student_db_id, st.student_id AS student_code, st.full_name,
                e.batch_id, em.id AS mark_id, em.marks_obtained, em.grace_marks,
                em.attendance_status, em.remarks, em.status AS mark_status
         FROM enrolments e
         INNER JOIN students st ON st.id = e.student_id
         LEFT JOIN exam_marks em ON em.exam_id = ? AND em.student_id = st.id AND em.subject_key = ?
         WHERE e.course_id = ? AND e.status = 'active' AND st.deleted_at IS NULL ${batchFilter}
         ORDER BY st.full_name ASC`,
        params
      );

      sendSuccess(res, { exam, students });
    } catch (err) {
      next(err);
    }
  }
);

imsResultsRouter.post(
  '/marks/entry',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.enter_marks'),
  validateBody(marksEntrySchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const body = req.body as {
        examId: number;
        batchId?: number | null;
        subjectId?: number | null;
        maxMarks: number;
        passingMarks: number;
        finalize: boolean;
        correctionReason?: string | null;
        records: Array<{
          studentId: number;
          marksObtained: number;
          graceMarks: number;
          attendanceStatus: 'Present' | 'Absent' | 'Exempted';
          remarks?: string | null;
        }>;
      };

      if (req.user!.role === 'TEACHER') {
        const ok = await isTeacherAllowedForExamOrBatch(req.user!.id, body.examId, body.batchId);
        if (!ok) {
          sendError(res, 403, 'You are not authorized to enter marks for this exam/batch.', 'FORBIDDEN');
          return;
        }
        if (body.records.some((r) => r.graceMarks > 0)) {
          sendError(res, 403, 'Only Admin can authorize grace marks.', 'GRACE_MARKS_ADMIN_ONLY');
          return;
        }
      }

      const subjectId = body.subjectId ?? null;
      const subjectKey = subjectId ?? 0;

      await conn.beginTransaction();

      const seen = new Set<number>();
      for (const rec of body.records) {
        if (seen.has(rec.studentId)) {
          await conn.rollback();
          sendError(res, 400, `Duplicate marks entry for student #${rec.studentId}.`, 'DUPLICATE_MARKS');
          return;
        }
        seen.add(rec.studentId);

        const effectiveMarks = rec.attendanceStatus === 'Present' ? rec.marksObtained : 0;
        const effectiveGrace = rec.attendanceStatus === 'Present' ? rec.graceMarks : 0;

        if (effectiveMarks + effectiveGrace > body.maxMarks) {
          await conn.rollback();
          sendError(
            res,
            400,
            `Awarded marks + grace (${effectiveMarks + effectiveGrace}) cannot exceed maximum marks (${body.maxMarks}).`,
            'MARKS_EXCEED_MAX'
          );
          return;
        }

        const [existingRows] = await conn.query(
          `SELECT id, marks_obtained, grace_marks, status
           FROM exam_marks
           WHERE exam_id = ? AND student_id = ? AND subject_key = ?
           LIMIT 1`,
          [body.examId, rec.studentId, subjectKey]
        );
        const prev = (
          existingRows as Array<{
            id: number;
            marks_obtained: string;
            grace_marks: string;
            status: string;
          }>
        )[0];

        if (prev) {
          if (prev.status === 'Finalized' && req.user!.role !== 'ADMIN') {
            await conn.rollback();
            sendError(
              res,
              403,
              'Finalized marks can only be corrected by Admin or via marks correction.',
              'FINALIZED_MARKS_LOCKED'
            );
            return;
          }

          await conn.query(
            `UPDATE exam_marks
             SET max_marks = ?, passing_marks = ?, marks_obtained = ?, grace_marks = ?,
                 attendance_status = ?, remarks = ?, status = ?, entered_by = ?
             WHERE id = ?`,
            [
              body.maxMarks,
              body.passingMarks,
              effectiveMarks,
              effectiveGrace,
              rec.attendanceStatus,
              rec.remarks ?? null,
              body.finalize ? 'Finalized' : 'Draft',
              req.user!.id,
              prev.id,
            ]
          );

          if (
            Number(prev.marks_obtained) !== effectiveMarks ||
            Number(prev.grace_marks) !== effectiveGrace
          ) {
            await conn.query(
              `INSERT INTO marks_corrections (
                 exam_mark_id, old_marks, new_marks, old_grace, new_grace, reason, corrected_by
               ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [
                prev.id,
                prev.marks_obtained,
                effectiveMarks,
                prev.grace_marks,
                effectiveGrace,
                body.correctionReason || 'Marks updated',
                req.user!.id,
              ]
            );
          }
        } else {
          await conn.query(
            `INSERT INTO exam_marks (
               exam_id, student_id, batch_id, subject_id, subject_key, max_marks, passing_marks,
               marks_obtained, grace_marks, attendance_status, remarks, status, entered_by
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              body.examId,
              rec.studentId,
              body.batchId ?? null,
              subjectId,
              subjectKey,
              body.maxMarks,
              body.passingMarks,
              effectiveMarks,
              effectiveGrace,
              rec.attendanceStatus,
              rec.remarks ?? null,
              body.finalize ? 'Finalized' : 'Draft',
              req.user!.id,
            ]
          );
        }
      }

      await conn.commit();

      if (body.finalize) {
        await calculateAndSaveResults(body.examId);
      }

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: body.finalize ? 'finalize_exam_marks' : 'save_draft_exam_marks',
        entityType: 'exam_marks',
        entityId: body.examId,
        newValues: { count: body.records.length, subjectId },
        ipAddress: req.ip,
      });

      sendSuccess(res, { savedCount: body.records.length, finalized: body.finalize });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// Bulk CSV Marks Import (student_id,marks_obtained,attendance_status,remarks)
imsResultsRouter.post(
  '/marks/import-csv',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.enter_marks'),
  validateBody(marksImportCsvSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const { examId, batchId, subjectId, maxMarks, passingMarks, csvText } = req.body as {
        examId: number;
        batchId?: number | null;
        subjectId?: number | null;
        maxMarks: number;
        passingMarks: number;
        csvText: string;
      };

      const lines = csvText
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length < 2) {
        sendError(res, 400, 'CSV must have header and at least one student row.', 'EMPTY_CSV');
        return;
      }

      const [stRows] = await conn.query(
        `SELECT id, student_id FROM students WHERE deleted_at IS NULL`
      );
      const codeToId = new Map<string, number>();
      for (const s of stRows as Array<{ id: number; student_id: string }>) {
        codeToId.set(s.student_id.toUpperCase(), s.id);
      }

      const subjectKey = subjectId ?? 0;
      const errors: Array<{ row: number; message: string }> = [];
      let importedCount = 0;

      await conn.beginTransaction();

      for (let i = 1; i < lines.length; i += 1) {
        const parts = lines[i].split(',').map((p) => p.replace(/^"|"$/g, '').trim());
        const studentCode = (parts[0] || '').toUpperCase();
        const marksVal = Number(parts[1] || '0');
        const attStatus = (parts[2] || 'Present') as 'Present' | 'Absent' | 'Exempted';
        const remarks = parts[3] || null;

        const studentDbId = codeToId.get(studentCode);
        if (!studentDbId) {
          errors.push({ row: i + 1, message: `Unknown student ID: ${studentCode}` });
          continue;
        }
        if (attStatus === 'Present' && (!Number.isFinite(marksVal) || marksVal > maxMarks)) {
          errors.push({ row: i + 1, message: `Invalid marks ${parts[1]} (max ${maxMarks})` });
          continue;
        }

        const effectiveMarks = attStatus === 'Present' ? marksVal : 0;
        await conn.query(
          `INSERT INTO exam_marks (
             exam_id, student_id, batch_id, subject_id, subject_key, max_marks, passing_marks,
             marks_obtained, attendance_status, remarks, status, entered_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?)
           ON DUPLICATE KEY UPDATE
             marks_obtained = VALUES(marks_obtained),
             attendance_status = VALUES(attendance_status),
             remarks = VALUES(remarks)`,
          [
            examId,
            studentDbId,
            batchId ?? null,
            subjectId ?? null,
            subjectKey,
            maxMarks,
            passingMarks,
            effectiveMarks,
            attStatus,
            remarks,
            req.user!.id,
          ]
        );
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

// Correct Marks with Audit History & Automatic Rank Recalculation
imsResultsRouter.patch(
  '/marks/:id/correct',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.enter_marks'),
  validateBody(marksCorrectSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const id = Number(req.params.id);
      const body = req.body as {
        marksObtained: number;
        graceMarks?: number;
        attendanceStatus?: 'Present' | 'Absent' | 'Exempted';
        remarks?: string | null;
        reason: string;
      };

      await conn.beginTransaction();

      const [rows] = await conn.query(`SELECT * FROM exam_marks WHERE id = ? FOR UPDATE`, [id]);
      const existing = (
        rows as Array<{
          id: number;
          exam_id: number;
          batch_id: number | null;
          max_marks: string;
          marks_obtained: string;
          grace_marks: string;
          attendance_status: 'Present' | 'Absent' | 'Exempted';
          remarks: string | null;
        }>
      )[0];

      if (!existing) {
        await conn.rollback();
        sendError(res, 404, 'Marks record not found.', 'NOT_FOUND');
        return;
      }

      if (req.user!.role === 'TEACHER') {
        const ok = await isTeacherAllowedForExamOrBatch(
          req.user!.id,
          existing.exam_id,
          existing.batch_id
        );
        if (!ok) {
          await conn.rollback();
          sendError(res, 403, 'You are not authorized to correct this record.', 'FORBIDDEN');
          return;
        }
        if (body.graceMarks !== undefined && body.graceMarks > 0) {
          await conn.rollback();
          sendError(res, 403, 'Only Admin can authorize grace marks.', 'GRACE_MARKS_ADMIN_ONLY');
          return;
        }
      }

      const nextGrace = body.graceMarks ?? Number(existing.grace_marks);
      const nextAtt = body.attendanceStatus ?? existing.attendance_status;
      const nextMarks = nextAtt === 'Present' ? body.marksObtained : 0;

      if (nextMarks + nextGrace > Number(existing.max_marks)) {
        await conn.rollback();
        sendError(
          res,
          400,
          `Marks + grace (${nextMarks + nextGrace}) cannot exceed maximum marks (${existing.max_marks}).`,
          'MARKS_EXCEED_MAX'
        );
        return;
      }

      await conn.query(
        `UPDATE exam_marks SET marks_obtained = ?, grace_marks = ?, attendance_status = ?, remarks = ? WHERE id = ?`,
        [nextMarks, nextGrace, nextAtt, body.remarks !== undefined ? body.remarks : existing.remarks, id]
      );

      await conn.query(
        `INSERT INTO marks_corrections (exam_mark_id, old_marks, new_marks, old_grace, new_grace, reason, corrected_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, existing.marks_obtained, nextMarks, existing.grace_marks, nextGrace, body.reason, req.user!.id]
      );

      await conn.commit();

      await calculateAndSaveResults(existing.exam_id);

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'correct_exam_marks',
        entityType: 'exam_marks',
        entityId: id,
        oldValues: { marks: existing.marks_obtained, grace: existing.grace_marks },
        newValues: { marks: nextMarks, grace: nextGrace, reason: body.reason },
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Marks corrected and ranks recalculated.' });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

imsResultsRouter.get('/marks/:id/corrections', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT mc.*, u.full_name AS corrected_by_name
       FROM marks_corrections mc
       INNER JOIN users u ON u.id = mc.corrected_by
       WHERE mc.exam_mark_id = ?
       ORDER BY mc.created_at DESC`,
      [id]
    );
    sendSuccess(res, { corrections: rows });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// CALCULATE, MERIT LIST, PUBLISH & REPORT CARD
// ==========================================
imsResultsRouter.post(
  '/exams/:examId/calculate',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.enter_marks'),
  async (req, res, next) => {
    try {
      const examId = Number(req.params.examId);
      const result = await calculateAndSaveResults(examId);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

imsResultsRouter.post(
  '/exams/:examId/publish',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.publish_results'),
  validateBody(publishResultSchema),
  async (req, res, next) => {
    try {
      const examId = Number(req.params.examId);
      const { batchId, isPublished, publicationDate, notes } = req.body as {
        batchId?: number | null;
        isPublished: boolean;
        publicationDate?: string;
        notes?: string | null;
      };
      const pubDate = publicationDate || new Date().toISOString().slice(0, 10);

      if (isPublished) {
        await calculateAndSaveResults(examId);
      }

      if (batchId) {
        await pool.query(
          `UPDATE result_summaries SET is_published = ? WHERE exam_id = ? AND batch_id = ?`,
          [isPublished ? 1 : 0, examId, batchId]
        );
      } else {
        await pool.query(`UPDATE result_summaries SET is_published = ? WHERE exam_id = ?`, [
          isPublished ? 1 : 0,
          examId,
        ]);
        await pool.query(`UPDATE exams SET results_published = ? WHERE id = ?`, [
          isPublished ? 1 : 0,
          examId,
        ]);
      }

      await pool.query(
        `INSERT INTO result_publications (exam_id, batch_id, action, publication_date, notes, performed_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          examId,
          batchId ?? null,
          isPublished ? 'published' : 'unpublished',
          pubDate,
          notes ?? null,
          req.user!.id,
        ]
      );

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: isPublished ? 'publish_exam_results' : 'unpublish_exam_results',
        entityType: 'exam',
        entityId: examId,
        newValues: { batchId: batchId ?? null, pubDate },
        ipAddress: req.ip,
      });

      sendSuccess(res, { isPublished });
    } catch (err) {
      next(err);
    }
  }
);

imsResultsRouter.get('/exams/:examId/merit-list', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const examId = Number(req.params.examId);
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const params: unknown[] = [examId];
    let batchFilter = '';
    if (batchId) {
      batchFilter = 'AND rs.batch_id = ?';
      params.push(batchId);
    }

    const [rows] = await pool.query(
      `SELECT rs.*, st.student_id AS student_code, st.full_name AS student_name,
              b.name AS batch_name, c.name AS course_name
       FROM result_summaries rs
       INNER JOIN students st ON st.id = rs.student_id
       INNER JOIN courses c ON c.id = rs.course_id
       LEFT JOIN batches b ON b.id = rs.batch_id
       WHERE rs.exam_id = ? ${batchFilter}
       ORDER BY COALESCE(rs.course_rank, 999999) ASC, rs.total_obtained DESC`,
      params
    );
    sendSuccess(res, { meritList: rows });
  } catch (err) {
    next(err);
  }
});

imsResultsRouter.get(
  '/report-card/:examId/:studentId',
  requireRole('ADMIN', 'TEACHER'),
  async (req, res, next) => {
    try {
      const examId = Number(req.params.examId);
      const studentId = Number(req.params.studentId);

      const [sumRows] = await pool.query(
        `SELECT rs.*, ex.title AS exam_title, ex.exam_code, ex.start_date,
                st.student_id AS student_code, st.full_name AS student_name, st.father_guardian_name,
                c.name AS course_name, b.name AS batch_name
         FROM result_summaries rs
         INNER JOIN exams ex ON ex.id = rs.exam_id
         INNER JOIN students st ON st.id = rs.student_id
         INNER JOIN courses c ON c.id = rs.course_id
         LEFT JOIN batches b ON b.id = rs.batch_id
         WHERE rs.exam_id = ? AND rs.student_id = ? LIMIT 1`,
        [examId, studentId]
      );
      const summary = (sumRows as Array<Record<string, unknown>>)[0];
      if (!summary) {
        sendError(res, 404, 'Result summary not found. Please calculate results first.', 'NOT_FOUND');
        return;
      }

      const [subjects] = await pool.query(
        `SELECT em.*, COALESCE(s.name, 'Overall / Combined') AS subject_name
         FROM exam_marks em
         LEFT JOIN subjects s ON s.id = em.subject_id
         WHERE em.exam_id = ? AND em.student_id = ?`,
        [examId, studentId]
      );

      const [tplRows] = await pool.query(
        `SELECT * FROM report_card_templates WHERE is_default = 1 LIMIT 1`
      );
      const [contactRows] = await pool.query(`SELECT * FROM contact_settings WHERE id = 1 LIMIT 1`);

      sendSuccess(res, {
        summary,
        subjects,
        template: (tplRows as Array<unknown>)[0] ?? null,
        institute: (contactRows as Array<unknown>)[0] ?? null,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// RESULT REPORTS & CSV EXPORT
// ==========================================
async function buildResultReportRows(query: Record<string, unknown>) {
  const type = typeof query.type === 'string' ? query.type : 'exam';
  const examId = query.examId ? Number(query.examId) : null;
  const batchId = query.batchId ? Number(query.batchId) : null;

  const conds: string[] = [];
  const params: unknown[] = [];
  if (examId) {
    conds.push('rs.exam_id = ?');
    params.push(examId);
  }
  if (batchId) {
    conds.push('rs.batch_id = ?');
    params.push(batchId);
  }
  if (type === 'pass_fail') {
    conds.push("rs.result_status IN ('Pass', 'Fail')");
  } else if (type === 'absent') {
    conds.push("rs.result_status = 'Absent'");
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

  const [rows] = await pool.query(
    `SELECT ex.exam_code, ex.title AS exam_title, st.student_id AS student_code,
            st.full_name AS student_name, c.name AS course_name, b.name AS batch_name,
            rs.total_obtained, rs.total_max, rs.percentage, rs.grade, rs.division,
            rs.result_status, rs.batch_rank, rs.course_rank
     FROM result_summaries rs
     INNER JOIN exams ex ON ex.id = rs.exam_id
     INNER JOIN students st ON st.id = rs.student_id
     INNER JOIN courses c ON c.id = rs.course_id
     LEFT JOIN batches b ON b.id = rs.batch_id
     ${where}
     ORDER BY ex.id DESC, COALESCE(rs.course_rank, 999999) ASC`,
    params
  );
  return { type, rows: rows as Array<Record<string, unknown>> };
}

imsResultsRouter.get('/reports', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const result = await buildResultReportRows(req.query);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

imsResultsRouter.get('/export/excel', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const { type, rows } = await buildResultReportRows(req.query);
    if (rows.length === 0) {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="tzp-results-${type}.csv"`);
      res.send('\uFEFFNo records found\n');
      return;
    }
    const headers = Object.keys(rows[0]);
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="tzp-results-${type}.csv"`);
    res.send('\uFEFF' + csv);
  } catch (err) {
    next(err);
  }
});
