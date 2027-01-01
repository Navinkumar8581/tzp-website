import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { uploadDocumentMiddleware, uploadImageMiddleware } from '../middleware/upload.js';
import { uploadBuffer } from '../services/storageService.js';
import {
  imsStudentCreateSchema,
  imsStudentUpdateSchema,
} from '../validators/imsPhase2Schemas.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { logAudit } from '../services/auditService.js';

export const imsStudentsRouter = Router();

imsStudentsRouter.use(requireAuth);
imsStudentsRouter.use(requireCsrf);

// GET /api/v1/ims/students (Admin: full list; Teacher: students in assigned batches only)
imsStudentsRouter.get('/', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const isTeacher = req.user!.role === 'TEACHER';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const courseId = req.query.courseId ? Number(req.query.courseId) : null;
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;

    const conditions = ['s.deleted_at IS NULL'];
    const params: unknown[] = [];

    if (isTeacher) {
      conditions.push(
        `EXISTS (
           SELECT 1
           FROM enrolments e_t
           INNER JOIN batch_teachers bt ON bt.batch_id = e_t.batch_id
           INNER JOIN teachers t ON t.id = bt.teacher_id
           WHERE e_t.student_id = s.id AND e_t.status = 'active' AND t.user_id = ?
         )`
      );
      params.push(req.user!.id);
    }

    if (q) {
      conditions.push('(s.full_name LIKE ? OR s.student_id LIKE ? OR s.mobile LIKE ? OR s.guardian_mobile LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    if (status === 'active' || status === 'inactive') {
      conditions.push('s.status = ?');
      params.push(status);
    }
    if (courseId) {
      conditions.push(
        `EXISTS (SELECT 1 FROM enrolments e WHERE e.student_id = s.id AND e.course_id = ? AND e.status = 'active')`
      );
      params.push(courseId);
    }
    if (batchId) {
      conditions.push(
        `EXISTS (SELECT 1 FROM enrolments e WHERE e.student_id = s.id AND e.batch_id = ? AND e.status = 'active')`
      );
      params.push(batchId);
    }

    const selectCols = isTeacher
      ? `s.id, s.student_id, s.full_name, s.status`
      : `s.*`;

    const [rows] = await pool.query(
      `SELECT ${selectCols},
              (SELECT GROUP_CONCAT(DISTINCT c.name SEPARATOR ', ')
               FROM enrolments e INNER JOIN courses c ON c.id = e.course_id
               WHERE e.student_id = s.id AND e.status = 'active') AS active_courses,
              (SELECT GROUP_CONCAT(DISTINCT b.name SEPARATOR ', ')
               FROM enrolments e INNER JOIN batches b ON b.id = e.batch_id
               WHERE e.student_id = s.id AND e.status = 'active') AS active_batches
       FROM students s
       WHERE ${conditions.join(' AND ')}
       ORDER BY s.created_at DESC
       LIMIT 250`,
      params
    );

    sendSuccess(res, { students: rows });
  } catch (err) {
    next(err);
  }
});

// All remaining student management routes remain strictly ADMIN-only
imsStudentsRouter.use(requireRole('ADMIN'));

