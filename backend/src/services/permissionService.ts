import { pool } from '../config/db.js';

export type ImsRole = 'ADMIN' | 'TEACHER' | 'STUDENT' | 'PARENT';

export interface PermissionRow {
  id: number;
  perm_key: string;
  module_name: string;
  label: string;
  description: string | null;
  is_teacher_configurable: number;
}

export interface UserPermissionMatrixItem {
  id: number;
  permKey: string;
  moduleName: string;
  label: string;
  description: string | null;
  isTeacherConfigurable: boolean;
  defaultGranted: boolean;
  overrideGranted: boolean | null;
  effectiveGranted: boolean;
}

export async function getAllPermissionsCatalog(): Promise<PermissionRow[]> {
  const [rows] = await pool.query(
    `SELECT id, perm_key, module_name, label, description, is_teacher_configurable
     FROM permissions
     ORDER BY module_name ASC, id ASC`
  );
  return rows as PermissionRow[];
}

export async function getEffectivePermissions(userId: number, role: ImsRole): Promise<string[]> {
  if (role === 'ADMIN') {
    const [allRows] = await pool.query('SELECT perm_key FROM permissions ORDER BY perm_key ASC');
    return (allRows as Array<{ perm_key: string }>).map((r) => r.perm_key);
  }

  const [defaultRows] = await pool.query(
    `SELECT p.perm_key
     FROM role_default_permissions rdp
     INNER JOIN permissions p ON p.id = rdp.permission_id
     WHERE rdp.role = ?`,
    [role]
  );
  const permSet = new Set<string>((defaultRows as Array<{ perm_key: string }>).map((r) => r.perm_key));

  const [overrideRows] = await pool.query(
    `SELECT p.perm_key, up.granted
     FROM user_permissions up
     INNER JOIN permissions p ON p.id = up.permission_id
     WHERE up.user_id = ?`,
    [userId]
  );

  for (const row of overrideRows as Array<{ perm_key: string; granted: number }>) {
    if (row.granted === 1) {
      permSet.add(row.perm_key);
    } else {
      permSet.delete(row.perm_key);
    }
  }

  return Array.from(permSet).sort();
}

export async function getUserPermissionMatrix(
  userId: number,
  role: ImsRole
): Promise<UserPermissionMatrixItem[]> {
  const catalog = await getAllPermissionsCatalog();

  const [defaultRows] = await pool.query(
    `SELECT permission_id FROM role_default_permissions WHERE role = ?`,
    [role]
  );
  const defaultIds = new Set<number>(
    (defaultRows as Array<{ permission_id: number }>).map((r) => r.permission_id)
  );

  const [overrideRows] = await pool.query(
    `SELECT permission_id, granted FROM user_permissions WHERE user_id = ?`,
    [userId]
  );
  const overrideMap = new Map<number, boolean>();
  for (const row of overrideRows as Array<{ permission_id: number; granted: number }>) {
    overrideMap.set(row.permission_id, row.granted === 1);
  }

  return catalog.map((perm) => {
    const defaultGranted = role === 'ADMIN' ? true : defaultIds.has(perm.id);
    const overrideGranted = overrideMap.has(perm.id) ? overrideMap.get(perm.id)! : null;
    const effectiveGranted = overrideGranted !== null ? overrideGranted : defaultGranted;

    return {
      id: perm.id,
      permKey: perm.perm_key,
      moduleName: perm.module_name,
      label: perm.label,
      description: perm.description,
      isTeacherConfigurable: perm.is_teacher_configurable === 1,
      defaultGranted,
      overrideGranted,
      effectiveGranted,
    };
  });
}
