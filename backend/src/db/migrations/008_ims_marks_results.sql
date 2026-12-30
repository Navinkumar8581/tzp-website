-- Tech Zen पाठशाला (TZP) — IMS Phase 4B: Marks & Result Management
-- Additive migration: reuses students, courses, batches, subjects, exams, exam_attempts, users.

-- 1. Configurable Grading Scales
CREATE TABLE IF NOT EXISTS grading_scales (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  course_id INT UNSIGNED NULL,
  rules_json JSON NOT NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gs_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
  CONSTRAINT fk_gs_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO grading_scales (id, name, rules_json, is_default) VALUES (
  1,
  'TZP Standard Coaching Scale',
  '[{"minPct":90,"grade":"A+","division":"Distinction"},{"minPct":75,"grade":"A","division":"First Division"},{"minPct":60,"grade":"B","division":"First Division"},{"minPct":45,"grade":"C","division":"Second Division"},{"minPct":33,"grade":"D","division":"Third Division"},{"minPct":0,"grade":"F","division":"Fail"}]',
  1
);

-- 2. Exam Marks (Supports offline marks entry, subject-wise marks, draft/finalized, absent/exempted, grace marks)
CREATE TABLE IF NOT EXISTS exam_marks (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  exam_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  batch_id INT UNSIGNED NULL,
  subject_id INT UNSIGNED NULL,
  subject_key INT UNSIGNED NOT NULL DEFAULT 0,
  max_marks DECIMAL(8,2) NOT NULL,
  passing_marks DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  marks_obtained DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  grace_marks DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  attendance_status ENUM('Present', 'Absent', 'Exempted') NOT NULL DEFAULT 'Present',
  remarks VARCHAR(300) NULL,
  status ENUM('Draft', 'Finalized') NOT NULL DEFAULT 'Draft',
  entered_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_student_subject (exam_id, student_id, subject_key),
  INDEX idx_em_exam_batch (exam_id, batch_id, status),
  INDEX idx_em_student (student_id),
  CONSTRAINT fk_em_exam FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
  CONSTRAINT fk_em_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_em_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
  CONSTRAINT fk_em_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_em_user FOREIGN KEY (entered_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Marks Corrections Audit History
CREATE TABLE IF NOT EXISTS marks_corrections (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  exam_mark_id BIGINT UNSIGNED NOT NULL,
  old_marks DECIMAL(8,2) NOT NULL,
  new_marks DECIMAL(8,2) NOT NULL,
  old_grace DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  new_grace DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  reason VARCHAR(320) NOT NULL,
  corrected_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_mc_mark (exam_mark_id, created_at),
  CONSTRAINT fk_mc_mark FOREIGN KEY (exam_mark_id) REFERENCES exam_marks(id) ON DELETE CASCADE,
  CONSTRAINT fk_mc_user FOREIGN KEY (corrected_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Result Summaries (Calculated totals, percentage, grade, division, ranks, publish state)
CREATE TABLE IF NOT EXISTS result_summaries (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  exam_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  batch_id INT UNSIGNED NULL,
  course_id INT UNSIGNED NOT NULL,
  total_obtained DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  total_max DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  percentage DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  grade VARCHAR(20) NOT NULL DEFAULT 'N/A',
  division VARCHAR(40) NOT NULL DEFAULT 'N/A',
  result_status ENUM('Pass', 'Fail', 'Absent', 'Incomplete') NOT NULL DEFAULT 'Pass',
  batch_rank INT UNSIGNED NULL,
  course_rank INT UNSIGNED NULL,
  remarks VARCHAR(300) NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 0,
  computed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_res_exam_student (exam_id, student_id),
  INDEX idx_rs_exam_pub (exam_id, is_published, course_rank),
  INDEX idx_rs_student_pub (student_id, is_published),
  CONSTRAINT fk_rs_exam FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
  CONSTRAINT fk_rs_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_rs_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
  CONSTRAINT fk_rs_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Result Publications Audit History
CREATE TABLE IF NOT EXISTS result_publications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  exam_id INT UNSIGNED NOT NULL,
  batch_id INT UNSIGNED NULL,
  action ENUM('published', 'unpublished') NOT NULL,
  publication_date DATE NOT NULL,
  notes VARCHAR(300) NULL,
  performed_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_rp_exam (exam_id, created_at),
  CONSTRAINT fk_rp_exam FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
  CONSTRAINT fk_rp_user FOREIGN KEY (performed_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Report Card Templates
CREATE TABLE IF NOT EXISTS report_card_templates (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  header_title VARCHAR(180) NOT NULL DEFAULT 'OFFICIAL PROGRESS REPORT CARD',
  show_rank TINYINT(1) NOT NULL DEFAULT 1,
  show_grade TINYINT(1) NOT NULL DEFAULT 1,
  show_division TINYINT(1) NOT NULL DEFAULT 1,
  footer_note VARCHAR(300) NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO report_card_templates (id, name, header_title, show_rank, show_grade, show_division, footer_note, is_default)
VALUES (1, 'TZP Standard Report Card', 'OFFICIAL EXAMINATION REPORT CARD', 1, 1, 1, 'Tech Zen पाठशाला — Empowering Students with Excellence', 1);
