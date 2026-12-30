-- Tech Zen पाठशाला (TZP) — IMS Phase 3A: Attendance Management
-- Additive migration: reuses users, students, teachers, courses, subjects, batches, enrolments.

-- 1. Holidays & Non-Working Days
CREATE TABLE IF NOT EXISTS holidays (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  holiday_date DATE NOT NULL UNIQUE,
  title VARCHAR(180) NOT NULL,
  description VARCHAR(320) NULL,
  holiday_type ENUM('institute', 'public', 'exam_prep') NOT NULL DEFAULT 'institute',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_holidays_active_date (is_active, holiday_date),
  CONSTRAINT fk_holidays_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Attendance Settings (single-row config)
CREATE TABLE IF NOT EXISTS attendance_settings (
  id TINYINT UNSIGNED PRIMARY KEY DEFAULT 1,
  working_days_json JSON NOT NULL,
  auto_lock_after_days INT UNSIGNED NULL,
  late_threshold_minutes INT UNSIGNED NOT NULL DEFAULT 15,
  require_correction_reason TINYINT(1) NOT NULL DEFAULT 1,
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_att_settings_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO attendance_settings (id, working_days_json, late_threshold_minutes, require_correction_reason)
VALUES (1, '["Mon","Tue","Wed","Thu","Fri","Sat"]', 15, 1);

-- 3. Attendance Sessions (batch + date + period + subject_key prevents duplicates even when subject_id is NULL)
CREATE TABLE IF NOT EXISTS attendance_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  batch_id INT UNSIGNED NOT NULL,
  course_id INT UNSIGNED NOT NULL,
  subject_id INT UNSIGNED NULL,
  subject_key INT UNSIGNED NOT NULL DEFAULT 0,
  attendance_date DATE NOT NULL,
  period_number TINYINT UNSIGNED NOT NULL DEFAULT 1,
  session_label VARCHAR(100) NULL,
  teacher_id INT UNSIGNED NULL,
  marked_by INT UNSIGNED NOT NULL,
  is_locked TINYINT(1) NOT NULL DEFAULT 0,
  locked_by INT UNSIGNED NULL,
  locked_at DATETIME NULL,
  notes VARCHAR(300) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_att_session (batch_id, attendance_date, period_number, subject_key),
  INDEX idx_att_sess_date (attendance_date, batch_id),
  INDEX idx_att_sess_course (course_id, attendance_date),
  CONSTRAINT fk_att_sess_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE RESTRICT,
  CONSTRAINT fk_att_sess_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  CONSTRAINT fk_att_sess_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_att_sess_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL,
  CONSTRAINT fk_att_sess_marked_by FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_att_sess_locked_by FOREIGN KEY (locked_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Student Attendance Records
CREATE TABLE IF NOT EXISTS student_attendance (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  enrolment_id INT UNSIGNED NOT NULL,
  batch_id INT UNSIGNED NOT NULL,
  attendance_date DATE NOT NULL,
  status ENUM('Present', 'Absent', 'Late', 'Leave', 'Holiday') NOT NULL DEFAULT 'Present',
  remarks VARCHAR(255) NULL,
  marked_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_session (session_id, student_id),
  INDEX idx_sa_student_date (student_id, attendance_date),
  INDEX idx_sa_batch_date (batch_id, attendance_date),
  INDEX idx_sa_status_date (status, attendance_date),
  CONSTRAINT fk_sa_session FOREIGN KEY (session_id) REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_sa_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_sa_enrolment FOREIGN KEY (enrolment_id) REFERENCES enrolments(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sa_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sa_marked_by FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Teacher Attendance Records
CREATE TABLE IF NOT EXISTS teacher_attendance (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  teacher_id INT UNSIGNED NOT NULL,
  attendance_date DATE NOT NULL,
  status ENUM('Present', 'Absent', 'Late', 'Leave', 'Holiday') NOT NULL DEFAULT 'Present',
  check_in_time TIME NULL,
  remarks VARCHAR(255) NULL,
  marked_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_teacher_date (teacher_id, attendance_date),
  INDEX idx_ta_date (attendance_date, status),
  CONSTRAINT fk_ta_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE,
  CONSTRAINT fk_ta_marked_by FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Attendance Corrections Audit History
CREATE TABLE IF NOT EXISTS attendance_corrections (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  target_type ENUM('student', 'teacher') NOT NULL,
  student_attendance_id BIGINT UNSIGNED NULL,
  teacher_attendance_id BIGINT UNSIGNED NULL,
  old_status VARCHAR(20) NOT NULL,
  new_status VARCHAR(20) NOT NULL,
  reason VARCHAR(400) NOT NULL,
  corrected_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ac_student (student_attendance_id, created_at),
  INDEX idx_ac_teacher (teacher_attendance_id, created_at),
  CONSTRAINT fk_ac_sa FOREIGN KEY (student_attendance_id) REFERENCES student_attendance(id) ON DELETE CASCADE,
  CONSTRAINT fk_ac_ta FOREIGN KEY (teacher_attendance_id) REFERENCES teacher_attendance(id) ON DELETE CASCADE,
  CONSTRAINT fk_ac_user FOREIGN KEY (corrected_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
