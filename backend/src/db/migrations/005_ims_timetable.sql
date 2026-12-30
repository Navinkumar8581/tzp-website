-- Tech Zen पाठशाला (TZP) — IMS Phase 3B: Complete Timetable Management
-- Additive migration: reuses courses, batches, subjects, teachers, users.

CREATE TABLE IF NOT EXISTS timetable_settings (
  id TINYINT UNSIGNED PRIMARY KEY DEFAULT 1,
  working_days_json JSON NOT NULL,
  default_slot_minutes INT UNSIGNED NOT NULL DEFAULT 60,
  break_slots_json JSON NULL,
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_tt_settings_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO timetable_settings (id, working_days_json, default_slot_minutes, break_slots_json)
VALUES (1, '["Mon","Tue","Wed","Thu","Fri","Sat"]', 60, '[{"label":"Lunch / Short Break","startTime":"12:30","endTime":"13:00"}]');

CREATE TABLE IF NOT EXISTS timetable_entries (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  batch_id INT UNSIGNED NOT NULL,
  course_id INT UNSIGNED NOT NULL,
  subject_id INT UNSIGNED NULL,
  teacher_id INT UNSIGNED NULL,
  day_of_week ENUM('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun') NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_break TINYINT(1) NOT NULL DEFAULT 0,
  room_or_label VARCHAR(100) NULL,
  effective_from DATE NULL,
  effective_to DATE NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tt_batch_day_time (batch_id, day_of_week, start_time, end_time),
  INDEX idx_tt_teacher_day_time (teacher_id, day_of_week, start_time, end_time),
  INDEX idx_tt_published (is_published, day_of_week),
  CONSTRAINT fk_tt_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_tt_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tt_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_tt_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL,
  CONSTRAINT fk_tt_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