// GET /api/v1/ims/students/:id
imsStudentsRouter.get('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT s.*, u.username AS portal_username, u.is_active AS portal_active
       FROM students s
       LEFT JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.deleted_at IS NULL LIMIT 1`,
      [id]
    );
    const student = (rows as Array<Record<string, unknown>>)[0];
    if (!student) {
      sendError(res, 404, 'Student not found.', 'NOT_FOUND');
      return;
    }

    const [enrolments] = await pool.query(
      `SELECT e.*, c.name AS course_name, c.code AS course_code,
              b.name AS batch_name, b.batch_code, b.timing_label
       FROM enrolments e
       INNER JOIN courses c ON c.id = e.course_id
       INNER JOIN batches b ON b.id = e.batch_id
       WHERE e.student_id = ?
       ORDER BY e.created_at DESC`,
      [id]
    );

    const [parents] = await pool.query(
      `SELECT ps.id AS link_id, ps.relationship, ps.is_primary_guardian, ps.linked_at,
              p.id AS parent_id, p.parent_code, p.full_name, p.mobile, p.email, p.is_active
       FROM parent_students ps
       INNER JOIN parents p ON p.id = ps.parent_id
       WHERE ps.student_id = ? AND ps.is_active = 1 AND p.deleted_at IS NULL`,
      [id]
    );

    const [documents] = await pool.query(
      `SELECT * FROM student_documents WHERE student_id = ? ORDER BY created_at DESC`,
      [id]
    );

    const [history] = await pool.query(
      `SELECT h.*, u.full_name AS performed_by_name
       FROM student_profile_history h
       LEFT JOIN users u ON u.id = h.performed_by
       WHERE h.student_id = ?
       ORDER BY h.created_at DESC
       LIMIT 50`,
      [id]
    );

    sendSuccess(res, { student, enrolments, parents, documents, history });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/ims/students
imsStudentsRouter.post('/', validateBody(imsStudentCreateSchema), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const body = req.body as {
      fullName: string;
      dateOfBirth?: string | null;
      gender?: string | null;
      mobile?: string | null;
      whatsappNumber?: string | null;
      email?: string | null;
      address: string;
      fatherGuardianName: string;
      motherName?: string | null;
      guardianMobile: string;
      previousQualification?: string | null;
      schoolOrBoard?: string | null;
      admissionDate: string;
      status: 'active' | 'inactive';
      courseId?: number | null;
      batchId?: number | null;
      agreedFee?: number;
      discountAmount: number;
      createPortalAccount: boolean;
      portalPassword?: string;
    };

    await conn.beginTransaction();

    // Duplicate student prevention: same name + same mobile (if provided) or guardian mobile
    const hasMobile = Boolean(body.mobile && body.mobile.trim().length > 0);
    const [dup] = await conn.query(
      `SELECT id, student_id FROM students
       WHERE deleted_at IS NULL AND LOWER(full_name) = LOWER(?)
         AND ((? = 1 AND mobile = ?) OR guardian_mobile = ?)
       LIMIT 1`,
      [body.fullName, hasMobile ? 1 : 0, body.mobile ?? '', body.guardianMobile]
    );
    if ((dup as Array<{ student_id: string }>).length > 0) {
      await conn.rollback();
      sendError(
        res,
        409,
        `Duplicate student detected (existing ID: ${(dup as Array<{ student_id: string }>)[0].student_id}).`,
        'DUPLICATE_STUDENT'
      );
      return;
    }

    let portalUserId: number | null = null;
    let portalUsername: string | null = null;
    let generatedTempPassword: string | null = null;

    if (body.createPortalAccount) {
      const slug = body.fullName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'stu';
      portalUsername = `stu.${slug}.${crypto.randomBytes(2).toString('hex')}`;
      const rawPassword = body.portalPassword || `Tzp@${crypto.randomBytes(4).toString('hex')}`;
      generatedTempPassword = body.portalPassword ? null : rawPassword;
      const hash = await bcrypt.hash(rawPassword, 12);

      const [uRes] = await conn.query(
        `INSERT INTO users (username, email, phone, password_hash, full_name, role, is_active, must_change_password, created_by)
         VALUES (?, ?, ?, ?, ?, 'STUDENT', ?, ?, ?)`,
        [
          portalUsername,
          body.email ?? null,
          body.mobile ?? null,
          hash,
          body.fullName,
          body.status === 'active' ? 1 : 0,
          body.portalPassword ? 0 : 1,
          req.user!.id,
        ]
      );
      portalUserId = (uRes as { insertId: number }).insertId;
    }

    const year = new Date().getFullYear();
    const [[maxRow]] = (await conn.query(
      `SELECT COALESCE(MAX(id), 0) + 1 AS next_seq FROM students`
    )) as [Array<{ next_seq: number }>, unknown];
    const studentCode = `TZP-STU-${year}-${String(maxRow.next_seq).padStart(4, '0')}`;

    const [stRes] = await conn.query(
      `INSERT INTO students (
         user_id, student_id, full_name, date_of_birth, gender, mobile, whatsapp_number,
         email, address, father_guardian_name, mother_name, guardian_mobile,
         previous_qualification, school_or_board, admission_date, status, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        portalUserId,
        studentCode,
        body.fullName,
        body.dateOfBirth ?? null,
        body.gender ?? null,
        body.mobile ?? '',
        body.whatsappNumber ?? null,
        body.email ?? null,
        body.address,
        body.fatherGuardianName,
        body.motherName ?? null,
        body.guardianMobile,
        body.previousQualification ?? null,
        body.schoolOrBoard ?? null,
        body.admissionDate,
        body.status,
        req.user!.id,
      ]
    );
    const studentDbId = (stRes as { insertId: number }).insertId;

    if (body.courseId && body.batchId) {
      const [[course]] = (await conn.query(
        `SELECT default_fee_amount FROM courses WHERE id = ? LIMIT 1`,
        [body.courseId]
      )) as [Array<{ default_fee_amount: string }>, unknown];

      const fee = body.agreedFee !== undefined ? body.agreedFee : Number(course?.default_fee_amount ?? 0);
      await conn.query(
        `INSERT INTO enrolments (student_id, course_id, batch_id, enrolment_date, agreed_fee, discount_amount, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
        [
          studentDbId,
          body.courseId,
          body.batchId,
          body.admissionDate,
          fee,
          body.discountAmount,
          req.user!.id,
        ]
      );
    }

    await conn.query(
      `INSERT INTO student_profile_history (student_id, action, summary, changes_json, performed_by)
       VALUES (?, 'created', ?, ?, ?)`,
      [
        studentDbId,
        `Student profile created with ID ${studentCode}`,
        JSON.stringify({ studentCode, fullName: body.fullName, admissionDate: body.admissionDate }),
        req.user!.id,
      ]
    );

    await conn.commit();

    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'create_student',
      entityType: 'student',
      entityId: studentDbId,
      newValues: { studentCode, fullName: body.fullName },
      ipAddress: req.ip,
    });

    sendSuccess(
      res,
      {
        id: studentDbId,
        studentId: studentCode,
        portalUsername,
        generatedTempPassword,
      },
      201
    );
  } catch (err) {
    await conn.rollback().catch(() => {});
    next(err);
  } finally {
    conn.release();
  }
});

// PATCH /api/v1/ims/students/:id
imsStudentsRouter.patch('/:id', validateBody(imsStudentUpdateSchema), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const [rows] = await conn.query(
      `SELECT * FROM students WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
      [id]
    );
    const existing = (rows as Array<Record<string, unknown> & { user_id: number | null }>)[0];
    if (!existing) {
      sendError(res, 404, 'Student not found.', 'NOT_FOUND');
      return;
    }

    const body = req.body as Record<string, unknown>;
    await conn.beginTransaction();

    await conn.query(
      `UPDATE students
       SET full_name = ?, date_of_birth = ?, gender = ?, mobile = ?, whatsapp_number = ?,
           email = ?, address = ?, father_guardian_name = ?, mother_name = ?, guardian_mobile = ?,
           previous_qualification = ?, school_or_board = ?, admission_date = ?, status = ?
       WHERE id = ?`,
      [
        body.fullName ?? existing.full_name,
        body.dateOfBirth !== undefined ? body.dateOfBirth : existing.date_of_birth,
        body.gender !== undefined ? body.gender : existing.gender,
        body.mobile ?? existing.mobile,
        body.whatsappNumber !== undefined ? body.whatsappNumber : existing.whatsapp_number,
        body.email !== undefined ? body.email : existing.email,
        body.address ?? existing.address,
        body.fatherGuardianName ?? existing.father_guardian_name,
        body.motherName !== undefined ? body.motherName : existing.mother_name,
        body.guardianMobile ?? existing.guardian_mobile,
        body.previousQualification !== undefined
          ? body.previousQualification
          : existing.previous_qualification,
        body.schoolOrBoard !== undefined ? body.schoolOrBoard : existing.school_or_board,
        body.admissionDate ?? existing.admission_date,
        body.status ?? existing.status,
        id,
      ]
    );

    if (existing.user_id && body.status !== undefined) {
      await conn.query(`UPDATE users SET is_active = ? WHERE id = ?`, [
        body.status === 'active' ? 1 : 0,
        existing.user_id,
      ]);
    }

    await conn.query(
      `INSERT INTO student_profile_history (student_id, action, summary, changes_json, performed_by)
       VALUES (?, 'updated', 'Student profile updated', ?, ?)`,
      [id, JSON.stringify(body), req.user!.id]
    );

    await conn.commit();

    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'update_student',
      entityType: 'student',
      entityId: id,
      newValues: body,
      ipAddress: req.ip,
    });

    sendSuccess(res, { message: 'Student updated successfully.' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    next(err);
  } finally {
    conn.release();
  }
});

