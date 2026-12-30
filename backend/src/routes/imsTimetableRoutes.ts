import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requirePermission, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  timetableCopySchema,
  timetableEntryCreateSchema,
  timetableEntryUpdateSchema,
  timetablePublishSchema,
  timetableSettingsUpdateSchema,
} from '../validators/imsPhase3bSchemas.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { logAudit } from '../services/auditService.js';

export const imsTimetableRouter = Router();

imsTimetableRouter.use(requireAuth);
imsTimetableRouter.use(requireCsrf);

function normalizeTime(t: string): string {
  return t.length === 5 ? `${t}:00` : t;
}

async function checkTimetableConflicts(params: {
  excludeEntryId?: number;
  batchId: number;
  teacherId: number | null;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  isBreak: boolean;
}): Promise<{ ok: true; courseId: number } | { ok: false; status: number; code: string; message: string }> {
  const start = normalizeTime(params.startTime);
  const end = normalizeTime(params.endTime);

  if (start >= end) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_TIME_RANGE',
      message: 'End time must be strictly after start time.',
    };
  }

  // Verify active batch
  const [batchRows] = await pool.query(
    `SELECT id, course_id, name, status FROM batches WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
    [params.batchId]
  );
  const batch = (
    batchRows as Array<{ id: number; course_id: number; name: string; status: string }>
  )[0];
  if (!batch || !['active', 'upcoming'].includes(batch.status)) {
    return {
      ok: false,
      status: 400,
      code: 'INACTIVE_BATCH',
      message: 'Selected batch is inactive, completed, or does not exist.',
    };
  }

  // Verify active teacher if provided and not a break
  if (!params.isBreak && params.teacherId) {
    const [teacherRows] = await pool.query(
      `SELECT id, full_name, is_active FROM teachers WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
      [params.teacherId]
    );
    const teacher = (
      teacherRows as Array<{ id: number; full_name: string; is_active: number }>
    )[0];
    if (!teacher || teacher.is_active !== 1) {
      return {
        ok: false,
        status: 400,
        code: 'INACTIVE_TEACHER',
        message: 'Selected teacher is inactive or does not exist.',
      };
    }
  }

  // Check batch overlap on same day
  const excludeClause = params.excludeEntryId ? 'AND id != ?' : '';
  const batchParams: unknown[] = [params.batchId, params.dayOfWeek, end, start];
  if (params.excludeEntryId) batchParams.push(params.excludeEntryId);

  const [batchConflicts] = await pool.query(
    `SELECT id, start_time, end_time, room_or_label
     FROM timetable_entries
     WHERE batch_id = ? AND day_of_week = ? AND start_time < ? AND end_time > ? ${excludeClause}
     LIMIT 1`,
    batchParams
  );
  if ((batchConflicts as Array<{ start_time: string; end_time: string }>).length > 0) {
    const c = (batchConflicts as Array<{ start_time: string; end_time: string }>)[0];
    return {
      ok: false,
      status: 409,
      code: 'BATCH_TIME_CONFLICT',
      message: `Batch "${batch.name}" already has a class scheduled on ${params.dayOfWeek} from ${c.start_time.slice(0, 5)} to ${c.end_time.slice(0, 5)}.`,
    };
  }

  // Check teacher overlap across all batches on same day
  if (!params.isBreak && params.teacherId) {
    const teacherParams: unknown[] = [params.teacherId, params.dayOfWeek, end, start];
    if (params.excludeEntryId) teacherParams.push(params.excludeEntryId);

    const [teacherConflicts] = await pool.query(
      `SELECT te.id, te.start_time, te.end_time, b.name AS batch_name
       FROM timetable_entries te
       INNER JOIN batches b ON b.id = te.batch_id
       WHERE te.teacher_id = ? AND te.is_break = 0 AND te.day_of_week = ?
         AND te.start_time < ? AND te.end_time > ? ${excludeClause.replace('id !=', 'te.id !=')}
       LIMIT 1`,
      teacherParams
    );
    if ((teacherConflicts as Array<{ start_time: string; end_time: string; batch_name: string }>).length > 0) {
      const c = (
        teacherConflicts as Array<{ start_time: string; end_time: string; batch_name: string }>
      )[0];
      return {
        ok: false,
        status: 409,
        code: 'TEACHER_TIME_CONFLICT',
        message: `Teacher is already assigned to "${c.batch_name}" on ${params.dayOfWeek} from ${c.start_time.slice(0, 5)} to ${c.end_time.slice(0, 5)}.`,
      };
    }
  }

  return { ok: true, courseId: batch.course_id };
}

