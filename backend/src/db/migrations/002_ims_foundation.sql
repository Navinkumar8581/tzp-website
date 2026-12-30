-- Tech Zen पाठशाला (TZP) — IMS Phase 1 Foundation Schema
-- Additive migration: preserves all existing 001_initial_schema tables.
-- Adds unified RBAC users, permissions, role defaults, per-user overrides, audit_logs, and system_settings.

-- 1. Unified IMS Users (ADMIN, TEACHER, STUDENT, PARENT)
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(80) NOT NULL UNIQUE,
  email VARCHAR(191) NULL UNIQUE,
  phone VARCHAR(20) NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  role ENUM('ADMIN', 'TEACHER', 'STUDENT', 'PARENT') NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  must_change_password TINYINT(1) NOT NULL DEFAULT 0,
  token_version INT UNSIGNED NOT NULL DEFAULT 1,
  legacy_admin_id INT UNSIGNED NULL UNIQUE,
  last_login_at DATETIME NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  INDEX idx_users_role_active (role, is_active, deleted_at),
  INDEX idx_users_phone (phone),
  CONSTRAINT fk_users_legacy_admin FOREIGN KEY (legacy_admin_id) REFERENCES admins(id) ON DELETE SET NULL,
  CONSTRAINT fk_users_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Granular Permission Catalog
