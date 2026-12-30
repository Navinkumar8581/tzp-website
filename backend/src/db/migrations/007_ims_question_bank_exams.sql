-- Tech Zen पाठशाला (TZP) — IMS Phase 4A: Question Bank & Test Management
-- Additive migration: reuses courses, subjects, batches, students, teachers, users.

-- 1. Question Topics Hierarchy (Session -> Course -> Subject -> Chapter -> Topic)
CREATE TABLE IF NOT EXISTS question_topics (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  academic_session VARCHAR(20) NOT NULL DEFAULT '2026-27',
  course_id INT UNSIGNED NOT NULL,
  subject_id INT UNSIGNED NULL,
  chapter_name VARCHAR(180) NOT NULL,
  topic_name VARCHAR(180) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_qtopic (academic_session, course_id, subject_id, chapter_name, topic_name),
  INDEX idx_qtopic_lookup (course_id, subject_id, chapter_name),
  CONSTRAINT fk_qtopic_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_qtopic_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_qtopic_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Centralized Question Bank
CREATE TABLE IF NOT EXISTS question_bank (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  topic_id INT UNSIGNED NULL,
  academic_session VARCHAR(20) NOT NULL DEFAULT '2026-27',
  course_id INT UNSIGNED NOT NULL,
  subject_id INT UNSIGNED NULL,
  chapter_name VARCHAR(180) NOT NULL,
  topic_name VARCHAR(180) NULL,
  question_type ENUM(
    'MCQ', 'MSQ', 'TRUE_FALSE', 'FILL_BLANK', 'ONE_WORD',
    'SHORT_ANSWER', 'LONG_ANSWER', 'MATCH', 'NUMERICAL', 'IMAGE_BASED'
  ) NOT NULL DEFAULT 'MCQ',
  difficulty ENUM('Easy', 'Medium', 'Hard') NOT NULL DEFAULT 'Medium',
  title VARCHAR(500) NOT NULL,
  description TEXT NULL,
  image_url VARCHAR(1024) NULL,
  correct_answer_json JSON NULL,
  explanation TEXT NULL,
  marks DECIMAL(6,2) NOT NULL DEFAULT 1.00,
  negative_marks DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  status ENUM('Draft', 'Published', 'Archived') NOT NULL DEFAULT 'Published',
  created_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  INDEX idx_qb_filter (course_id, subject_id, question_type, difficulty, status, deleted_at),
  INDEX idx_qb_chapter (chapter_name),
  CONSTRAINT fk_qb_topic FOREIGN KEY (topic_id) REFERENCES question_topics(id) ON DELETE SET NULL,
  CONSTRAINT fk_qb_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  CONSTRAINT fk_qb_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_qb_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Question Options (for MCQ, MSQ, TRUE_FALSE, MATCH, IMAGE_BASED)
CREATE TABLE IF NOT EXISTS question_options (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  question_id BIGINT UNSIGNED NOT NULL,
  option_label VARCHAR(20) NOT NULL,
  option_text VARCHAR(500) NOT NULL,
  is_correct TINYINT(1) NOT NULL DEFAULT 0,
  sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
  INDEX idx_qo_question (question_id, sort_order),
  CONSTRAINT fk_qo_question FOREIGN KEY (question_id) REFERENCES question_bank(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Exam Blueprints
CREATE TABLE IF NOT EXISTS exam_blueprints (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(180) NOT NULL,
  course_id INT UNSIGNED NOT NULL,
  subject_id INT UNSIGNED NULL,
  total_questions INT UNSIGNED NOT NULL,
  total_marks DECIMAL(8,2) NOT NULL,
  duration_minutes INT UNSIGNED NOT NULL DEFAULT 60,
  negative_marking_enabled TINYINT(1) NOT NULL DEFAULT 0,
  chapters_json JSON NULL,
  created_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_eb_course (course_id, subject_id),
  CONSTRAINT fk_eb_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  CONSTRAINT fk_eb_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_eb_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Exam Blueprint Rules
CREATE TABLE IF NOT EXISTS exam_blueprint_rules (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  blueprint_id INT UNSIGNED NOT NULL,
  chapter_name VARCHAR(180) NULL,
  difficulty ENUM('Easy', 'Medium', 'Hard') NULL,
  question_type ENUM(
    'MCQ', 'MSQ', 'TRUE_FALSE', 'FILL_BLANK', 'ONE_WORD',
    'SHORT_ANSWER', 'LONG_ANSWER', 'MATCH', 'NUMERICAL', 'IMAGE_BASED'
  ) NULL,
  question_count INT UNSIGNED NOT NULL,
  marks_per_question DECIMAL(6,2) NOT NULL,
  INDEX idx_ebr_blueprint (blueprint_id),
  CONSTRAINT fk_ebr_blueprint FOREIGN KEY (blueprint_id) REFERENCES exam_blueprints(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Exams / Tests
CREATE TABLE IF NOT EXISTS exams (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  exam_code VARCHAR(50) NOT NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  category ENUM(
    'Daily Test', 'Weekly Test', 'Monthly Test', 'Chapter Test', 'Unit Test',
    'Mock Test', 'Scholarship Test', 'Practice Test', 'Custom Test'
  ) NOT NULL DEFAULT 'Weekly Test',
  course_id INT UNSIGNED NOT NULL,
  batch_id INT UNSIGNED NULL,
  subject_id INT UNSIGNED NULL,
  blueprint_id INT UNSIGNED NULL,
  test_mode ENUM('Online', 'Offline') NOT NULL DEFAULT 'Online',
  start_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_date DATE NOT NULL,
  duration_minutes INT UNSIGNED NOT NULL DEFAULT 60,
  total_marks DECIMAL(8,2) NOT NULL,
  passing_marks DECIMAL(8,2) NOT NULL,
  instructions TEXT NULL,
  shuffle_questions TINYINT(1) NOT NULL DEFAULT 1,
  shuffle_options TINYINT(1) NOT NULL DEFAULT 1,
  paper_sets_count TINYINT UNSIGNED NOT NULL DEFAULT 1,
  status ENUM('Draft', 'Scheduled', 'Active', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Draft',
  results_published TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_exams_status_date (status, start_date),
  INDEX idx_exams_batch (batch_id, status),
  INDEX idx_exams_course (course_id, status),
  CONSTRAINT fk_exams_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  CONSTRAINT fk_exams_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
  CONSTRAINT fk_exams_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_exams_blueprint FOREIGN KEY (blueprint_id) REFERENCES exam_blueprints(id) ON DELETE SET NULL,
  CONSTRAINT fk_exams_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Exam Questions (reuses question_bank records across multiple tests & paper sets)
CREATE TABLE IF NOT EXISTS exam_questions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  exam_id INT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NOT NULL,
  paper_set VARCHAR(10) NOT NULL DEFAULT 'A',
  question_order INT UNSIGNED NOT NULL DEFAULT 1,
  marks DECIMAL(6,2) NOT NULL,
  negative_marks DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  UNIQUE KEY uq_exam_set_question (exam_id, paper_set, question_id),
  INDEX idx_eq_exam_set (exam_id, paper_set, question_order),
  CONSTRAINT fk_eq_exam FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
  CONSTRAINT fk_eq_question FOREIGN KEY (question_id) REFERENCES question_bank(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Exam Student Assignments
CREATE TABLE IF NOT EXISTS exam_assignments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  exam_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_student (exam_id, student_id),
  INDEX idx_ea_student (student_id),
  CONSTRAINT fk_ea_exam FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
  CONSTRAINT fk_ea_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Exam Attempts (Server-side timer & submission tracking)
CREATE TABLE IF NOT EXISTS exam_attempts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  exam_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  paper_set VARCHAR(10) NOT NULL DEFAULT 'A',
  started_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  submitted_at DATETIME NULL,
  status ENUM('InProgress', 'Submitted', 'AutoSubmitted', 'Evaluated') NOT NULL DEFAULT 'InProgress',
  auto_score DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  manual_score DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  total_score DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  UNIQUE KEY uq_attempt_exam_student (exam_id, student_id),
  INDEX idx_att_exam_status (exam_id, status),
  CONSTRAINT fk_att_exam FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Exam Answers (Autosaved student responses)
CREATE TABLE IF NOT EXISTS exam_answers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  attempt_id BIGINT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NOT NULL,
  answer_json JSON NULL,
  is_marked_for_review TINYINT(1) NOT NULL DEFAULT 0,
  is_auto_evaluated TINYINT(1) NOT NULL DEFAULT 0,
  auto_marks DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  saved_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ans_attempt_q (attempt_id, question_id),
  CONSTRAINT fk_ans_attempt FOREIGN KEY (attempt_id) REFERENCES exam_attempts(id) ON DELETE CASCADE,
  CONSTRAINT fk_ans_question FOREIGN KEY (question_id) REFERENCES question_bank(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Exam Evaluations (Teacher manual & finalized grading)
CREATE TABLE IF NOT EXISTS exam_evaluations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  attempt_id BIGINT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NOT NULL,
  marks_awarded DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  max_marks DECIMAL(6,2) NOT NULL,
  remarks VARCHAR(300) NULL,
  is_finalized TINYINT(1) NOT NULL DEFAULT 0,
  evaluated_by INT UNSIGNED NOT NULL,
  evaluated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_eval_attempt_q (attempt_id, question_id),
  CONSTRAINT fk_eval_attempt FOREIGN KEY (attempt_id) REFERENCES exam_attempts(id) ON DELETE CASCADE,
  CONSTRAINT fk_eval_question FOREIGN KEY (question_id) REFERENCES question_bank(id) ON DELETE RESTRICT,
  CONSTRAINT fk_eval_user FOREIGN KEY (evaluated_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Exam Activity Logs
CREATE TABLE IF NOT EXISTS exam_activity_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  exam_id INT UNSIGNED NOT NULL,
  attempt_id BIGINT UNSIGNED NULL,
  actor_user_id INT UNSIGNED NULL,
  event_type VARCHAR(80) NOT NULL,
  details_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_eal_exam (exam_id, created_at),
  CONSTRAINT fk_eal_exam FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
  CONSTRAINT fk_eal_attempt FOREIGN KEY (attempt_id) REFERENCES exam_attempts(id) ON DELETE SET NULL,
  CONSTRAINT fk_eal_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
