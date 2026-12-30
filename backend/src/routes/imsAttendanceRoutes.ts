import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requirePermission, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  attendanceSettingsUpdateSchema,
  correctAttendanceSchema,
  holidayCreateSchema,
  markStudentAttendanceSchema,
  markTeacherAttendanceSchema,
} from '../validators/imsPhase3aSchemas.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { logAudit } from '../services/auditService.js';

export const imsAttendanceRouter = Router();

imsAttendanceRouter.use(requireAuth);
imsAttendanceRouter.use(requireCsrf);

async function isTeacherAssignedToBatch(userId: number, batchId: number): Promise<boolean> {
  const [rows] = await pool.query(
    `SELECT 1 FROM batch_teachers bt
     INNER JOIN teachers t ON t.id = bt.teacher_id
     WHERE bt.batch_id = ? AND t.user_id = ? AND t.deleted_at IS NULL AND t.is_active = 1
     LIMIT 1`,
    [batchId, userId]
  );
  return (rows as Array<unknown>).length > 0;
}

async function getTeacherIdForUser(userId: number): Promise<number | null> {
  const [rows] = await pool.query(
    `SELECT id FROM teachers WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`,
    [userId]
  );
  return (rows as Array<{ id: number }>)[0]?.id ?? null;
}

// ==========================================
// HOLIDAYS & SETTINGS
// ==========================================
imsAttendanceRouter.get('/holidays', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM holidays WHERE is_active = 1 ORDER BY holiday_date DESC LIMIT 200`
    );
    sendSuccess(res, { holidays: rows });
  } catch (err) {
    next(err);
  }
});

imsAttendanceRouter.post(
  '/holidays',
  requireRole('ADMIN'),
  validateBody(holidayCreateSchema),
  async (req, res, next) => {
    try {
      const { holidayDate, title, description, holidayType } = req.body as {
        holidayDate: string;
        title: string;
        description?: string | null;
        holidayType: string;
      };
      const [dup] = await pool.query(
        `SELECT id FROM holidays WHERE holiday_date = ? AND is_active = 1 LIMIT 1`,
        [holidayDate]
      );
      if ((dup as Array<unknown>).length > 0) {
        sendError(res, 409, 'A holiday is already configured for this date.', 'DUPLICATE_HOLIDAY');
        return;
      }

      const [result] = await pool.query(
        `INSERT INTO holidays (holiday_date, title, description, holiday_type, is_active, created_by)
         VALUES (?, ?, ?, ?, 1, ?)
         ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description),
           holiday_type = VALUES(holiday_type), is_active = 1`,
        [holidayDate, title, description ?? null, holidayType, req.user!.id]
      );

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'create_holiday',
        entityType: 'holiday',
        entityId: (result as { insertId: number }).insertId,
        newValues: { holidayDate, title, holidayType },
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Holiday saved.' }, 201);
    } catch (err) {
      next(err);
    }
  }
);

imsAttendanceRouter.delete('/holidays/:id', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await pool.query(`UPDATE holidays SET is_active = 0 WHERE id = ?`, [id]);
    sendSuccess(res, { message: 'Holiday removed.' });
  } catch (err) {
    next(err);
  }
});

imsAttendanceRouter.get('/settings', requireRole('ADMIN', 'TEACHER'), async (_req, res, next) => {
  try {
    const [rows] = await pool.query(`SELECT * FROM attendance_settings WHERE id = 1 LIMIT 1`);
    sendSuccess(res, { settings: (rows as Array<unknown>)[0] ?? null });
  } catch (err) {
    next(err);
  }
});

imsAttendanceRouter.put(
  '/settings',
  requireRole('ADMIN'),
  validateBody(attendanceSettingsUpdateSchema),
  async (req, res, next) => {
    try {
      const { workingDays, autoLockAfterDays, lateThresholdMinutes, requireCorrectionReason } =
        req.body as {
          workingDays: string[];
          autoLockAfterDays?: number | null;
          lateThresholdMinutes: number;
          requireCorrectionReason: boolean;
        };
      await pool.query(
        `UPDATE attendance_settings
         SET working_days_json = ?, auto_lock_after_days = ?, late_threshold_minutes = ?,
             require_correction_reason = ?, updated_by = ?
         WHERE id = 1`,
        [
          JSON.stringify(workingDays),
          autoLockAfterDays ?? null,
          lateThresholdMinutes,
          requireCorrectionReason ? 1 : 0,
          req.user!.id,
        ]
      );
      sendSuccess(res, { message: 'Attendance settings updated.' });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// STUDENT ATTENDANCE SHEET & MARKING
// ==========================================
imsAttendanceRouter.get(
  '/sheet',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('attendance.view'),
  async (req, res, next) => {
    try {
      const batchId = Number(req.query.batchId);
      const attendanceDate =
        typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
          ? req.query.date
          : new Date().toISOString().slice(0, 10);
      const periodNumber = Math.min(Math.max(Number(req.query.periodNumber) || 1, 1), 12);
      const subjectId = req.query.subjectId ? Number(req.query.subjectId) : null;
      const subjectKey = subjectId ?? 0;

      if (!Number.isInteger(batchId) || batchId <= 0) {
        sendError(res, 400, 'Valid batchId is required.', 'INVALID_BATCH');
        return;
      }

      if (req.user!.role === 'TEACHER') {
        const assigned = await isTeacherAssignedToBatch(req.user!.id, batchId);
        if (!assigned) {
          sendError(res, 403, 'You are not assigned to this batch.', 'FORBIDDEN');
          return;
        }
      }

      const [holidayRows] = await pool.query(
        `SELECT id, title, holiday_type FROM holidays WHERE holiday_date = ? AND is_active = 1 LIMIT 1`,
        [attendanceDate]
      );
      const holiday = (holidayRows as Array<{ id: number; title: string; holiday_type: string }>)[0] ?? null;

      const [sessionRows] = await pool.query(
        `SELECT * FROM attendance_sessions
         WHERE batch_id = ? AND attendance_date = ? AND period_number = ? AND subject_key = ?
         LIMIT 1`,
        [batchId, attendanceDate, periodNumber, subjectKey]
      );
      const session = (sessionRows as Array<{ id: number; is_locked: number }>)[0] ?? null;

      const [students] = await pool.query(
        `SELECT st.id AS student_db_id, st.student_id, st.full_name, st.mobile, st.photo_url,
                e.id AS enrolment_id,
                sa.id AS attendance_id, sa.status, sa.remarks
         FROM enrolments e
         INNER JOIN students st ON st.id = e.student_id
         LEFT JOIN student_attendance sa ON sa.session_id = ? AND sa.student_id = st.id
         WHERE e.batch_id = ?
           AND e.status = 'active'
           AND e.enrolment_date <= ?
           AND st.status = 'active'
           AND st.deleted_at IS NULL
         ORDER BY st.full_name ASC`,
        [session?.id ?? 0, batchId, attendanceDate]
      );

      sendSuccess(res, {
        attendanceDate,
        batchId,
        periodNumber,
        subjectId,
        holiday,
        session,
        students,
      });
    } catch (err) {
      next(err);
    }
  }
);

imsAttendanceRouter.post(
  '/mark',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('attendance.mark'),
  validateBody(markStudentAttendanceSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const body = req.body as {
        batchId: number;
        attendanceDate: string;
        periodNumber: number;
        subjectId?: number | null;
        sessionLabel?: string | null;
        notes?: string | null;
        correctionReason?: string | null;
        records: Array<{ studentId: number; status: string; remarks?: string | null }>;
      };

      if (req.user!.role === 'TEACHER') {
        const assigned = await isTeacherAssignedToBatch(req.user!.id, body.batchId);
        if (!assigned) {
          sendError(res, 403, 'You can only mark attendance for your assigned batches.', 'FORBIDDEN');
          return;
        }
      }

      const subjectId = body.subjectId ?? null;
      const subjectKey = subjectId ?? 0;

      await conn.beginTransaction();

      const [[batch]] = (await conn.query(
        `SELECT id, course_id FROM batches WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
        [body.batchId]
      )) as [Array<{ id: number; course_id: number }>, unknown];
      if (!batch) {
        await conn.rollback();
        sendError(res, 404, 'Batch not found.', 'NOT_FOUND');
        return;
      }

      // Check holiday
      const [holidayRows] = await conn.query(
        `SELECT title FROM holidays WHERE holiday_date = ? AND is_active = 1 LIMIT 1`,
        [body.attendanceDate]
      );
      if ((holidayRows as Array<unknown>).length > 0 && req.user!.role !== 'ADMIN') {
        const nonHoliday = body.records.some((r) => r.status !== 'Holiday');
        if (nonHoliday) {
          await conn.rollback();
          sendError(
            res,
            400,
            'Selected date is a configured holiday. Only Admin can override or mark Holiday.',
            'HOLIDAY_DATE'
          );
          return;
        }
      }

      // Find or create session
      const [existingSess] = await conn.query(
        `SELECT id, is_locked FROM attendance_sessions
         WHERE batch_id = ? AND attendance_date = ? AND period_number = ? AND subject_key = ?
         LIMIT 1`,
        [body.batchId, body.attendanceDate, body.periodNumber, subjectKey]
      );

      let sessionId: number;
      let isUpdate = false;

      if ((existingSess as Array<{ id: number; is_locked: number }>).length > 0) {
        const sess = (existingSess as Array<{ id: number; is_locked: number }>)[0];
        if (sess.is_locked === 1) {
          await conn.rollback();
          sendError(
            res,
            409,
            'This attendance session is locked. Unlock or use Admin correction.',
            'SESSION_LOCKED'
          );
          return;
        }
        // Check if teacher has attendance.correct permission to update existing records
        if (
          req.user!.role !== 'ADMIN' &&
          !(req.userPermissions ?? []).includes('attendance.correct')
        ) {
          await conn.rollback();
          sendError(
            res,
            403,
            'Attendance already marked for this session. Correction permission is required to modify.',
            'CORRECTION_PERMISSION_REQUIRED'
          );
          return;
        }
        sessionId = sess.id;
        isUpdate = true;
      } else {
        const teacherId =
          req.user!.role === 'TEACHER' ? await getTeacherIdForUser(req.user!.id) : null;
        const [sessRes] = await conn.query(
          `INSERT INTO attendance_sessions (
             batch_id, course_id, subject_id, subject_key, attendance_date, period_number,
             session_label, teacher_id, marked_by, notes
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            body.batchId,
            batch.course_id,
            subjectId,
            subjectKey,
            body.attendanceDate,
            body.periodNumber,
            body.sessionLabel ?? null,
            teacherId,
            req.user!.id,
            body.notes ?? null,
          ]
        );
        sessionId = (sessRes as { insertId: number }).insertId;
      }

      // Validate all students belong to active enrolment in this batch on attendanceDate
      const [validEnrolments] = await conn.query(
        `SELECT e.id AS enrolment_id, e.student_id
         FROM enrolments e
         INNER JOIN students st ON st.id = e.student_id
         WHERE e.batch_id = ?
           AND e.status = 'active'
           AND e.enrolment_date <= ?
           AND st.status = 'active'
           AND st.deleted_at IS NULL`,
        [body.batchId, body.attendanceDate]
      );
      const studentToEnrolment = new Map<number, number>();
      for (const row of validEnrolments as Array<{ enrolment_id: number; student_id: number }>) {
        studentToEnrolment.set(row.student_id, row.enrolment_id);
      }

      // Deduplicate incoming records by studentId
      const seenStudents = new Set<number>();
      for (const rec of body.records) {
        if (seenStudents.has(rec.studentId)) {
          await conn.rollback();
          sendError(
            res,
            400,
            `Duplicate attendance entry for student #${rec.studentId} in the same session.`,
            'DUPLICATE_STUDENT_ATTENDANCE'
          );
          return;
        }
        seenStudents.add(rec.studentId);

        const enrolmentId = studentToEnrolment.get(rec.studentId);
        if (!enrolmentId) {
          await conn.rollback();
          sendError(
            res,
            400,
            `Student #${rec.studentId} is inactive or not actively enrolled in this batch on ${body.attendanceDate}.`,
            'INVALID_ENROLMENT_FOR_ATTENDANCE'
          );
          return;
        }

        if (isUpdate) {
          const [existingRec] = await conn.query(
            `SELECT id, status FROM student_attendance WHERE session_id = ? AND student_id = ? LIMIT 1`,
            [sessionId, rec.studentId]
          );
          const prev = (existingRec as Array<{ id: number; status: string }>)[0];
          if (prev) {
            if (prev.status !== rec.status) {
              await conn.query(
                `UPDATE student_attendance SET status = ?, remarks = ?, marked_by = ? WHERE id = ?`,
                [rec.status, rec.remarks ?? null, req.user!.id, prev.id]
              );
              await conn.query(
                `INSERT INTO attendance_corrections (target_type, student_attendance_id, old_status, new_status, reason, corrected_by)
                 VALUES ('student', ?, ?, ?, ?, ?)`,
                [
                  prev.id,
                  prev.status,
                  rec.status,
                  body.correctionReason || 'Session attendance updated',
                  req.user!.id,
                ]
              );
            }
            continue;
          }
        }

        await conn.query(
          `INSERT INTO student_attendance (
             session_id, student_id, enrolment_id, batch_id, attendance_date, status, remarks, marked_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            sessionId,
            rec.studentId,
            enrolmentId,
            body.batchId,
            body.attendanceDate,
            rec.status,
            rec.remarks ?? null,
            req.user!.id,
          ]
        );
      }

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: isUpdate ? 'update_student_attendance' : 'mark_student_attendance',
        entityType: 'attendance_session',
        entityId: sessionId,
        newValues: {
          batchId: body.batchId,
          attendanceDate: body.attendanceDate,
          periodNumber: body.periodNumber,
          count: body.records.length,
        },
        ipAddress: req.ip,
      });

      sendSuccess(res, { sessionId, updated: isUpdate }, isUpdate ? 200 : 201);
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// Lock / Unlock Session (Admin only)
imsAttendanceRouter.post('/sessions/:sessionId/lock', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const sessionId = Number(req.params.sessionId);
    await pool.query(
      `UPDATE attendance_sessions SET is_locked = 1, locked_by = ?, locked_at = NOW() WHERE id = ?`,
      [req.user!.id, sessionId]
    );
    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'lock_attendance_session',
      entityType: 'attendance_session',
      entityId: sessionId,
      ipAddress: req.ip,
    });
    sendSuccess(res, { message: 'Attendance session locked.' });
  } catch (err) {
    next(err);
  }
});

imsAttendanceRouter.post('/sessions/:sessionId/unlock', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const sessionId = Number(req.params.sessionId);
    await pool.query(
      `UPDATE attendance_sessions SET is_locked = 0, locked_by = NULL, locked_at = NULL WHERE id = ?`,
      [sessionId]
    );
    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'unlock_attendance_session',
      entityType: 'attendance_session',
      entityId: sessionId,
      ipAddress: req.ip,
    });
    sendSuccess(res, { message: 'Attendance session unlocked.' });
  } catch (err) {
    next(err);
  }
});

// Correct individual student attendance record
imsAttendanceRouter.patch(
  '/student/:id/correct',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('attendance.correct'),
  validateBody(correctAttendanceSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const id = Number(req.params.id);
      const { newStatus, reason, remarks } = req.body as {
        newStatus: string;
        reason: string;
        remarks?: string | null;
      };

      await conn.beginTransaction();

      const [rows] = await conn.query(
        `SELECT sa.id, sa.status, sa.batch_id, s.is_locked
         FROM student_attendance sa
         INNER JOIN attendance_sessions s ON s.id = sa.session_id
         WHERE sa.id = ? LIMIT 1`,
        [id]
      );
      const existing = (rows as Array<{ id: number; status: string; batch_id: number; is_locked: number }>)[0];
      if (!existing) {
        await conn.rollback();
        sendError(res, 404, 'Attendance record not found.', 'NOT_FOUND');
        return;
      }

      if (req.user!.role === 'TEACHER') {
        const assigned = await isTeacherAssignedToBatch(req.user!.id, existing.batch_id);
        if (!assigned) {
          await conn.rollback();
          sendError(res, 403, 'You are not assigned to this batch.', 'FORBIDDEN');
          return;
        }
        if (existing.is_locked === 1) {
          await conn.rollback();
          sendError(res, 409, 'Locked attendance can only be corrected by Admin.', 'SESSION_LOCKED');
          return;
        }
      }

      await conn.query(
        `UPDATE student_attendance SET status = ?, remarks = ? WHERE id = ?`,
        [newStatus, remarks ?? null, id]
      );

      await conn.query(
        `INSERT INTO attendance_corrections (target_type, student_attendance_id, old_status, new_status, reason, corrected_by)
         VALUES ('student', ?, ?, ?, ?, ?)`,
        [id, existing.status, newStatus, reason, req.user!.id]
      );

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'correct_student_attendance',
        entityType: 'student_attendance',
        entityId: id,
        oldValues: { status: existing.status },
        newValues: { status: newStatus, reason },
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Attendance corrected with audit trail.' });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

imsAttendanceRouter.get(
  '/corrections',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('attendance.view'),
  async (req, res, next) => {
    try {
      const params: unknown[] = [];
      let teacherFilter = '';
      if (req.user!.role === 'TEACHER') {
        teacherFilter = `AND EXISTS (
          SELECT 1 FROM batch_teachers bt INNER JOIN teachers t ON t.id = bt.teacher_id
          WHERE bt.batch_id = sa.batch_id AND t.user_id = ?
        )`;
        params.push(req.user!.id);
      }

      const [rows] = await pool.query(
        `SELECT ac.*, st.student_id AS student_code, st.full_name AS student_name,
                sa.attendance_date, b.name AS batch_name, u.full_name AS corrected_by_name
         FROM attendance_corrections ac
         LEFT JOIN student_attendance sa ON sa.id = ac.student_attendance_id
         LEFT JOIN students st ON st.id = sa.student_id
         LEFT JOIN batches b ON b.id = sa.batch_id
         INNER JOIN users u ON u.id = ac.corrected_by
         WHERE ac.target_type = 'student' ${teacherFilter}
         ORDER BY ac.created_at DESC
         LIMIT 100`,
        params
      );
      sendSuccess(res, { corrections: rows });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// TEACHER ATTENDANCE
// ==========================================
imsAttendanceRouter.get('/teachers', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const attendanceDate =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : new Date().toISOString().slice(0, 10);

    const [rows] = await pool.query(
      `SELECT t.id AS teacher_id, t.teacher_code, t.full_name, t.phone,
              ta.id AS attendance_id, ta.status, ta.check_in_time, ta.remarks
       FROM teachers t
       LEFT JOIN teacher_attendance ta ON ta.teacher_id = t.id AND ta.attendance_date = ?
       WHERE t.deleted_at IS NULL AND t.is_active = 1
       ORDER BY t.full_name ASC`,
      [attendanceDate]
    );

    sendSuccess(res, { attendanceDate, teachers: rows });
  } catch (err) {
    next(err);
  }
});

imsAttendanceRouter.post(
  '/teachers/mark',
  requireRole('ADMIN'),
  validateBody(markTeacherAttendanceSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const { attendanceDate, records } = req.body as {
        attendanceDate: string;
        records: Array<{
          teacherId: number;
          status: string;
          checkInTime?: string | null;
          remarks?: string | null;
        }>;
      };

      await conn.beginTransaction();

      for (const rec of records) {
        const [existingRows] = await conn.query(
          `SELECT id, status FROM teacher_attendance WHERE teacher_id = ? AND attendance_date = ? LIMIT 1`,
          [rec.teacherId, attendanceDate]
        );
        const prev = (existingRows as Array<{ id: number; status: string }>)[0];

        if (prev) {
          await conn.query(
            `UPDATE teacher_attendance SET status = ?, check_in_time = ?, remarks = ?, marked_by = ? WHERE id = ?`,
            [rec.status, rec.checkInTime ?? null, rec.remarks ?? null, req.user!.id, prev.id]
          );
          if (prev.status !== rec.status) {
            await conn.query(
              `INSERT INTO attendance_corrections (target_type, teacher_attendance_id, old_status, new_status, reason, corrected_by)
               VALUES ('teacher', ?, ?, ?, 'Updated by Admin', ?)`,
              [prev.id, prev.status, rec.status, req.user!.id]
            );
          }
        } else {
          await conn.query(
            `INSERT INTO teacher_attendance (teacher_id, attendance_date, status, check_in_time, remarks, marked_by)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [rec.teacherId, attendanceDate, rec.status, rec.checkInTime ?? null, rec.remarks ?? null, req.user!.id]
          );
        }
      }

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'mark_teacher_attendance',
        entityType: 'teacher_attendance',
        entityId: attendanceDate,
        newValues: { count: records.length },
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Teacher attendance saved.' });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

