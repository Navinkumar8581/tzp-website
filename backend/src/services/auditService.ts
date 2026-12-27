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