CREATE TABLE IF NOT EXISTS permissions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  perm_key VARCHAR(100) NOT NULL UNIQUE,
  module_name VARCHAR(60) NOT NULL,
  label VARCHAR(160) NOT NULL,
  description VARCHAR(320) NULL,
  is_teacher_configurable TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_permissions_module (module_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Default Permissions per Role
CREATE TABLE IF NOT EXISTS role_default_permissions (
  role ENUM('ADMIN', 'TEACHER', 'STUDENT', 'PARENT') NOT NULL,
  permission_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (role, permission_id),
  CONSTRAINT fk_rdp_permission FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Per-User Permission Overrides (Admin can enable/disable individual teacher or staff permissions)
CREATE TABLE IF NOT EXISTS user_permissions (
  user_id INT UNSIGNED NOT NULL,
  permission_id INT UNSIGNED NOT NULL,
  granted TINYINT(1) NOT NULL DEFAULT 1,
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, permission_id),
  CONSTRAINT fk_up_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_up_permission FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE,
  CONSTRAINT fk_up_updated_by FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. IMS Audit Logs (Comprehensive immutable audit trail)
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_user_id INT UNSIGNED NULL,
  actor_role VARCHAR(30) NULL,
  actor_email VARCHAR(191) NULL,
  action VARCHAR(120) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(80) NULL,
  old_values_json JSON NULL,
  new_values_json JSON NULL,
  outcome ENUM('success', 'failure') NOT NULL DEFAULT 'success',
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_created (created_at),
  INDEX idx_audit_actor (actor_user_id, created_at),
  INDEX idx_audit_action_entity (action, entity_type),
  CONSTRAINT fk_audit_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. IMS System Settings
CREATE TABLE IF NOT EXISTS system_settings (
  setting_key VARCHAR(100) PRIMARY KEY,
  setting_value TEXT NULL,
  setting_json JSON NULL,
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_sys_settings_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed Granular Permissions
INSERT IGNORE INTO permissions (perm_key, module_name, label, description, is_teacher_configurable) VALUES
  ('users.view', 'Users', 'View Users', 'View IMS user accounts', 0),
  ('users.manage', 'Users', 'Manage Users', 'Create, update, deactivate, and restore IMS users', 0),
  ('permissions.manage', 'Users', 'Manage Permissions', 'Configure role and per-teacher permissions', 0),
  ('audit.view', 'Security', 'View Audit Logs', 'View system audit logs and security events', 0),
  ('backup.manage', 'Security', 'Manage Backups', 'Trigger and inspect database/file backups', 0),
  ('settings.manage', 'System', 'Manage System Settings', 'Update institute settings and academic session', 0),
  ('admissions.view', 'Admissions', 'View Admissions', 'View admission enquiries and registrations', 0),
  ('admissions.manage', 'Admissions', 'Manage Admissions', 'Create, approve, and manage student admissions', 0),
  ('students.view', 'Students', 'View Students', 'View student profiles (scoped by role/batch)', 1),
  ('students.manage', 'Students', 'Manage Students', 'Create, edit, and manage student records', 0),
  ('parents.manage', 'Parents', 'Manage Parents', 'Create parent accounts and link/unlink children', 0),
  ('courses.manage', 'Courses & Batches', 'Manage Courses & Batches', 'Create courses, batches, and assign teachers', 0),
  ('attendance.view', 'Attendance', 'View Attendance', 'View session-wise attendance records', 1),
  ('attendance.mark', 'Attendance', 'Mark Attendance', 'Mark session-wise attendance for assigned batches', 1),
  ('attendance.correct', 'Attendance', 'Correct Attendance', 'Modify previously recorded attendance', 1),
  ('timetable.view', 'Timetable', 'View Timetable', 'View class and teaching timetables', 1),
  ('timetable.manage', 'Timetable', 'Manage Timetable', 'Create and update batch timetables', 0),
  ('exams.view', 'Examinations', 'View Examinations', 'View tests, schedules, and results', 1),
  ('exams.create', 'Examinations', 'Create Tests & Exams', 'Create tests and question banks for assigned batches', 1),
  ('exams.enter_marks', 'Examinations', 'Enter Marks', 'Enter and update student marks', 1),
  ('exams.publish_results', 'Examinations', 'Publish Results', 'Publish exam results to students and parents', 1),
  ('homework.view', 'Homework', 'View Homework', 'View homework assignments and submissions', 1),
  ('homework.manage', 'Homework', 'Manage Homework', 'Create homework and review student submissions', 1),
  ('library.view', 'Library', 'View Library', 'View and download study materials', 1),
  ('library.upload', 'Library', 'Upload Study Materials', 'Upload PDF, PPT, and notes to digital library', 1),
  ('announcements.view', 'Communication', 'View Announcements', 'View institute and batch announcements', 1),
  ('announcements.create', 'Communication', 'Create Announcements', 'Post batch or institute announcements', 1),
  ('reports.academic', 'Reports', 'Academic Reports', 'View and export batch/student academic reports', 1),
  ('reports.financial', 'Reports', 'Financial Reports', 'View and export fee, income, and expense reports', 0),
  ('fees.view', 'Finance', 'View Fees', 'View student fee structures and payment history', 0),
  ('fees.collect', 'Finance', 'Collect Fees & Receipts', 'Record fee payments and issue receipts', 0),
  ('finance.manage', 'Finance', 'Manage Income & Expenses', 'Record institute income, expenses, and refunds', 0),
  ('certificates.manage', 'Documents', 'Manage ID Cards & Certificates', 'Generate student ID cards and certificates', 0);

-- Seed Default Role Permissions
-- TEACHER defaults
INSERT IGNORE INTO role_default_permissions (role, permission_id)
SELECT 'TEACHER', id FROM permissions WHERE perm_key IN (
  'students.view',
  'attendance.view',
  'attendance.mark',
  'timetable.view',
  'exams.view',
  'exams.create',
  'exams.enter_marks',
  'homework.view',
  'homework.manage',
  'library.view',
  'library.upload',
  'announcements.view',
  'announcements.create',
  'reports.academic'
);

-- STUDENT defaults
INSERT IGNORE INTO role_default_permissions (role, permission_id)
SELECT 'STUDENT', id FROM permissions WHERE perm_key IN (
  'attendance.view',
  'timetable.view',
  'exams.view',
  'homework.view',
  'library.view',
  'announcements.view',
  'fees.view'
);

-- PARENT defaults (strictly view-only)
INSERT IGNORE INTO role_default_permissions (role, permission_id)
SELECT 'PARENT', id FROM permissions WHERE perm_key IN (
  'attendance.view',
  'timetable.view',
  'exams.view',
  'announcements.view',
  'fees.view'
);

-- Seed initial system settings
INSERT IGNORE INTO system_settings (setting_key, setting_value) VALUES
  ('institute_name', 'Tech Zen पाठशाला (TZP)'),
  ('academic_session', '2026-27'),
  ('student_id_prefix', 'TZP-STU-'),
  ('receipt_prefix', 'TZP-RCPT-'),
  ('certificate_prefix', 'TZP-CERT-');

-- Sync any existing legacy admins into users table (preserving idempotency)
INSERT IGNORE INTO users (username, email, password_hash, full_name, role, is_active, legacy_admin_id, last_login_at)
SELECT
  CONCAT('admin_', id),
  email,
  password_hash,
  name,
  'ADMIN',
  is_active,
  id,
  last_login_at
FROM admins;