// ==========================================
// SETTINGS
// ==========================================
imsTimetableRouter.get('/settings', requireRole('ADMIN', 'TEACHER'), async (_req, res, next) => {
  try {
    const [rows] = await pool.query(`SELECT * FROM timetable_settings WHERE id = 1 LIMIT 1`);
    sendSuccess(res, { settings: (rows as Array<unknown>)[0] ?? null });
  } catch (err) {
    next(err);
  }
});

imsTimetableRouter.put(
  '/settings',
  requireRole('ADMIN'),
  validateBody(timetableSettingsUpdateSchema),
  async (req, res, next) => {
    try {
      const { workingDays, defaultSlotMinutes, breakSlots } = req.body as {
        workingDays: string[];
        defaultSlotMinutes: number;
        breakSlots: Array<{ label: string; startTime: string; endTime: string }>;
      };
      await pool.query(
        `UPDATE timetable_settings
         SET working_days_json = ?, default_slot_minutes = ?, break_slots_json = ?, updated_by = ?
         WHERE id = 1`,
        [JSON.stringify(workingDays), defaultSlotMinutes, JSON.stringify(breakSlots), req.user!.id]
      );
      sendSuccess(res, { message: 'Timetable settings updated.' });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// LIST TIMETABLE ENTRIES
// ==========================================
imsTimetableRouter.get(
  '/',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('timetable.view'),
  async (req, res, next) => {
    try {
      const batchId = req.query.batchId ? Number(req.query.batchId) : null;
      const courseId = req.query.courseId ? Number(req.query.courseId) : null;
      const teacherId = req.query.teacherId ? Number(req.query.teacherId) : null;
      const subjectId = req.query.subjectId ? Number(req.query.subjectId) : null;
      const dayOfWeek = typeof req.query.dayOfWeek === 'string' ? req.query.dayOfWeek : '';

      const conditions = ['b.deleted_at IS NULL'];
      const params: unknown[] = [];

      if (req.user!.role === 'TEACHER') {
        conditions.push('te.is_published = 1');
        conditions.push('t.user_id = ?');
        params.push(req.user!.id);
      }
      if (batchId) {
        conditions.push('te.batch_id = ?');
        params.push(batchId);
      }
      if (courseId) {
        conditions.push('te.course_id = ?');
        params.push(courseId);
      }
      if (teacherId) {
        conditions.push('te.teacher_id = ?');
        params.push(teacherId);
      }
      if (subjectId) {
        conditions.push('te.subject_id = ?');
        params.push(subjectId);
      }
      if (['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].includes(dayOfWeek)) {
        conditions.push('te.day_of_week = ?');
        params.push(dayOfWeek);
      }

      const [rows] = await pool.query(
        `SELECT te.*, b.name AS batch_name, b.batch_code, c.name AS course_name,
                s.name AS subject_name, t.full_name AS teacher_name, t.teacher_code
         FROM timetable_entries te
         INNER JOIN batches b ON b.id = te.batch_id
         INNER JOIN courses c ON c.id = te.course_id
         LEFT JOIN subjects s ON s.id = te.subject_id
         LEFT JOIN teachers t ON t.id = te.teacher_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY FIELD(te.day_of_week, 'Mon','Tue','Wed','Thu','Fri','Sat','Sun'), te.start_time ASC`,
        params
      );

      sendSuccess(res, { entries: rows });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// CREATE / EDIT / DELETE / PUBLISH / COPY
// ==========================================
imsTimetableRouter.post(
  '/',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('timetable.manage'),
  validateBody(timetableEntryCreateSchema),
  async (req, res, next) => {
    try {
      const body = req.body as {
        batchId: number;
        subjectId?: number | null;
        teacherId?: number | null;
        dayOfWeek: string;
        startTime: string;
        endTime: string;
        isBreak: boolean;
        roomOrLabel?: string | null;
        effectiveFrom?: string | null;
        effectiveTo?: string | null;
        isPublished: boolean;
      };

      const conflict = await checkTimetableConflicts({
        batchId: body.batchId,
        teacherId: body.isBreak ? null : (body.teacherId ?? null),
        dayOfWeek: body.dayOfWeek,
        startTime: body.startTime,
        endTime: body.endTime,
        isBreak: body.isBreak,
      });

      if (!conflict.ok) {
        sendError(res, conflict.status, conflict.message, conflict.code);
        return;
      }

      const [result] = await pool.query(
        `INSERT INTO timetable_entries (
           batch_id, course_id, subject_id, teacher_id, day_of_week, start_time, end_time,
           is_break, room_or_label, effective_from, effective_to, is_published, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          body.batchId,
          conflict.courseId,
          body.isBreak ? null : (body.subjectId ?? null),
          body.isBreak ? null : (body.teacherId ?? null),
          body.dayOfWeek,
          normalizeTime(body.startTime),
          normalizeTime(body.endTime),
          body.isBreak ? 1 : 0,
          body.roomOrLabel ?? null,
          body.effectiveFrom ?? null,
          body.effectiveTo ?? null,
          body.isPublished ? 1 : 0,
          req.user!.id,
        ]
      );
      const entryId = (result as { insertId: number }).insertId;

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'create_timetable_entry',
        entityType: 'timetable_entry',
        entityId: entryId,
        newValues: body as unknown as Record<string, unknown>,
        ipAddress: req.ip,
      });

      sendSuccess(res, { id: entryId }, 201);
    } catch (err) {
      next(err);
    }
  }
);

imsTimetableRouter.patch(
  '/:id',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('timetable.manage'),
  validateBody(timetableEntryUpdateSchema),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const [rows] = await pool.query(`SELECT * FROM timetable_entries WHERE id = ? LIMIT 1`, [id]);
      const existing = (rows as Array<Record<string, unknown>>)[0];
      if (!existing) {
        sendError(res, 404, 'Timetable entry not found.', 'NOT_FOUND');
        return;
      }

      const body = req.body as Record<string, unknown>;
      const nextBatchId = (body.batchId as number) ?? Number(existing.batch_id);
      const nextIsBreak =
        body.isBreak !== undefined ? Boolean(body.isBreak) : Number(existing.is_break) === 1;
      const nextTeacherId = nextIsBreak
        ? null
        : body.teacherId !== undefined
          ? (body.teacherId as number | null)
          : (existing.teacher_id as number | null);
      const nextDay = (body.dayOfWeek as string) ?? String(existing.day_of_week);
      const nextStart = (body.startTime as string) ?? String(existing.start_time);
      const nextEnd = (body.endTime as string) ?? String(existing.end_time);

      const conflict = await checkTimetableConflicts({
        excludeEntryId: id,
        batchId: nextBatchId,
        teacherId: nextTeacherId,
        dayOfWeek: nextDay,
        startTime: nextStart,
        endTime: nextEnd,
        isBreak: nextIsBreak,
      });

      if (!conflict.ok) {
        sendError(res, conflict.status, conflict.message, conflict.code);
        return;
      }

      await pool.query(
        `UPDATE timetable_entries
         SET batch_id = ?, course_id = ?, subject_id = ?, teacher_id = ?, day_of_week = ?,
             start_time = ?, end_time = ?, is_break = ?, room_or_label = ?,
             effective_from = ?, effective_to = ?, is_published = ?
         WHERE id = ?`,
        [
          nextBatchId,
          conflict.courseId,
          nextIsBreak
            ? null
            : body.subjectId !== undefined
              ? body.subjectId
              : existing.subject_id,
          nextTeacherId,
          nextDay,
          normalizeTime(nextStart),
          normalizeTime(nextEnd),
          nextIsBreak ? 1 : 0,
          body.roomOrLabel !== undefined ? body.roomOrLabel : existing.room_or_label,
          body.effectiveFrom !== undefined ? body.effectiveFrom : existing.effective_from,
          body.effectiveTo !== undefined ? body.effectiveTo : existing.effective_to,
          body.isPublished !== undefined ? (body.isPublished ? 1 : 0) : existing.is_published,
          id,
        ]
      );

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'update_timetable_entry',
        entityType: 'timetable_entry',
        entityId: id,
        newValues: body,
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Timetable entry updated.' });
    } catch (err) {
      next(err);
    }
  }
);

imsTimetableRouter.delete(
  '/:id',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('timetable.manage'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const [result] = await pool.query(`DELETE FROM timetable_entries WHERE id = ?`, [id]);
      if ((result as { affectedRows: number }).affectedRows === 0) {
        sendError(res, 404, 'Timetable entry not found.', 'NOT_FOUND');
        return;
      }

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'delete_timetable_entry',
        entityType: 'timetable_entry',
        entityId: id,
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Timetable entry deleted.' });
    } catch (err) {
      next(err);
    }
  }
);

imsTimetableRouter.post(
  '/publish',
  requireRole('ADMIN'),
  validateBody(timetablePublishSchema),
  async (req, res, next) => {
    try {
      const { batchId, isPublished } = req.body as {
        batchId?: number | null;
        isPublished: boolean;
      };
      if (batchId) {
        await pool.query(`UPDATE timetable_entries SET is_published = ? WHERE batch_id = ?`, [
          isPublished ? 1 : 0,
          batchId,
        ]);
      } else {
        await pool.query(`UPDATE timetable_entries SET is_published = ?`, [isPublished ? 1 : 0]);
      }

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: isPublished ? 'publish_timetable' : 'unpublish_timetable',
        entityType: 'timetable',
        entityId: batchId ?? 'all',
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: isPublished ? 'Timetable published.' : 'Timetable unpublished.' });
    } catch (err) {
      next(err);
    }
  }
);

imsTimetableRouter.post(
  '/copy',
  requireRole('ADMIN'),
  validateBody(timetableCopySchema),
  async (req, res, next) => {
    try {
      const { sourceBatchId, targetBatchId, isPublished } = req.body as {
        sourceBatchId: number;
        targetBatchId: number;
        isPublished: boolean;
      };
      if (sourceBatchId === targetBatchId) {
        sendError(res, 400, 'Source and target batch must be different.', 'SAME_BATCH');
        return;
      }

      const [sourceRows] = await pool.query(
        `SELECT * FROM timetable_entries WHERE batch_id = ?`,
        [sourceBatchId]
      );
      const entries = sourceRows as Array<{
        subject_id: number | null;
        teacher_id: number | null;
        day_of_week: string;
        start_time: string;
        end_time: string;
        is_break: number;
        room_or_label: string | null;
        effective_from: string | null;
        effective_to: string | null;
      }>;

      let copied = 0;
      const skipped: string[] = [];

      for (const e of entries) {
        const conflict = await checkTimetableConflicts({
          batchId: targetBatchId,
          teacherId: e.is_break === 1 ? null : e.teacher_id,
          dayOfWeek: e.day_of_week,
          startTime: e.start_time,
          endTime: e.end_time,
          isBreak: e.is_break === 1,
        });

        if (!conflict.ok) {
          skipped.push(`${e.day_of_week} ${e.start_time.slice(0, 5)}: ${conflict.message}`);
          continue;
        }

        await pool.query(
          `INSERT INTO timetable_entries (
             batch_id, course_id, subject_id, teacher_id, day_of_week, start_time, end_time,
             is_break, room_or_label, effective_from, effective_to, is_published, created_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            targetBatchId,
            conflict.courseId,
            e.subject_id,
            e.teacher_id,
            e.day_of_week,
            e.start_time,
            e.end_time,
            e.is_break,
            e.room_or_label,
            e.effective_from,
            e.effective_to,
            isPublished ? 1 : 0,
            req.user!.id,
          ]
        );
        copied += 1;
      }

      sendSuccess(res, { copied, skipped });
    } catch (err) {
      next(err);
    }
  }
);
