import { pool } from '../config/db.js';

export async function logActivity(params: {
  adminId?: number | null;
  adminEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  outcome?: 'success' | 'failure';
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO activity_logs (admin_id, admin_email, action, entity_type, entity_id, outcome, details_json, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.adminId ?? null,
        params.adminEmail ?? null,
        params.action,
        params.entityType,
        params.entityId !== undefined && params.entityId !== null ? String(params.entityId) : null,
        params.outcome ?? 'success',
        params.details ? JSON.stringify(params.details) : null,
        params.ipAddress ?? null,
      ]
    );
  } catch (err) {
    console.error('[AUDIT_LOG_ERROR]', err instanceof Error ? err.message : err);
  }
}

export async function logAudit(params: {
  actorUserId?: number | null;
  actorRole?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  outcome?: 'success' | 'failure';
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_role, actor_email, action, entity_type, entity_id,
         old_values_json, new_values_json, outcome, ip_address, user_agent
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.actorUserId ?? null,
        params.actorRole ?? null,
        params.actorEmail ?? null,
        params.action,
        params.entityType,
        params.entityId !== undefined && params.entityId !== null ? String(params.entityId) : null,
        params.oldValues ? JSON.stringify(params.oldValues) : null,
        params.newValues ? JSON.stringify(params.newValues) : null,
        params.outcome ?? 'success',
        params.ipAddress ?? null,
        params.userAgent ? params.userAgent.slice(0, 255) : null,
      ]
    );
  } catch (err) {
    console.error('[IMS_AUDIT_LOG_ERROR]', err instanceof Error ? err.message : err);
  }
}
