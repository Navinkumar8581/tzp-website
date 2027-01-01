import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  imsCreateUserSchema,
  imsResetPasswordSchema,
  imsUpdatePermissionsSchema,
  imsUpdateUserSchema,
} from '../validators/imsSchemas.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { logAudit } from '../services/auditService.js';
import { uploadImageMiddleware } from '../middleware/upload.js';
import { uploadBuffer } from '../services/storageService.js';
import {
  getAllPermissionsCatalog,
  getUserPermissionMatrix,
  ImsRole,
} from '../services/permissionService.js';

export const imsAdminRouter = Router();

imsAdminRouter.use(requireAuth);
imsAdminRouter.use(requireRole('ADMIN'));
imsAdminRouter.use(requireCsrf);

// GET /api/v1/ims/admin/dashboard — Real DB metrics
imsAdminRouter.get('/dashboard', async (_req, res, next) => {
  try {
    const [roleRows] = await pool.query(
      `SELECT role, COUNT(*) AS total
       FROM users
       WHERE deleted_at IS NULL AND is_active = 1
       GROUP BY role`
    );

    const roleCounts: Record<ImsRole, number> = {
      ADMIN: 0,
      TEACHER: 0,
      STUDENT: 0,
      PARENT: 0,
    };
    for (const r of roleRows as Array<{ role: ImsRole; total: number }>) {
      roleCounts[r.role] = Number(r.total);
    }

    const [[courseStats]] = (await pool.query(
      `SELECT
         COUNT(*) AS total_courses,
         SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published_courses
       FROM computer_courses`
    )) as [Array<{ total_courses: number; published_courses: number }>, unknown];

    const [[coachingStats]] = (await pool.query(
      `SELECT
         COUNT(*) AS total_coaching_classes,
         SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published_coaching_classes
       FROM coaching_classes`
    )) as [Array<{ total_coaching_classes: number; published_coaching_classes: number }>, unknown];

    const [[admissionStats]] = (await pool.query(
      `SELECT
         COUNT(*) AS total_admissions,
         SUM(CASE WHEN status = 'New' THEN 1 ELSE 0 END) AS new_admissions,
         SUM(CASE WHEN status IN ('New', 'Contacted', 'Under Review') THEN 1 ELSE 0 END) AS pending_admissions
       FROM admissions`
    )) as [Array<{ total_admissions: number; new_admissions: number; pending_admissions: number }>, unknown];

    const [[libraryStats]] = (await pool.query(
      `SELECT COUNT(*) AS published_library_resources
       FROM library_resources WHERE status = 'published'`
    )) as [Array<{ published_library_resources: number }>, unknown];

    const [[announcementStats]] = (await pool.query(
      `SELECT COUNT(*) AS active_announcements
       FROM announcements WHERE is_published = 1`
    )) as [Array<{ active_announcements: number }>, unknown];

    const [recentAdmissions] = await pool.query(
      `SELECT id, application_number, student_full_name, selected_program_name,
              student_mobile, status, created_at
       FROM admissions
       ORDER BY created_at DESC
       LIMIT 6`
    );

    const [recentAnnouncements] = await pool.query(
      `SELECT id, title, message, is_published, created_at
       FROM announcements
       WHERE is_published = 1
       ORDER BY display_order ASC, created_at DESC
       LIMIT 5`
    );

    const [recentAuditLogs] = await pool.query(
      `SELECT id, actor_role, actor_email, action, entity_type, entity_id, outcome, created_at
       FROM audit_logs
       ORDER BY created_at DESC
       LIMIT 8`
    );

    sendSuccess(res, {
      metrics: {
        activeUsersByRole: roleCounts,
        totalActiveUsers:
          roleCounts.ADMIN + roleCounts.TEACHER + roleCounts.STUDENT + roleCounts.PARENT,
        totalCourses: Number(courseStats?.total_courses ?? 0),
        publishedCourses: Number(courseStats?.published_courses ?? 0),
        totalCoachingClasses: Number(coachingStats?.total_coaching_classes ?? 0),
        publishedCoachingClasses: Number(coachingStats?.published_coaching_classes ?? 0),
        totalAdmissions: Number(admissionStats?.total_admissions ?? 0),
        newAdmissions: Number(admissionStats?.new_admissions ?? 0),
        pendingAdmissions: Number(admissionStats?.pending_admissions ?? 0),
        publishedLibraryResources: Number(libraryStats?.published_library_resources ?? 0),
        activeAnnouncements: Number(announcementStats?.active_announcements ?? 0),
      },
      recentAdmissions,
      recentAnnouncements,
      recentAuditLogs,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/ims/admin/users
imsAdminRouter.get('/users', async (req, res, next) => {
  try {
    const role = typeof req.query.role === 'string' ? req.query.role.toUpperCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.toLowerCase() : 'active_or_inactive';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (status === 'deleted') {
      conditions.push('deleted_at IS NOT NULL');
    } else {
      conditions.push('deleted_at IS NULL');
      if (status === 'active') {
        conditions.push('is_active = 1');
      } else if (status === 'inactive') {
        conditions.push('is_active = 0');
      }
    }

    if (['ADMIN', 'TEACHER', 'STUDENT', 'PARENT'].includes(role)) {
      conditions.push('role = ?');
      params.push(role);
    }

    if (q) {
      conditions.push('(full_name LIKE ? OR username LIKE ? OR email LIKE ? OR phone LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.query(
      `SELECT id, username, email, phone, full_name, role, is_active, must_change_password,
              last_login_at, created_at, deleted_at
       FROM users
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT 200`,
      params
    );

    sendSuccess(res, { users: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/ims/admin/users
imsAdminRouter.post('/users', validateBody(imsCreateUserSchema), async (req, res, next) => {
  try {
    const { username, email, phone, fullName, role, password, isActive, mustChangePassword } =
      req.body as {
        username: string;
        email: string | null;
        phone: string | null;
        fullName: string;
        role: ImsRole;
        password: string;
        isActive: boolean;
        mustChangePassword: boolean;
      };

    const normalizedUsername = username.toLowerCase();
    const normalizedEmail = email ? email.toLowerCase() : null;

    const [existing] = await pool.query(
      `SELECT id FROM users WHERE LOWER(username) = ? OR (? IS NOT NULL AND LOWER(email) = ?) LIMIT 1`,
      [normalizedUsername, normalizedEmail, normalizedEmail]
    );
    if ((existing as Array<{ id: number }>).length > 0) {
      sendError(res, 409, 'A user with this username or email already exists.', 'DUPLICATE_USER');
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [result] = await pool.query(
      `INSERT INTO users (username, email, phone, password_hash, full_name, role, is_active, must_change_password, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        normalizedUsername,
        normalizedEmail,
        phone,
        passwordHash,
        fullName,
        role,
        isActive ? 1 : 0,
        mustChangePassword ? 1 : 0,
        req.user!.id,
      ]
    );
    const newUserId = (result as { insertId: number }).insertId;

    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'create_user',
      entityType: 'user',
      entityId: newUserId,
      newValues: {
        username: normalizedUsername,
        email: normalizedEmail,
        fullName,
        role,
        isActive,
      },
      ipAddress: req.ip,
      userAgent: req.get('user-agent') ?? null,
    });

    sendSuccess(
      res,
      {
        user: {
          id: newUserId,
          username: normalizedUsername,
          email: normalizedEmail,
          phone,
          full_name: fullName,
          role,
          is_active: isActive ? 1 : 0,
          must_change_password: mustChangePassword ? 1 : 0,
        },
      },
      201
    );
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/ims/admin/users/:id
imsAdminRouter.patch('/users/:id', validateBody(imsUpdateUserSchema), async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      sendError(res, 400, 'Invalid user ID.', 'INVALID_ID');
      return;
    }

    const [rows] = await pool.query(
      `SELECT id, username, email, phone, full_name, role, is_active, must_change_password, token_version, deleted_at
       FROM users WHERE id = ? LIMIT 1`,
      [targetId]
    );
    const existing = (
      rows as Array<{
        id: number;
        username: string;
        email: string | null;
        phone: string | null;
        full_name: string;
        role: ImsRole;
        is_active: number;
        must_change_password: number;
        token_version: number;
        deleted_at: Date | null;
      }>
    )[0];

    if (!existing || existing.deleted_at) {
      sendError(res, 404, 'User not found.', 'NOT_FOUND');
      return;
    }

    const body = req.body as {
      fullName?: string;
      email?: string | null;
      phone?: string | null;
      isActive?: boolean;
      mustChangePassword?: boolean;
    };

    if (targetId === req.user!.id && body.isActive === false) {
      sendError(res, 400, 'You cannot deactivate your own Admin account.', 'SELF_DEACTIVATE_FORBIDDEN');
      return;
    }

    const nextEmail = body.email !== undefined ? (body.email ? body.email.toLowerCase() : null) : existing.email;
    const nextFullName = body.fullName ?? existing.full_name;
    const nextPhone = body.phone !== undefined ? body.phone : existing.phone;
    const nextIsActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active;
    const nextMustChange =
      body.mustChangePassword !== undefined
        ? body.mustChangePassword
          ? 1
          : 0
        : existing.must_change_password;
    const bumpToken = nextIsActive === 0 && existing.is_active === 1 ? 1 : 0;

    await pool.query(
      `UPDATE users
       SET full_name = ?, email = ?, phone = ?, is_active = ?, must_change_password = ?,
           token_version = token_version + ?
       WHERE id = ?`,
      [nextFullName, nextEmail, nextPhone, nextIsActive, nextMustChange, bumpToken, targetId]
    );

    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'update_user',
      entityType: 'user',
      entityId: targetId,
      oldValues: {
        fullName: existing.full_name,
        email: existing.email,
        phone: existing.phone,
        isActive: existing.is_active === 1,
      },
      newValues: {
        fullName: nextFullName,
        email: nextEmail,
        phone: nextPhone,
        isActive: nextIsActive === 1,
      },
      ipAddress: req.ip,
      userAgent: req.get('user-agent') ?? null,
    });

    sendSuccess(res, { message: 'User updated successfully.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/ims/admin/users/:id/reset-password
imsAdminRouter.post(
  '/users/:id/reset-password',
  validateBody(imsResetPasswordSchema),
  async (req, res, next) => {
    try {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        sendError(res, 400, 'Invalid user ID.', 'INVALID_ID');
        return;
      }

      const { newPassword, mustChangePassword } = req.body as {
        newPassword: string;
        mustChangePassword: boolean;
      };

      const passwordHash = await bcrypt.hash(newPassword, 12);
      const [result] = await pool.query(
        `UPDATE users
         SET password_hash = ?, must_change_password = ?, token_version = token_version + 1
         WHERE id = ? AND deleted_at IS NULL`,
        [passwordHash, mustChangePassword ? 1 : 0, targetId]
      );

      if ((result as { affectedRows: number }).affectedRows === 0) {
        sendError(res, 404, 'User not found.', 'NOT_FOUND');
        return;
      }

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'admin_reset_password',
        entityType: 'user',
        entityId: targetId,
        newValues: { mustChangePassword },
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? null,
      });

      sendSuccess(res, { message: 'Password reset successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/v1/ims/admin/users/:id (Soft delete)
imsAdminRouter.delete('/users/:id', async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      sendError(res, 400, 'Invalid user ID.', 'INVALID_ID');
      return;
    }
    if (targetId === req.user!.id) {
      sendError(res, 400, 'You cannot delete your own Admin account.', 'SELF_DELETE_FORBIDDEN');
      return;
    }

    const [result] = await pool.query(
      `UPDATE users
       SET deleted_at = NOW(), is_active = 0, token_version = token_version + 1
       WHERE id = ? AND deleted_at IS NULL`,
      [targetId]
    );
    if ((result as { affectedRows: number }).affectedRows === 0) {
      sendError(res, 404, 'User not found.', 'NOT_FOUND');
      return;
    }

    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'soft_delete_user',
      entityType: 'user',
      entityId: targetId,
      ipAddress: req.ip,
      userAgent: req.get('user-agent') ?? null,
    });

    sendSuccess(res, { message: 'User moved to deleted records (recoverable).' });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/ims/admin/users/:id/restore
imsAdminRouter.post('/users/:id/restore', async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      sendError(res, 400, 'Invalid user ID.', 'INVALID_ID');
      return;
    }

    const [result] = await pool.query(
      `UPDATE users SET deleted_at = NULL, is_active = 1 WHERE id = ? AND deleted_at IS NOT NULL`,
      [targetId]
    );
    if ((result as { affectedRows: number }).affectedRows === 0) {
      sendError(res, 404, 'Deleted user not found.', 'NOT_FOUND');
      return;
    }

    await logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email ?? req.user!.username,
      action: 'restore_user',
      entityType: 'user',
      entityId: targetId,
      ipAddress: req.ip,
      userAgent: req.get('user-agent') ?? null,
    });

    sendSuccess(res, { message: 'User restored successfully.' });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/ims/admin/permissions
imsAdminRouter.get('/permissions', async (_req, res, next) => {
  try {
    const permissions = await getAllPermissionsCatalog();
    sendSuccess(res, { permissions });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/ims/admin/users/:id/permissions
imsAdminRouter.get('/users/:id/permissions', async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      sendError(res, 400, 'Invalid user ID.', 'INVALID_ID');
      return;
    }

    const [rows] = await pool.query(
      `SELECT id, username, full_name, role FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
      [targetId]
    );
    const target = (
      rows as Array<{ id: number; username: string; full_name: string; role: ImsRole }>
    )[0];
    if (!target) {
      sendError(res, 404, 'User not found.', 'NOT_FOUND');
      return;
    }

    const matrix = await getUserPermissionMatrix(target.id, target.role);
    sendSuccess(res, { user: target, matrix });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/ims/admin/users/:id/permissions
imsAdminRouter.put(
  '/users/:id/permissions',
  validateBody(imsUpdatePermissionsSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        sendError(res, 400, 'Invalid user ID.', 'INVALID_ID');
        return;
      }

      const [rows] = await conn.query(
        `SELECT id, role FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
        [targetId]
      );
      const target = (rows as Array<{ id: number; role: ImsRole }>)[0];
      if (!target) {
        sendError(res, 404, 'User not found.', 'NOT_FOUND');
        return;
      }

      const { overrides } = req.body as {
        overrides: Array<{ permissionKey: string; granted: boolean | null }>;
      };

      const catalog = await getAllPermissionsCatalog();
      const keyToId = new Map(catalog.map((p) => [p.perm_key, p.id]));

      await conn.beginTransaction();

      for (const item of overrides) {
        const permId = keyToId.get(item.permissionKey);
        if (!permId) continue;

        if (item.granted === null) {
          await conn.query(
            `DELETE FROM user_permissions WHERE user_id = ? AND permission_id = ?`,
            [targetId, permId]
          );
        } else {
          await conn.query(
            `INSERT INTO user_permissions (user_id, permission_id, granted, updated_by)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE granted = VALUES(granted), updated_by = VALUES(updated_by)`,
            [targetId, permId, item.granted ? 1 : 0, req.user!.id]
          );
        }
      }

      await conn.query(`UPDATE users SET token_version = token_version + 1 WHERE id = ?`, [targetId]);
      await conn.commit();

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'update_user_permissions',
        entityType: 'user_permissions',
        entityId: targetId,
        newValues: { overrides },
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? null,
      });

      const matrix = await getUserPermissionMatrix(targetId, target.role);
      sendSuccess(res, { matrix });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// GET /api/v1/ims/admin/audit-logs
imsAdminRouter.get('/audit-logs', async (req, res, next) => {
  try {
    const action = typeof req.query.action === 'string' ? req.query.action.trim() : '';
    const entityType = typeof req.query.entityType === 'string' ? req.query.entityType.trim() : '';
    const outcome = typeof req.query.outcome === 'string' ? req.query.outcome.trim() : '';
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (action) {
      conditions.push('action LIKE ?');
      params.push(`%${action}%`);
    }
    if (entityType) {
      conditions.push('entity_type = ?');
      params.push(entityType);
    }
    if (outcome === 'success' || outcome === 'failure') {
      conditions.push('outcome = ?');
      params.push(outcome);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [logs] = await pool.query(
      `SELECT id, actor_user_id, actor_role, actor_email, action, entity_type, entity_id,
              old_values_json, new_values_json, outcome, ip_address, created_at
       FROM audit_logs
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT ?`,
      [...params, limit]
    );

    sendSuccess(res, { logs });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/ims/admin/signature
imsAdminRouter.get('/signature', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT authorized_signature_name, authorized_signature_url FROM contact_settings WHERE id = 1 LIMIT 1`
    );
    const row = (rows as Array<{ authorized_signature_name: string | null; authorized_signature_url: string | null }>)[0];
    sendSuccess(res, {
      authorizedSignatureName: row?.authorized_signature_name || 'Authorized Signature',
      authorizedSignatureUrl: row?.authorized_signature_url || null,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/ims/admin/signature
imsAdminRouter.put('/signature', async (req, res, next) => {
  try {
    const name = typeof req.body?.authorizedSignatureName === 'string' ? req.body.authorizedSignatureName.trim().slice(0, 120) : '';
    const url = typeof req.body?.authorizedSignatureUrl === 'string' ? req.body.authorizedSignatureUrl.trim() : null;
    await pool.query(
      `UPDATE contact_settings SET authorized_signature_name = ?, authorized_signature_url = ? WHERE id = 1`,
      [name || 'Authorized Signature', url || null]
    );
    sendSuccess(res, {
      authorizedSignatureName: name || 'Authorized Signature',
      authorizedSignatureUrl: url || null,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/ims/admin/signature/upload
imsAdminRouter.post(
  '/signature/upload',
  uploadImageMiddleware.single('signature'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        sendError(res, 400, 'Please select a signature image file.', 'FILE_REQUIRED');
        return;
      }
      const stored = await uploadBuffer({
        buffer: req.file.buffer,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        prefix: 'students/photos',
        visibility: 'public',
      });
      await pool.query(
        `UPDATE contact_settings SET authorized_signature_url = ? WHERE id = 1`,
        [stored.publicUrl]
      );
      sendSuccess(res, { authorizedSignatureUrl: stored.publicUrl });
    } catch (err) {
      next(err);
    }
  }
);
