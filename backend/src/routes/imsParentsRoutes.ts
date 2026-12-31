import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  imsLinkStudentSchema,
  imsParentCreateSchema,
  imsParentUpdateSchema,
} from '../validators/imsPhase2Schemas.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { logAudit } from '../services/auditService.js';

export const imsParentsRouter = Router();

imsParentsRouter.use(requireAuth);
imsParentsRouter.use(requireRole('ADMIN'));
imsParentsRouter.use(requireCsrf);

function generateSecureTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = 'Tzp!';
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < bytes.length; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

// GET /api/v1/ims/parents
imsParentsRouter.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const conditions = ['p.deleted_at IS NULL'];
    const params: unknown[] = [];

    if (q) {
      conditions.push('(p.full_name LIKE ? OR p.parent_code LIKE ? OR p.mobile LIKE ? OR u.username LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }

    const [rows] = await pool.query(
      `SELECT p.*, u.username, u.is_active AS user_active,
              (SELECT COUNT(*) FROM parent_students ps WHERE ps.parent_id = p.id AND ps.is_active = 1) AS linked_children_count,
              (SELECT GROUP_CONCAT(CONCAT(s.full_name, ' (', s.student_id, ')') SEPARATOR ', ')
               FROM parent_students ps INNER JOIN students s ON s.id = ps.student_id
               WHERE ps.parent_id = p.id AND ps.is_active = 1 AND s.deleted_at IS NULL) AS linked_children_summary
       FROM parents p
       INNER JOIN users u ON u.id = p.user_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.created_at DESC`,
      params
    );

    sendSuccess(res, { parents: rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/ims/parents/:id
imsParentsRouter.get('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT p.*, u.username, u.is_active AS user_active
       FROM parents p INNER JOIN users u ON u.id = p.user_id
       WHERE p.id = ? AND p.deleted_at IS NULL LIMIT 1`,
      [id]
    );
    const parent = (rows as Array<Record<string, unknown>>)[0];
    if (!parent) {
      sendError(res, 404, 'Parent account not found.', 'NOT_FOUND');
      return;
    }

    const [children] = await pool.query(
      `SELECT ps.id AS link_id, ps.relationship, ps.is_primary_guardian, ps.linked_at,
              s.id AS student_db_id, s.student_id, s.full_name, s.mobile, s.status
       FROM parent_students ps
       INNER JOIN students s ON s.id = ps.student_id
       WHERE ps.parent_id = ? AND ps.is_active = 1 AND s.deleted_at IS NULL
       ORDER BY s.full_name ASC`,
      [id]
    );

    const [history] = await pool.query(
      `SELECT h.*, s.full_name AS student_name, s.student_id AS student_code,
              u.full_name AS performed_by_name
       FROM parent_student_history h
       INNER JOIN students s ON s.id = h.student_id
       LEFT JOIN users u ON u.id = h.performed_by
       WHERE h.parent_id = ?
       ORDER BY h.created_at DESC
       LIMIT 50`,
      [id]
    );

    sendSuccess(res, { parent, children, history });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/ims/parents — Auto-generates unique username & secure temporary password
imsParentsRouter.post('/', validateBody(imsParentCreateSchema), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const body = req.body as {
      fullName: string;
      relationType: 'Father' | 'Mother' | 'Guardian';
      mobile: string;
      email: string | null;
      occupation?: string | null;
      address?: string | null;
      password?: string;
      studentIds: number[];
    };

    await conn.beginTransaction();

    const [dup] = await conn.query(
      `SELECT id, parent_code FROM parents WHERE deleted_at IS NULL AND mobile = ? AND LOWER(full_name) = LOWER(?) LIMIT 1`,
      [body.mobile, body.fullName]
    );
    if ((dup as Array<{ parent_code: string }>).length > 0) {
      await conn.rollback();
      sendError(
        res,
        409,
        `Parent already exists (${(dup as Array<{ parent_code: string }>)[0].parent_code}).`,
        'DUPLICATE_PARENT'
      );
      return;
    }

    const slug = body.fullName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'parent';
    const username = `par.${slug}.${crypto.randomBytes(2).toString('hex')}`;
    const hasCustomPassword = Boolean(body.password && body.password.length >= 8);
    const temporaryPassword = hasCustomPassword ? body.password! : generateSecureTempPassword();
    const passwordHash = await bcrypt.hash(temporaryPassword, 12);

    const [userRes] = await conn.query(
      `INSERT INTO users (username, email, phone, password_hash, full_name, role, is_active, must_change_password, created_by)
       VALUES (?, ?, ?, ?, ?, 'PARENT', 1, ?, ?)`,
      [username, body.email, body.mobile, passwordHash, body.fullName, hasCustomPassword ? 0 : 1, req.user!.id]
    );
    const userId = (userRes as { insertId: number }).insertId;

    const parentCode = `TZP-PAR-${String(userId).padStart(4, '0')}`;
    const [parRes] = await conn.query(
      `INSERT INTO parents (
         user_id, parent_code, full_name, relation_type, mobile, email, occupation, address, is_active, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        userId,
        parentCode,
        body.fullName,
        body.relationType,
        body.mobile,
        body.email,
        body.occupation ?? null,
        body.address ?? null,
        req.user!.id,
      ]
    );
    const parentId = (parRes as { insertId: number }).insertId;

    for (const sid of Array.from(new Set(body.studentIds))) {
      await conn.query(
        `INSERT INTO parent_students (parent_id, student_id, relationship, is_primary_guardian, is_active, linked_by)
         VALUES (?, ?, ?, 1, 1, ?)`,
        [parentId, sid, body.relationType, req.user!.id]
      );
      await conn.query(
        `INSERT INTO parent_student_history (parent_id, student_id, action, relationship, performed_by, notes)
         VALUES (?, ?, 'linked', ?, ?, 'Linked during parent account creation')`,
        [parentId, sid, body.relationType, req.user!.id]
      );
    }

    await conn.commit();

    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'create_parent',
      entityType: 'parent',
      entityId: parentId,
      newValues: { parentCode, username, fullName: body.fullName, linkedCount: body.studentIds.length },
      ipAddress: req.ip,
    });

    sendSuccess(
      res,
      {
        id: parentId,
        userId,
        parentCode,
        username,
        temporaryPassword,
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

// PATCH /api/v1/ims/parents/:id
imsParentsRouter.patch('/:id', validateBody(imsParentUpdateSchema), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const [rows] = await conn.query(
      `SELECT * FROM parents WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
      [id]
    );
    const existing = (rows as Array<Record<string, unknown> & { user_id: number }>)[0];
    if (!existing) {
      sendError(res, 404, 'Parent not found.', 'NOT_FOUND');
      return;
    }

    const body = req.body as {
      fullName?: string;
      relationType?: 'Father' | 'Mother' | 'Guardian';
      mobile?: string;
      email?: string | null;
      occupation?: string | null;
      address?: string | null;
      isActive?: boolean;
    };

    await conn.beginTransaction();

    await conn.query(
      `UPDATE parents
       SET full_name = ?, relation_type = ?, mobile = ?, email = ?, occupation = ?, address = ?, is_active = ?
       WHERE id = ?`,
      [
        body.fullName ?? existing.full_name,
        body.relationType ?? existing.relation_type,
        body.mobile ?? existing.mobile,
        body.email !== undefined ? body.email : existing.email,
        body.occupation !== undefined ? body.occupation : existing.occupation,
        body.address !== undefined ? body.address : existing.address,
        body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
        id,
      ]
    );

    const bump = body.isActive === false ? 1 : 0;
    await conn.query(
      `UPDATE users
       SET full_name = ?, email = ?, phone = ?, is_active = ?, token_version = token_version + ?
       WHERE id = ?`,
      [
        body.fullName ?? existing.full_name,
        body.email !== undefined ? body.email : existing.email,
        body.mobile ?? existing.mobile,
        body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
        bump,
        existing.user_id,
      ]
    );

    await conn.commit();

    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'update_parent',
      entityType: 'parent',
      entityId: id,
      newValues: body as Record<string, unknown>,
      ipAddress: req.ip,
    });

    sendSuccess(res, { message: 'Parent updated successfully.' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    next(err);
  } finally {
    conn.release();
  }
});

// POST /api/v1/ims/parents/:id/reset-password
imsParentsRouter.post('/:id/reset-password', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(`SELECT user_id FROM parents WHERE id = ? AND deleted_at IS NULL LIMIT 1`, [
      id,
    ]);
    const parent = (rows as Array<{ user_id: number }>)[0];
    if (!parent) {
      sendError(res, 404, 'Parent not found.', 'NOT_FOUND');
      return;
    }

    const temporaryPassword = generateSecureTempPassword();
    const hash = await bcrypt.hash(temporaryPassword, 12);

    await pool.query(
      `UPDATE users SET password_hash = ?, must_change_password = 1, token_version = token_version + 1 WHERE id = ?`,
      [hash, parent.user_id]
    );

    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'reset_parent_password',
      entityType: 'parent',
      entityId: id,
      ipAddress: req.ip,
    });

    sendSuccess(res, { temporaryPassword });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/ims/parents/:id/link-student
imsParentsRouter.post(
  '/:id/link-student',
  validateBody(imsLinkStudentSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const parentId = Number(req.params.id);
      const { studentId, relationship, isPrimaryGuardian, notes } = req.body as {
        studentId: number;
        relationship: 'Father' | 'Mother' | 'Guardian';
        isPrimaryGuardian: boolean;
        notes?: string | null;
      };

      await conn.beginTransaction();

      const [existing] = await conn.query(
        `SELECT id, is_active FROM parent_students WHERE parent_id = ? AND student_id = ? LIMIT 1`,
        [parentId, studentId]
      );
      const linkRow = (existing as Array<{ id: number; is_active: number }>)[0];

      if (linkRow && linkRow.is_active === 1) {
        await conn.rollback();
        sendError(
          res,
          409,
          'This student is already linked to this parent account.',
          'DUPLICATE_RELATIONSHIP'
        );
        return;
      }

      if (linkRow) {
        await conn.query(
          `UPDATE parent_students
           SET is_active = 1, relationship = ?, is_primary_guardian = ?, linked_by = ?, linked_at = NOW(), unlinked_by = NULL, unlinked_at = NULL
           WHERE id = ?`,
          [relationship, isPrimaryGuardian ? 1 : 0, req.user!.id, linkRow.id]
        );
        await conn.query(
          `INSERT INTO parent_student_history (parent_id, student_id, action, relationship, performed_by, notes)
           VALUES (?, ?, 'relinked', ?, ?, ?)`,
          [parentId, studentId, relationship, req.user!.id, notes ?? 'Re-linked by Admin']
        );
      } else {
        await conn.query(
          `INSERT INTO parent_students (parent_id, student_id, relationship, is_primary_guardian, is_active, linked_by)
           VALUES (?, ?, ?, ?, 1, ?)`,
          [parentId, studentId, relationship, isPrimaryGuardian ? 1 : 0, req.user!.id]
        );
        await conn.query(
          `INSERT INTO parent_student_history (parent_id, student_id, action, relationship, performed_by, notes)
           VALUES (?, ?, 'linked', ?, ?, ?)`,
          [parentId, studentId, relationship, req.user!.id, notes ?? 'Linked by Admin']
        );
      }

      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'link_parent_student',
        entityType: 'parent_students',
        entityId: `${parentId}:${studentId}`,
        newValues: { parentId, studentId, relationship },
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: 'Student linked to parent successfully.' }, 201);
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// POST /api/v1/ims/parents/:id/unlink-student
imsParentsRouter.post('/:id/unlink-student', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const parentId = Number(req.params.id);
    const studentId = Number(req.body?.studentId);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : null;

    if (!Number.isInteger(studentId) || studentId <= 0) {
      sendError(res, 400, 'Valid studentId is required.', 'INVALID_ID');
      return;
    }

    await conn.beginTransaction();

    const [rows] = await conn.query(
      `SELECT id, relationship FROM parent_students WHERE parent_id = ? AND student_id = ? AND is_active = 1 LIMIT 1`,
      [parentId, studentId]
    );
    const linkRow = (rows as Array<{ id: number; relationship: string }>)[0];
    if (!linkRow) {
      await conn.rollback();
      sendError(res, 404, 'Active parent-student relationship not found.', 'NOT_FOUND');
      return;
    }

    await conn.query(
      `UPDATE parent_students SET is_active = 0, unlinked_by = ?, unlinked_at = NOW() WHERE id = ?`,
      [req.user!.id, linkRow.id]
    );

    await conn.query(
      `INSERT INTO parent_student_history (parent_id, student_id, action, relationship, performed_by, notes)
       VALUES (?, ?, 'unlinked', ?, ?, ?)`,
      [parentId, studentId, linkRow.relationship, req.user!.id, notes ?? 'Unlinked by Admin']
    );

    await conn.commit();

    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'unlink_parent_student',
      entityType: 'parent_students',
      entityId: `${parentId}:${studentId}`,
      ipAddress: req.ip,
    });

    sendSuccess(res, { message: 'Student unlinked from parent.' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    next(err);
  } finally {
    conn.release();
  }
});
