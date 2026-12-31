import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  imsAssignBatchTeacherSchema,
  imsBatchCreateSchema,
  imsBatchUpdateSchema,
  imsCourseCreateSchema,
  imsCourseUpdateSchema,
  imsEnrolStudentSchema,
  imsSubjectCreateSchema,
  imsTransferBatchSchema,
} from '../validators/imsPhase2Schemas.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { logAudit } from '../services/auditService.js';

export const imsCoursesBatchesRouter = Router();

imsCoursesBatchesRouter.use(requireAuth);
imsCoursesBatchesRouter.use(requireCsrf);

// ==========================================
// COURSES
// ==========================================
imsCoursesBatchesRouter.get('/courses', async (req, res, next) => {
  try {
    const activeOnly = req.query.active === 'true';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const conditions = ['c.deleted_at IS NULL'];
    const params: unknown[] = [];

    if (activeOnly) conditions.push('c.is_active = 1');
    if (['academic_coaching', 'computer_course', 'professional_training'].includes(category)) {
      conditions.push('c.category = ?');
      params.push(category);
    }

    const [rows] = await pool.query(
      `SELECT c.*,
              (SELECT COUNT(*) FROM batches b WHERE b.course_id = c.id AND b.deleted_at IS NULL AND b.status = 'active') AS active_batches_count,
              (SELECT COUNT(*) FROM enrolments e WHERE e.course_id = c.id AND e.status = 'active') AS active_students_count
       FROM courses c
       WHERE ${conditions.join(' AND ')}
       ORDER BY c.is_active DESC, c.name ASC`,
      params
    );
    sendSuccess(res, { courses: rows });
  } catch (err) {
    next(err);
  }
});