// POST /api/v1/ims/students/:id/photo
imsStudentsRouter.post(
  '/:id/photo',
  uploadImageMiddleware.single('photo'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!req.file) {
        sendError(res, 400, 'Photograph file is required.', 'FILE_REQUIRED');
        return;
      }

      const stored = await uploadBuffer({
        buffer: req.file.buffer,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        prefix: 'students/photos',
        visibility: 'public',
      });

      await pool.query(`UPDATE students SET photo_url = ? WHERE id = ?`, [stored.publicUrl, id]);
      await pool.query(
        `INSERT INTO student_profile_history (student_id, action, summary, performed_by)
         VALUES (?, 'photo_updated', 'Student photograph uploaded', ?)`,
        [id, req.user!.id]
      );

      sendSuccess(res, { photoUrl: stored.publicUrl });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/ims/students/:id/documents
imsStudentsRouter.post(
  '/:id/documents',
  uploadDocumentMiddleware.single('document'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!req.file) {
        sendError(res, 400, 'Document file is required.', 'FILE_REQUIRED');
        return;
      }
      const docType = typeof req.body.docType === 'string' && req.body.docType.trim() ? req.body.docType.trim() : 'Document';
      const title = typeof req.body.title === 'string' && req.body.title.trim() ? req.body.title.trim() : req.file.originalname;

      const stored = await uploadBuffer({
        buffer: req.file.buffer,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        prefix: 'students/docs',
        visibility: 'public',
      });

      await pool.query(
        `INSERT INTO student_documents (student_id, doc_type, title, file_url, object_key, mime_type, file_size_bytes, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          docType,
          title,
          stored.publicUrl ?? stored.objectKey,
          stored.objectKey,
          stored.mimeType,
          stored.fileSizeBytes,
          req.user!.id,
        ]
      );

      sendSuccess(res, { fileUrl: stored.publicUrl ?? stored.objectKey }, 201);
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/ims/students/bulk-import (Bulk add students from CSV/Excel rows)
imsStudentsRouter.post('/bulk-import', requireRole('ADMIN'), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const defaultCourseId = req.body?.courseId ? Number(req.body.courseId) : null;
    const defaultBatchId = req.body?.batchId ? Number(req.body.batchId) : null;
    if (rows.length === 0 || rows.length > 500) {
      sendError(res, 400, 'Provide between 1 and 500 student rows.', 'INVALID_BULK_ROWS');
      return;
    }

    let importedCount = 0;
    const errors: Array<{ row: number; message: string }> = [];
    const year = new Date().getFullYear();

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i] as Record<string, unknown>;
      const fullName = String(r.fullName || r.full_name || '').trim();
      const fatherGuardianName = String(r.fatherGuardianName || r.father_guardian_name || '').trim();
      const guardianMobile = String(r.guardianMobile || r.guardian_mobile || '').replace(/\D/g, '');
      const mobileRaw = String(r.mobile || '').replace(/\D/g, '');
      const mobile = mobileRaw.length >= 7 ? mobileRaw : guardianMobile;
      const address = String(r.address || 'Muzaffarpur, Bihar').trim();
      const admissionDate = /^\d{4}-\d{2}-\d{2}$/.test(String(r.admissionDate || r.admission_date || ''))
        ? String(r.admissionDate || r.admission_date)
        : new Date().toISOString().slice(0, 10);

      if (fullName.length < 2 || fatherGuardianName.length < 2 || guardianMobile.length < 7) {
        errors.push({ row: i + 1, message: 'Full Name, Guardian Name, and 7+ digit Guardian Mobile are required.' });
        continue;
      }

      try {
        await conn.beginTransaction();
        const suffix = crypto.randomInt(100000, 999999);
        const studentCode = `TZP-STU-${year}-${suffix}`;
        const username = `stu.${fullName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'tzp'}.${suffix}`;
        const tempPass = `Tzp@${suffix}`;
        const hash = await bcrypt.hash(tempPass, 10);

        const [uRes] = await conn.query(
          `INSERT INTO users (username, full_name, phone, role, password_hash, must_change_password, is_active, created_by)
           VALUES (?, ?, ?, 'STUDENT', ?, 1, 1, ?)`,
          [username, fullName, mobile, hash, req.user!.id]
        );
        const userId = (uRes as { insertId: number }).insertId;

        const [sRes] = await conn.query(
          `INSERT INTO students (
             student_id, user_id, full_name, mobile, address,
             father_guardian_name, guardian_mobile, admission_date, status, created_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
          [studentCode, userId, fullName, mobile, address, fatherGuardianName, guardianMobile, admissionDate, req.user!.id]
        );
        const studentDbId = (sRes as { insertId: number }).insertId;

        if (defaultCourseId && defaultBatchId) {
          await conn.query(
            `INSERT INTO enrolments (student_id, course_id, batch_id, enrolment_date, status, created_by)
             VALUES (?, ?, ?, ?, 'active', ?)`,
            [studentDbId, defaultCourseId, defaultBatchId, admissionDate, req.user!.id]
          );
        }

        await conn.commit();
        importedCount += 1;
      } catch (rowErr) {
        await conn.rollback().catch(() => {});
        errors.push({ row: i + 1, message: rowErr instanceof Error ? rowErr.message : 'Insert failed' });
      }
    }

    sendSuccess(res, { importedCount, errorCount: errors.length, errors }, 201);
  } catch (err) {
    next(err);
  } finally {
    conn.release();
  }
});

// PATCH /api/v1/ims/students/bulk-update (Bulk status change)
imsStudentsRouter.patch('/bulk-update', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const studentIds = Array.isArray(req.body?.studentIds)
      ? req.body.studentIds.map((id: unknown) => Number(id)).filter((id: number) => Number.isInteger(id) && id > 0)
      : [];
    const status = req.body?.status === 'active' || req.body?.status === 'inactive' ? req.body.status : null;

    if (studentIds.length === 0 || !status) {
      sendError(res, 400, 'Select at least one student and a valid status.', 'INVALID_BULK_UPDATE');
      return;
    }

    await pool.query(
      `UPDATE students SET status = ? WHERE id IN (?) AND deleted_at IS NULL`,
      [status, studentIds]
    );

    sendSuccess(res, { updatedCount: studentIds.length });
  } catch (err) {
    next(err);
  }
});
