import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { uploadImageMiddleware } from '../middleware/upload.js';
import { uploadBuffer } from '../services/storageService.js';
import {
  imsTeacherCreateSchema,
  imsTeacherUpdateSchema,
} from '../validators/imsPhase2Schemas.js';
import { imsResetPasswordSchema } from '../validators/imsSchemas.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { logAudit } from '../services/auditService.js';

export const imsTeachersRouter = Router();

imsTeachersRouter.use(requireAuth);
imsTeachersRouter.use(requireRole('ADMIN'));
imsTeachersRouter.use(requireCsrf);

// GET /api/v1/ims/teachers
imsTeachersRouter.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const conditions = ['t.deleted_at IS NULL'];
    const params: unknown[] = [];

    if (q) {
      conditions.push('(t.full_name LIKE ? OR t.teacher_code LIKE ? OR t.phone LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }

    const [rows] = await pool.query(
      `SELECT t.*, u.username, u.is_active AS user_active,
              (SELECT GROUP_CONCAT(c.name SEPARATOR ', ')
               FROM teacher_courses tc INNER JOIN courses c ON c.id = tc.course_id
               WHERE tc.teacher_id = t.id) AS assigned_courses,
              (SELECT GROUP_CONCAT(s.name SEPARATOR ', ')
               FROM teacher_subjects ts INNER JOIN subjects s ON s.id = ts.subject_id
               WHERE ts.teacher_id = t.id) AS assigned_subjects,
              (SELECT COUNT(DISTINCT bt.batch_id) FROM batch_teachers bt WHERE bt.teacher_id = t.id) AS assigned_batches_count
       FROM teachers t
       INNER JOIN users u ON u.id = t.user_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY t.created_at DESC`,
      params
    );

    sendSuccess(res, { teachers: rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/ims/teachers/:id
imsTeachersRouter.get('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT t.*, u.username, u.is_active AS user_active
       FROM teachers t INNER JOIN users u ON u.id = t.user_id
       WHERE t.id = ? AND t.deleted_at IS NULL LIMIT 1`,
      [id]
    );
    const teacher = (rows as Array<Record<string, unknown>>)[0];
    if (!teacher) {
      sendError(res, 404, 'Teacher not found.', 'NOT_FOUND');
      return;
    }

    const [courses] = await pool.query(
      `SELECT c.id, c.name FROM teacher_courses tc INNER JOIN courses c ON c.id = tc.course_id WHERE tc.teacher_id = ?`,
      [id]
    );
    const [subjects] = await pool.query(
      `SELECT s.id, s.name FROM teacher_subjects ts INNER JOIN subjects s ON s.id = ts.subject_id WHERE ts.teacher_id = ?`,
      [id]
    );
    const [batches] = await pool.query(
      `SELECT b.id, b.batch_code, b.name, b.timing_label, b.status, c.name AS course_name
       FROM batch_teachers bt
       INNER JOIN batches b ON b.id = bt.batch_id
       INNER JOIN courses c ON c.id = b.course_id
       WHERE bt.teacher_id = ? AND b.deleted_at IS NULL`,
      [id]
    );

    sendSuccess(res, { teacher, courses, subjects, batches });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/ims/teachers
imsTeachersRouter.post('/', validateBody(imsTeacherCreateSchema), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const body = req.body as {
      fullName: string;
      phone: string;
      email: string | null;
      username?: string;
      password: string;
      qualification?: string | null;
      specialization?: string | null;
      joiningDate?: string | null;
      address?: string | null;
      courseIds: number[];
      subjectIds: number[];
    };

    await conn.beginTransaction();

    // Prevent duplicate teacher accounts by phone/email
    const [dupTeacher] = await conn.query(
      `SELECT id FROM teachers WHERE deleted_at IS NULL AND (phone = ? OR (? IS NOT NULL AND LOWER(email) = LOWER(?))) LIMIT 1`,
      [body.phone, body.email, body.email]
    );
    if ((dupTeacher as Array<unknown>).length > 0) {
      await conn.rollback();
      sendError(res, 409, 'A teacher with this mobile number or email already exists.', 'DUPLICATE_TEACHER');
      return;
    }

    const slug = body.fullName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'teacher';
    const username = (body.username || `tch.${slug}.${Date.now().toString().slice(-4)}`).toLowerCase();
    const passwordHash = await bcrypt.hash(body.password, 12);

    const [userRes] = await conn.query(
      `INSERT INTO users (username, email, phone, password_hash, full_name, role, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, 'TEACHER', 1, ?)`,
      [username, body.email, body.phone, passwordHash, body.fullName, req.user!.id]
    );
    const userId = (userRes as { insertId: number }).insertId;

    const teacherCode = `TZP-TCH-${String(userId).padStart(4, '0')}`;
    const [tchRes] = await conn.query(
      `INSERT INTO teachers (
         user_id, teacher_code, full_name, phone, email, qualification, specialization,
         joining_date, address, is_active, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        userId,
        teacherCode,
        body.fullName,
        body.phone,
        body.email,
        body.qualification ?? null,
        body.specialization ?? null,
        body.joiningDate ?? null,
        body.address ?? null,
        req.user!.id,
      ]
    );
    const teacherId = (tchRes as { insertId: number }).insertId;

    for (const cid of body.courseIds) {
      await conn.query(`INSERT IGNORE INTO teacher_courses (teacher_id, course_id) VALUES (?, ?)`, [
        teacherId,
        cid,
      ]);
    }
    for (const sid of body.subjectIds) {
      await conn.query(`INSERT IGNORE INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)`, [
        teacherId,
        sid,
      ]);
    }

    await conn.commit();

    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'create_teacher',
      entityType: 'teacher',
      entityId: teacherId,
      newValues: { teacherCode, username, fullName: body.fullName },
      ipAddress: req.ip,
    });

    sendSuccess(res, { id: teacherId, userId, teacherCode, username }, 201);
  } catch (err) {
    await conn.rollback().catch(() => {});
    next(err);
  } finally {
    conn.release();
  }
});