imsCoursesBatchesRouter.post(
  '/courses',
  requireRole('ADMIN'),
  validateBody(imsCourseCreateSchema),
  async (req, res, next) => {
    try {
      const body = req.body as {
        code?: string;
        name: string;
        category: string;
        duration?: string | null;
        description?: string | null;
        defaultFeeAmount: number;
        admissionFeeAmount: number;
        isActive: boolean;
      };

      const code =
        body.code?.trim().toUpperCase() ||
        `CRS-${body.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}-${Date.now().toString().slice(-4)}`;

      const [dup] = await pool.query(
        `SELECT id FROM courses WHERE LOWER(name) = LOWER(?) OR LOWER(code) = LOWER(?) LIMIT 1`,
        [body.name, code]
      );
      if ((dup as Array<{ id: number }>).length > 0) {
        sendError(res, 409, 'A course with this name or code already exists.', 'DUPLICATE_COURSE');
        return;
      }

      const [result] = await pool.query(
        `INSERT INTO courses (code, name, category, duration, description, default_fee_amount, admission_fee_amount, is_active, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          code,
          body.name,
          body.category,
          body.duration ?? null,
          body.description ?? null,
          body.defaultFeeAmount,
          body.admissionFeeAmount,
          body.isActive ? 1 : 0,
          req.user!.id,
        ]
      );
      const courseId = (result as { insertId: number }).insertId;

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'create_course',
        entityType: 'course',
        entityId: courseId,
        newValues: { code, name: body.name, category: body.category },
        ipAddress: req.ip,
      });

      sendSuccess(res, { id: courseId, code }, 201);
    } catch (err) {
      next(err);
    }
  }
);

imsCoursesBatchesRouter.patch(
  '/courses/:id',
  requireRole('ADMIN'),
  validateBody(imsCourseUpdateSchema),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const [rows] = await pool.query(`SELECT * FROM courses WHERE id = ? AND deleted_at IS NULL LIMIT 1`, [
        id,
      ]);
      const existing = (rows as Array<Record<string, unknown>>)[0];
      if (!existing) {
        sendError(res, 404, 'Course not found.', 'NOT_FOUND');
        return;
      }

      const body = req.body as Record<string, unknown>;
      await pool.query(
        `UPDATE courses
         SET name = ?, category = ?, duration = ?, description = ?,
             default_fee_amount = ?, admission_fee_amount = ?, is_active = ?
         WHERE id = ?`,
        [
          body.name ?? existing.name,
          body.category ?? existing.category,
          body.duration !== undefined ? body.duration : existing.duration,
          body.description !== undefined ? body.description : existing.description,
          body.defaultFeeAmount ?? existing.default_fee_amount,
          body.admissionFeeAmount ?? existing.admission_fee_amount,
          body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
          id,
        ]
      );

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'update_course',
        entityType: 'course',
        entityId: id,
        newValues: body,
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Course updated successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// SUBJECTS
// ==========================================
imsCoursesBatchesRouter.get('/subjects', async (req, res, next) => {
  try {
    const courseId = req.query.courseId ? Number(req.query.courseId) : null;
    const params: unknown[] = [];
    let where = 'WHERE s.is_active = 1';
    if (courseId) {
      where += ' AND (s.course_id = ? OR s.course_id IS NULL)';
      params.push(courseId);
    }
    const [rows] = await pool.query(
      `SELECT s.*, c.name AS course_name
       FROM subjects s
       LEFT JOIN courses c ON c.id = s.course_id
       ${where}
       ORDER BY s.name ASC`,
      params
    );
    sendSuccess(res, { subjects: rows });
  } catch (err) {
    next(err);
  }
});

imsCoursesBatchesRouter.post(
  '/subjects',
  requireRole('ADMIN'),
  validateBody(imsSubjectCreateSchema),
  async (req, res, next) => {
    try {
      const { courseId, name, code, isActive } = req.body as {
        courseId?: number | null;
        name: string;
        code?: string | null;
        isActive: boolean;
      };
      const [result] = await pool.query(
        `INSERT INTO subjects (course_id, name, code, is_active) VALUES (?, ?, ?, ?)`,
        [courseId ?? null, name, code ?? null, isActive ? 1 : 0]
      );
      sendSuccess(res, { id: (result as { insertId: number }).insertId }, 201);
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// BATCHES
// ==========================================
imsCoursesBatchesRouter.get('/batches', async (req, res, next) => {
  try {
    const courseId = req.query.courseId ? Number(req.query.courseId) : null;
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const conditions = ['b.deleted_at IS NULL'];
    const params: unknown[] = [];

    if (courseId) {
      conditions.push('b.course_id = ?');
      params.push(courseId);
    }
    if (['upcoming', 'active', 'completed', 'inactive'].includes(status)) {
      conditions.push('b.status = ?');
      params.push(status);
    }

    // If Teacher, scope to assigned batches unless ADMIN
    if (req.user!.role === 'TEACHER') {
      conditions.push(
        `EXISTS (SELECT 1 FROM batch_teachers bt INNER JOIN teachers t ON t.id = bt.teacher_id WHERE bt.batch_id = b.id AND t.user_id = ?)`
      );
      params.push(req.user!.id);
    }

    const [rows] = await pool.query(
      `SELECT b.*, c.name AS course_name, c.category AS course_category,
              (SELECT COUNT(*) FROM enrolments e WHERE e.batch_id = b.id AND e.status = 'active') AS enrolled_count,
              (SELECT GROUP_CONCAT(DISTINCT t.full_name SEPARATOR ', ')
               FROM batch_teachers bt INNER JOIN teachers t ON t.id = bt.teacher_id
               WHERE bt.batch_id = b.id) AS teacher_names
       FROM batches b
       INNER JOIN courses c ON c.id = b.course_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY b.status = 'active' DESC, b.start_date DESC`,
      params
    );
    sendSuccess(res, { batches: rows });
  } catch (err) {
    next(err);
  }
});

imsCoursesBatchesRouter.post(
  '/batches',
  requireRole('ADMIN'),
  validateBody(imsBatchCreateSchema),
  async (req, res, next) => {
    try {
      const body = req.body as {
        courseId: number;
        batchCode?: string;
        name: string;
        timingLabel: string;
        daysOfWeek: string;
        startDate: string;
        endDate?: string | null;
        capacity: number;
        status: string;
      };

      const batchCode =
        body.batchCode?.trim().toUpperCase() ||
        `TZP-BCH-${Date.now().toString().slice(-6)}`;

      const [result] = await pool.query(
        `INSERT INTO batches (course_id, batch_code, name, timing_label, days_of_week, start_date, end_date, capacity, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          body.courseId,
          batchCode,
          body.name,
          body.timingLabel,
          body.daysOfWeek,
          body.startDate,
          body.endDate ?? null,
          body.capacity,
          body.status,
          req.user!.id,
        ]
      );
      const batchId = (result as { insertId: number }).insertId;

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'create_batch',
        entityType: 'batch',
        entityId: batchId,
        newValues: { batchCode, name: body.name, courseId: body.courseId },
        ipAddress: req.ip,
      });

      sendSuccess(res, { id: batchId, batchCode }, 201);
    } catch (err) {
      next(err);
    }
  }
);