imsAttendanceRouter.get('/teachers/report', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const month =
      typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : new Date().toISOString().slice(0, 7);

    const params: unknown[] = [month];
    let filter = '';
    if (req.user!.role === 'TEACHER') {
      filter = 'AND t.user_id = ?';
      params.push(req.user!.id);
    }

    const [rows] = await pool.query(
      `SELECT t.id AS teacher_id, t.teacher_code, t.full_name,
              COUNT(ta.id) AS total_days,
              SUM(CASE WHEN ta.status = 'Present' THEN 1 ELSE 0 END) AS present_days,
              SUM(CASE WHEN ta.status = 'Late' THEN 1 ELSE 0 END) AS late_days,
              SUM(CASE WHEN ta.status = 'Absent' THEN 1 ELSE 0 END) AS absent_days,
              SUM(CASE WHEN ta.status = 'Leave' THEN 1 ELSE 0 END) AS leave_days
       FROM teachers t
       LEFT JOIN teacher_attendance ta ON ta.teacher_id = t.id AND DATE_FORMAT(ta.attendance_date, '%Y-%m') = ?
       WHERE t.deleted_at IS NULL ${filter}
       GROUP BY t.id, t.teacher_code, t.full_name
       ORDER BY t.full_name ASC`,
      params
    );

    sendSuccess(res, { month, report: rows });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// ATTENDANCE DASHBOARD & REPORTS & EXPORTS
// ==========================================
imsAttendanceRouter.get(
  '/dashboard',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('attendance.view'),
  async (req, res, next) => {
    try {
      const date =
        typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
          ? req.query.date
          : new Date().toISOString().slice(0, 10);
      const month = date.slice(0, 7);

      const isTeacher = req.user!.role === 'TEACHER';
      const batchScope = isTeacher
        ? `AND EXISTS (SELECT 1 FROM batch_teachers bt INNER JOIN teachers t ON t.id = bt.teacher_id WHERE bt.batch_id = b.id AND t.user_id = ?)`
        : '';
      const scopeParams = isTeacher ? [req.user!.id] : [];

      const [[enrolledStats]] = (await pool.query(
        `SELECT COUNT(DISTINCT e.student_id) AS total_enrolled
         FROM enrolments e
         INNER JOIN batches b ON b.id = e.batch_id
         INNER JOIN students s ON s.id = e.student_id
         WHERE e.status = 'active' AND s.status = 'active' AND s.deleted_at IS NULL ${batchScope}`,
        scopeParams
      )) as [Array<{ total_enrolled: number }>, unknown];

      const [[todayStats]] = (await pool.query(
        `SELECT
           SUM(CASE WHEN sa.status = 'Present' THEN 1 ELSE 0 END) AS present_today,
           SUM(CASE WHEN sa.status = 'Late' THEN 1 ELSE 0 END) AS late_today,
           SUM(CASE WHEN sa.status = 'Absent' THEN 1 ELSE 0 END) AS absent_today,
           SUM(CASE WHEN sa.status = 'Leave' THEN 1 ELSE 0 END) AS leave_today,
           COUNT(sa.id) AS total_marked_today
         FROM student_attendance sa
         INNER JOIN batches b ON b.id = sa.batch_id
         WHERE sa.attendance_date = ? ${batchScope}`,
        [date, ...scopeParams]
      )) as [
        Array<{
          present_today: number;
          late_today: number;
          absent_today: number;
          leave_today: number;
          total_marked_today: number;
        }>,
        unknown,
      ];

      const [batchSummary] = await pool.query(
        `SELECT b.id AS batch_id, b.batch_code, b.name AS batch_name, c.name AS course_name,
                SUM(CASE WHEN sa.status IN ('Present','Late') THEN 1 ELSE 0 END) AS present_count,
                SUM(CASE WHEN sa.status = 'Absent' THEN 1 ELSE 0 END) AS absent_count,
                SUM(CASE WHEN sa.status = 'Leave' THEN 1 ELSE 0 END) AS leave_count,
                COUNT(sa.id) AS marked_count
         FROM batches b
         INNER JOIN courses c ON c.id = b.course_id
         LEFT JOIN student_attendance sa ON sa.batch_id = b.id AND sa.attendance_date = ?
         WHERE b.deleted_at IS NULL AND b.status = 'active' ${batchScope}
         GROUP BY b.id, b.batch_code, b.name, c.name
         ORDER BY b.name ASC`,
        [date, ...scopeParams]
      );

      const [monthlyTrend] = await pool.query(
        `SELECT sa.attendance_date,
                SUM(CASE WHEN sa.status IN ('Present','Late') THEN 1 ELSE 0 END) AS present_count,
                SUM(CASE WHEN sa.status = 'Absent' THEN 1 ELSE 0 END) AS absent_count,
                COUNT(sa.id) AS total_count
         FROM student_attendance sa
         INNER JOIN batches b ON b.id = sa.batch_id
         WHERE DATE_FORMAT(sa.attendance_date, '%Y-%m') = ? ${batchScope}
         GROUP BY sa.attendance_date
         ORDER BY sa.attendance_date ASC`,
        [month, ...scopeParams]
      );

      const totalMarked = Number(todayStats?.total_marked_today ?? 0);
      const presentPlusLate =
        Number(todayStats?.present_today ?? 0) + Number(todayStats?.late_today ?? 0);
      const attendancePercentage =
        totalMarked > 0 ? Math.round((presentPlusLate / totalMarked) * 1000) / 10 : 0;

      sendSuccess(res, {
        date,
        month,
        summary: {
          totalEnrolled: Number(enrolledStats?.total_enrolled ?? 0),
          presentToday: Number(todayStats?.present_today ?? 0),
          lateToday: Number(todayStats?.late_today ?? 0),
          absentToday: Number(todayStats?.absent_today ?? 0),
          leaveToday: Number(todayStats?.leave_today ?? 0),
          totalMarkedToday: totalMarked,
          attendancePercentage,
        },
        batchSummary,
        monthlyTrend,
      });
    } catch (err) {
      next(err);
    }
  }
);

async function buildAttendanceReportRows(req: {
  user?: { id: number; role: string };
  query: Record<string, unknown>;
}) {
  const type = typeof req.query.type === 'string' ? req.query.type : 'daily';
  const date =
    typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : new Date().toISOString().slice(0, 10);
  const month =
    typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
      ? req.query.month
      : date.slice(0, 7);
  const batchId = req.query.batchId ? Number(req.query.batchId) : null;
  const courseId = req.query.courseId ? Number(req.query.courseId) : null;

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (req.user?.role === 'TEACHER') {
    conditions.push(
      `EXISTS (SELECT 1 FROM batch_teachers bt INNER JOIN teachers t ON t.id = bt.teacher_id WHERE bt.batch_id = b.id AND t.user_id = ?)`
    );
    params.push(req.user.id);
  }
  if (batchId) {
    conditions.push('b.id = ?');
    params.push(batchId);
  }
  if (courseId) {
    conditions.push('c.id = ?');
    params.push(courseId);
  }

  if (type === 'daily' || type === 'absent') {
    conditions.push('sa.attendance_date = ?');
    params.push(date);
    if (type === 'absent') {
      conditions.push("sa.status = 'Absent'");
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.query(
      `SELECT sa.attendance_date, st.student_id, st.full_name AS student_name, st.mobile,
              c.name AS course_name, b.name AS batch_name, s.period_number, sa.status, sa.remarks
       FROM student_attendance sa
       INNER JOIN attendance_sessions s ON s.id = sa.session_id
       INNER JOIN students st ON st.id = sa.student_id
       INNER JOIN batches b ON b.id = sa.batch_id
       INNER JOIN courses c ON c.id = b.course_id
       ${where}
       ORDER BY b.name ASC, st.full_name ASC`,
      params
    );
    return { type, rows: rows as Array<Record<string, unknown>> };
  }

  // Monthly / Student percentage aggregation
  conditions.push("DATE_FORMAT(sa.attendance_date, '%Y-%m') = ?");
  params.push(month);
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const [rows] = await pool.query(
    `SELECT st.student_id, st.full_name AS student_name, c.name AS course_name, b.name AS batch_name,
            COUNT(sa.id) AS total_sessions,
            SUM(CASE WHEN sa.status = 'Present' THEN 1 ELSE 0 END) AS present_count,
            SUM(CASE WHEN sa.status = 'Late' THEN 1 ELSE 0 END) AS late_count,
            SUM(CASE WHEN sa.status = 'Absent' THEN 1 ELSE 0 END) AS absent_count,
            SUM(CASE WHEN sa.status = 'Leave' THEN 1 ELSE 0 END) AS leave_count,
            ROUND(
              (SUM(CASE WHEN sa.status IN ('Present','Late') THEN 1 ELSE 0 END) * 100.0) /
              NULLIF(SUM(CASE WHEN sa.status != 'Holiday' THEN 1 ELSE 0 END), 0),
              1
            ) AS attendance_percentage
     FROM student_attendance sa
     INNER JOIN students st ON st.id = sa.student_id
     INNER JOIN batches b ON b.id = sa.batch_id
     INNER JOIN courses c ON c.id = b.course_id
     ${where}
     GROUP BY st.id, st.student_id, st.full_name, c.name, b.name
     ORDER BY attendance_percentage ASC, st.full_name ASC`,
    params
  );
  return { type, rows: rows as Array<Record<string, unknown>> };
}

imsAttendanceRouter.get(
  '/reports',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('attendance.view'),
  async (req, res, next) => {
    try {
      const result = await buildAttendanceReportRows(req);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

imsAttendanceRouter.get(
  '/export/excel',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('attendance.view'),
  async (req, res, next) => {
    try {
      const { type, rows } = await buildAttendanceReportRows(req);
      if (rows.length === 0) {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="tzp-attendance-${type}.csv"`);
        res.send('\uFEFFNo records found\n');
        return;
      }

      const headers = Object.keys(rows[0]);
      const escapeCsv = (val: unknown) => {
        const s = val === null || val === undefined ? '' : String(val);
        return `"${s.replace(/"/g, '""')}"`;
      };
      const lines = [
        headers.join(','),
        ...rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(',')),
      ];

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="tzp-attendance-${type}.csv"`);
      res.send('\uFEFF' + lines.join('\r\n'));
    } catch (err) {
      next(err);
    }
  }
);