// PATCH /api/v1/ims/teachers/:id
imsTeachersRouter.patch('/:id', validateBody(imsTeacherUpdateSchema), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const [rows] = await conn.query(
      `SELECT * FROM teachers WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
      [id]
    );
    const existing = (rows as Array<Record<string, unknown> & { user_id: number }>)[0];
    if (!existing) {
      sendError(res, 404, 'Teacher not found.', 'NOT_FOUND');
      return;
    }

    const body = req.body as {
      fullName?: string;
      phone?: string;
      email?: string | null;
      qualification?: string | null;
      specialization?: string | null;
      joiningDate?: string | null;
      address?: string | null;
      isActive?: boolean;
      courseIds?: number[];
      subjectIds?: number[];
    };

    await conn.beginTransaction();

    await conn.query(
      `UPDATE teachers
       SET full_name = ?, phone = ?, email = ?, qualification = ?, specialization = ?,
           joining_date = ?, address = ?, is_active = ?
       WHERE id = ?`,
      [
        body.fullName ?? existing.full_name,
        body.phone ?? existing.phone,
        body.email !== undefined ? body.email : existing.email,
        body.qualification !== undefined ? body.qualification : existing.qualification,
        body.specialization !== undefined ? body.specialization : existing.specialization,
        body.joiningDate !== undefined ? body.joiningDate : existing.joining_date,
        body.address !== undefined ? body.address : existing.address,
        body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
        id,
      ]
    );

    if (body.fullName || body.email !== undefined || body.phone || body.isActive !== undefined) {
      const bump = body.isActive === false ? 1 : 0;
      await conn.query(
        `UPDATE users
         SET full_name = ?, email = ?, phone = ?, is_active = ?, token_version = token_version + ?
         WHERE id = ?`,
        [
          body.fullName ?? existing.full_name,
          body.email !== undefined ? body.email : existing.email,
          body.phone ?? existing.phone,
          body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
          bump,
          existing.user_id,
        ]
      );
    }

    if (body.courseIds !== undefined) {
      await conn.query(`DELETE FROM teacher_courses WHERE teacher_id = ?`, [id]);
      for (const cid of body.courseIds) {
        await conn.query(`INSERT IGNORE INTO teacher_courses (teacher_id, course_id) VALUES (?, ?)`, [
          id,
          cid,
        ]);
      }
    }

    if (body.subjectIds !== undefined) {
      await conn.query(`DELETE FROM teacher_subjects WHERE teacher_id = ?`, [id]);
      for (const sid of body.subjectIds) {
        await conn.query(`INSERT IGNORE INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)`, [
          id,
          sid,
        ]);
      }
    }

    await conn.commit();

    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'update_teacher',
      entityType: 'teacher',
      entityId: id,
      newValues: body as Record<string, unknown>,
      ipAddress: req.ip,
    });

    sendSuccess(res, { message: 'Teacher updated successfully.' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    next(err);
  } finally {
    conn.release();
  }
});

// POST /api/v1/ims/teachers/:id/photo
imsTeachersRouter.post(
  '/:id/photo',
  uploadImageMiddleware.single('photo'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!req.file) {
        sendError(res, 400, 'Photo file is required.', 'FILE_REQUIRED');
        return;
      }

      const stored = await uploadBuffer({
        buffer: req.file.buffer,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        prefix: 'teachers/photos',
        visibility: 'public',
      });

      await pool.query(`UPDATE teachers SET photo_url = ? WHERE id = ?`, [stored.publicUrl, id]);
      sendSuccess(res, { photoUrl: stored.publicUrl });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/ims/teachers/:id/reset-password
imsTeachersRouter.post(
  '/:id/reset-password',
  validateBody(imsResetPasswordSchema),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const { newPassword, mustChangePassword } = req.body as {
        newPassword: string;
        mustChangePassword: boolean;
      };
      const [rows] = await pool.query(`SELECT user_id FROM teachers WHERE id = ? LIMIT 1`, [id]);
      const teacher = (rows as Array<{ user_id: number }>)[0];
      if (!teacher) {
        sendError(res, 404, 'Teacher not found.', 'NOT_FOUND');
        return;
      }

      const hash = await bcrypt.hash(newPassword, 12);
      await pool.query(
        `UPDATE users SET password_hash = ?, must_change_password = ?, token_version = token_version + 1 WHERE id = ?`,
        [hash, mustChangePassword ? 1 : 0, teacher.user_id]
      );

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'reset_teacher_password',
        entityType: 'teacher',
        entityId: id,
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Teacher password reset successfully.' });
    } catch (err) {
      next(err);
    }
  }
);