imsCoursesBatchesRouter.patch(
  '/batches/:id',
  requireRole('ADMIN'),
  validateBody(imsBatchUpdateSchema),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const [rows] = await pool.query(`SELECT * FROM batches WHERE id = ? AND deleted_at IS NULL LIMIT 1`, [
        id,
      ]);
      const existing = (rows as Array<Record<string, unknown>>)[0];
      if (!existing) {
        sendError(res, 404, 'Batch not found.', 'NOT_FOUND');
        return;
      }

      const body = req.body as Record<string, unknown>;
      await pool.query(
        `UPDATE batches
         SET course_id = ?, name = ?, timing_label = ?, days_of_week = ?,
             start_date = ?, end_date = ?, capacity = ?, status = ?
         WHERE id = ?`,
        [
          body.courseId ?? existing.course_id,
          body.name ?? existing.name,
          body.timingLabel ?? existing.timing_label,
          body.daysOfWeek ?? existing.days_of_week,
          body.startDate ?? existing.start_date,
          body.endDate !== undefined ? body.endDate : existing.end_date,
          body.capacity ?? existing.capacity,
          body.status ?? existing.status,
          id,
        ]
      );

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'update_batch',
        entityType: 'batch',
        entityId: id,
        newValues: body,
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Batch updated successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

imsCoursesBatchesRouter.delete('/batches/:id', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(`SELECT id, name FROM batches WHERE id = ? AND deleted_at IS NULL LIMIT 1`, [id]);
    const batch = (rows as Array<{ id: number; name: string }>)[0];
    if (!batch) {
      sendError(res, 404, 'Batch not found.', 'NOT_FOUND');
      return;
    }

    const [[activeEnrol]] = (await pool.query(
      `SELECT COUNT(*) AS cnt FROM enrolments WHERE batch_id = ? AND status = 'active'`,
      [id]
    )) as [Array<{ cnt: number }>, unknown];
    if (Number(activeEnrol.cnt) > 0) {
      sendError(
        res,
        409,
        `Cannot delete "${batch.name}" while ${activeEnrol.cnt} active student(s) are enrolled. Transfer or drop them first.`,
        'BATCH_HAS_ACTIVE_STUDENTS'
      );
      return;
    }

    await pool.query(`UPDATE batches SET deleted_at = NOW(), status = 'inactive' WHERE id = ?`, [id]);
    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'delete_batch',
      entityType: 'batch',
      entityId: id,
      oldValues: { name: batch.name },
      ipAddress: req.ip,
    });
    sendSuccess(res, { message: 'Batch deleted successfully.' });
  } catch (err) {
    next(err);
  }
});

// Assign teacher to batch
imsCoursesBatchesRouter.post(
  '/batches/:id/teachers',
  requireRole('ADMIN'),
  validateBody(imsAssignBatchTeacherSchema),
  async (req, res, next) => {
    try {
      const batchId = Number(req.params.id);
      const { teacherId, subjectId, isPrimary } = req.body as {
        teacherId: number;
        subjectId?: number | null;
        isPrimary: boolean;
      };

      await pool.query(
        `INSERT INTO batch_teachers (batch_id, teacher_id, subject_id, is_primary)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE is_primary = VALUES(is_primary)`,
        [batchId, teacherId, subjectId ?? null, isPrimary ? 1 : 0]
      );

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'assign_batch_teacher',
        entityType: 'batch',
        entityId: batchId,
        newValues: { teacherId, subjectId: subjectId ?? null },
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Teacher assigned to batch.' }, 201);
    } catch (err) {
      next(err);
    }
  }
);

// Remove teacher from batch
imsCoursesBatchesRouter.delete(
  '/batches/:id/teachers/:assignmentId',
  requireRole('ADMIN'),
  async (req, res, next) => {
    try {
      const batchId = Number(req.params.id);
      const assignmentId = Number(req.params.assignmentId);
      await pool.query(`DELETE FROM batch_teachers WHERE id = ? AND batch_id = ?`, [
        assignmentId,
        batchId,
      ]);
      sendSuccess(res, { message: 'Teacher removed from batch.' });
    } catch (err) {
      next(err);
    }
  }
);

// Get batch details, assigned teachers, and batch-wise student list
imsCoursesBatchesRouter.get('/batches/:id/students', async (req, res, next) => {
  try {
    const batchId = Number(req.params.id);
    if (req.user!.role === 'TEACHER') {
      const [authRows] = await pool.query(
        `SELECT 1 FROM batch_teachers bt INNER JOIN teachers t ON t.id = bt.teacher_id
         WHERE bt.batch_id = ? AND t.user_id = ? LIMIT 1`,
        [batchId, req.user!.id]
      );
      if ((authRows as Array<unknown>).length === 0) {
        sendError(res, 403, 'You are not assigned to this batch.', 'FORBIDDEN');
        return;
      }
    } else if (req.user!.role !== 'ADMIN') {
      sendError(res, 403, 'Access denied.', 'FORBIDDEN');
      return;
    }

    const [teachers] = await pool.query(
      `SELECT bt.id AS assignment_id, t.id AS teacher_id, t.teacher_code, t.full_name, t.phone,
              s.id AS subject_id, s.name AS subject_name, bt.is_primary
       FROM batch_teachers bt
       INNER JOIN teachers t ON t.id = bt.teacher_id
       LEFT JOIN subjects s ON s.id = bt.subject_id
       WHERE bt.batch_id = ?`,
      [batchId]
    );

    const [students] = await pool.query(
      `SELECT e.id AS enrolment_id, e.enrolment_date, e.agreed_fee, e.discount_amount, e.status AS enrolment_status,
              st.id AS student_db_id, st.student_id, st.full_name, st.mobile, st.guardian_mobile, st.status AS student_status
       FROM enrolments e
       INNER JOIN students st ON st.id = e.student_id
       WHERE e.batch_id = ? AND e.status = 'active' AND st.deleted_at IS NULL
       ORDER BY st.full_name ASC`,
      [batchId]
    );

    sendSuccess(res, { teachers, students });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// ENROLMENTS & BATCH TRANSFERS
// ==========================================
imsCoursesBatchesRouter.post(
  '/enrolments',
  requireRole('ADMIN'),
  validateBody(imsEnrolStudentSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const { studentId, courseId, batchId, enrolmentDate, agreedFee, discountAmount } =
        req.body as {
          studentId: number;
          courseId: number;
          batchId: number;
          enrolmentDate?: string;
          agreedFee?: number;
          discountAmount: number;
        };

      await conn.beginTransaction();

      const [dup] = await conn.query(
        `SELECT id FROM enrolments WHERE student_id = ? AND batch_id = ? AND status = 'active' LIMIT 1`,
        [studentId, batchId]
      );
      if ((dup as Array<unknown>).length > 0) {
        await conn.rollback();
        sendError(res, 409, 'Student is already actively enrolled in this batch.', 'DUPLICATE_ENROLMENT');
        return;
      }

      const [[batch]] = (await conn.query(
        `SELECT b.id, b.course_id, b.capacity, c.default_fee_amount,
                (SELECT COUNT(*) FROM enrolments e WHERE e.batch_id = b.id AND e.status = 'active') AS current_count
         FROM batches b
         INNER JOIN courses c ON c.id = b.course_id
         WHERE b.id = ? AND b.deleted_at IS NULL LIMIT 1`,
        [batchId]
      )) as [
        Array<{
          id: number;
          course_id: number;
          capacity: number;
          default_fee_amount: string;
          current_count: number;
        }>,
        unknown,
      ];

      if (!batch) {
        await conn.rollback();
        sendError(res, 404, 'Batch not found.', 'NOT_FOUND');
        return;
      }
      if (Number(batch.current_count) >= Number(batch.capacity)) {
        await conn.rollback();
        sendError(res, 400, 'Batch capacity is full.', 'BATCH_FULL');
        return;
      }

      const effectiveDate = enrolmentDate || new Date().toISOString().slice(0, 10);
      const fee = agreedFee !== undefined ? agreedFee : Number(batch.default_fee_amount);

      const [result] = await conn.query(
        `INSERT INTO enrolments (student_id, course_id, batch_id, enrolment_date, agreed_fee, discount_amount, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
        [studentId, courseId, batchId, effectiveDate, fee, discountAmount, req.user!.id]
      );
      const enrolmentId = (result as { insertId: number }).insertId;

      await conn.query(
        `INSERT INTO student_profile_history (student_id, action, summary, changes_json, performed_by)
         VALUES (?, 'enrolled', ?, ?, ?)`,
        [
          studentId,
          `Enrolled in batch #${batchId} (Course #${courseId})`,
          JSON.stringify({ enrolmentId, courseId, batchId, agreedFee: fee }),
          req.user!.id,
        ]
      );

      await conn.commit();
      sendSuccess(res, { id: enrolmentId }, 201);
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

imsCoursesBatchesRouter.post(
  '/enrolments/:id/transfer',
  requireRole('ADMIN'),
  validateBody(imsTransferBatchSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const enrolmentId = Number(req.params.id);
      const { targetBatchId, reason } = req.body as { targetBatchId: number; reason?: string | null };

      await conn.beginTransaction();

      const [rows] = await conn.query(
        `SELECT * FROM enrolments WHERE id = ? AND status = 'active' LIMIT 1`,
        [enrolmentId]
      );
      const oldEnrolment = (
        rows as Array<{
          id: number;
          student_id: number;
          course_id: number;
          batch_id: number;
          agreed_fee: string;
          discount_amount: string;
        }>
      )[0];

      if (!oldEnrolment) {
        await conn.rollback();
        sendError(res, 404, 'Active enrolment not found.', 'NOT_FOUND');
        return;
      }
      if (oldEnrolment.batch_id === targetBatchId) {
        await conn.rollback();
        sendError(res, 400, 'Student is already in the selected batch.', 'SAME_BATCH');
        return;
      }

      const [[targetBatch]] = (await conn.query(
        `SELECT b.id, b.course_id, b.name, b.capacity,
                (SELECT COUNT(*) FROM enrolments e WHERE e.batch_id = b.id AND e.status = 'active') AS current_count
         FROM batches b WHERE b.id = ? AND b.deleted_at IS NULL LIMIT 1`,
        [targetBatchId]
      )) as [
        Array<{ id: number; course_id: number; name: string; capacity: number; current_count: number }>,
        unknown,
      ];

      if (!targetBatch) {
        await conn.rollback();
        sendError(res, 404, 'Target batch not found.', 'NOT_FOUND');
        return;
      }
      if (Number(targetBatch.current_count) >= Number(targetBatch.capacity)) {
        await conn.rollback();
        sendError(res, 400, 'Target batch capacity is full.', 'BATCH_FULL');
        return;
      }

      await conn.query(
        `UPDATE enrolments SET status = 'transferred', transfer_reason = ? WHERE id = ?`,
        [reason ?? 'Batch transfer', enrolmentId]
      );

      const [newRes] = await conn.query(
        `INSERT INTO enrolments (
           student_id, course_id, batch_id, enrolment_date, agreed_fee, discount_amount,
           status, transferred_from_batch_id, transfer_reason, created_by
         ) VALUES (?, ?, ?, CURDATE(), ?, ?, 'active', ?, ?, ?)`,
        [
          oldEnrolment.student_id,
          targetBatch.course_id,
          targetBatchId,
          oldEnrolment.agreed_fee,
          oldEnrolment.discount_amount,
          oldEnrolment.batch_id,
          reason ?? 'Batch transfer',
          req.user!.id,
        ]
      );
      const newEnrolmentId = (newRes as { insertId: number }).insertId;

      await conn.query(
        `INSERT INTO student_profile_history (student_id, action, summary, changes_json, performed_by)
         VALUES (?, 'batch_transfer', ?, ?, ?)`,
        [
          oldEnrolment.student_id,
          `Transferred from batch #${oldEnrolment.batch_id} to ${targetBatch.name}`,
          JSON.stringify({
            fromBatchId: oldEnrolment.batch_id,
            toBatchId: targetBatchId,
            reason: reason ?? null,
          }),
          req.user!.id,
        ]
      );

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'transfer_student_batch',
        entityType: 'enrolment',
        entityId: newEnrolmentId,
        oldValues: { batchId: oldEnrolment.batch_id },
        newValues: { batchId: targetBatchId, reason: reason ?? null },
        ipAddress: req.ip,
      });

      sendSuccess(res, { newEnrolmentId });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);
