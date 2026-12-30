-- Tech Zen पाठशाला (TZP) — IMS Phase 2: Core Coaching Management
-- Additive migration: preserves all Phase 1 and public website tables.

-- 1. Courses (IMS Coaching & Computer Courses)
CREATE TABLE IF NOT EXISTS courses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(180) NOT NULL UNIQUE,
  category ENUM('academic_coaching', 'computer_course', 'professional_training') NOT NULL DEFAULT 'academic_coaching',
  duration VARCHAR(100) NULL,
  description TEXT NULL,
  default_fee_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  admission_fee_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  INDEX idx_ims_courses_active (is_active, category, deleted_at),
  CONSTRAINT fk_ims_courses_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Subjects (per course or general)
CREATE TABLE IF NOT EXISTS subjects (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id INT UNSIGNED NULL,
  name VARCHAR(140) NOT NULL,
  code VARCHAR(40) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_subject_course_name (course_id, name),
  INDEX idx_subjects_active (is_active, course_id),
  CONSTRAINT fk_subjects_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Teachers (linked 1-to-1 with users.id where role = 'TEACHER')
CREATE TABLE IF NOT EXISTS teachers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  teacher_code VARCHAR(40) NOT NULL UNIQUE,
  full_name VARCHAR(160) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  email VARCHAR(191) NULL,
  photo_url VARCHAR(1024) NULL,
  qualification VARCHAR(255) NULL,
  specialization VARCHAR(255) NULL,
  joining_date DATE NULL,
  address TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  INDEX idx_teachers_active (is_active, deleted_at),
  INDEX idx_teachers_phone (phone),
  CONSTRAINT fk_teachers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_teachers_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Teacher <-> Course Assignments
CREATE TABLE IF NOT EXISTS teacher_courses (
  teacher_id INT UNSIGNED NOT NULL,
  course_id INT UNSIGNED NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (teacher_id, course_id),
  CONSTRAINT fk_tc_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE,
  CONSTRAINT fk_tc_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Teacher <-> Subject Assignments
CREATE TABLE IF NOT EXISTS teacher_subjects (
  teacher_id INT UNSIGNED NOT NULL,
  subject_id INT UNSIGNED NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (teacher_id, subject_id),
  CONSTRAINT fk_ts_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE,
  CONSTRAINT fk_ts_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Batches
CREATE TABLE IF NOT EXISTS batches (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id INT UNSIGNED NOT NULL,
  batch_code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  timing_label VARCHAR(120) NOT NULL,
  days_of_week VARCHAR(120) NOT NULL DEFAULT 'Mon-Sat',
  start_date DATE NOT NULL,
  end_date DATE NULL,
  capacity INT UNSIGNED NOT NULL DEFAULT 40,
  status ENUM('upcoming', 'active', 'completed', 'inactive') NOT NULL DEFAULT 'active',
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  INDEX idx_batches_course_status (course_id, status, deleted_at),
  CONSTRAINT fk_batches_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  CONSTRAINT fk_batches_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Batch <-> Teacher <-> Subject Assignments
CREATE TABLE IF NOT EXISTS batch_teachers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  batch_id INT UNSIGNED NOT NULL,
  teacher_id INT UNSIGNED NOT NULL,
  subject_id INT UNSIGNED NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_batch_teacher_subject (batch_id, teacher_id, subject_id),
  INDEX idx_bt_teacher (teacher_id),
  CONSTRAINT fk_bt_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_bt_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE,
  CONSTRAINT fk_bt_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Students
CREATE TABLE IF NOT EXISTS students (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL UNIQUE,
  student_id VARCHAR(40) NOT NULL UNIQUE,
  full_name VARCHAR(160) NOT NULL,
  date_of_birth DATE NULL,
  gender ENUM('Male', 'Female', 'Other', 'Prefer not to say') NULL,
  mobile VARCHAR(20) NOT NULL,
  whatsapp_number VARCHAR(20) NULL,
  email VARCHAR(191) NULL,
  address TEXT NOT NULL,
  father_guardian_name VARCHAR(160) NOT NULL,
  mother_name VARCHAR(160) NULL,
  guardian_mobile VARCHAR(20) NOT NULL,
  previous_qualification VARCHAR(160) NULL,
  school_or_board VARCHAR(180) NULL,
  admission_date DATE NOT NULL,
  photo_url VARCHAR(1024) NULL,
  status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  source_admission_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  INDEX idx_students_status (status, deleted_at),
  INDEX idx_students_mobile (mobile),
  INDEX idx_students_name (full_name),
  CONSTRAINT fk_students_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_students_admission FOREIGN KEY (source_admission_id) REFERENCES admissions(id) ON DELETE SET NULL,
  CONSTRAINT fk_students_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Student Documents
CREATE TABLE IF NOT EXISTS student_documents (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  doc_type VARCHAR(80) NOT NULL,
  title VARCHAR(180) NOT NULL,
  file_url VARCHAR(1024) NOT NULL,
  object_key VARCHAR(512) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  uploaded_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sdocs_student (student_id),
  CONSTRAINT fk_sdocs_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_sdocs_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Parents (linked 1-to-1 with users.id where role = 'PARENT')
CREATE TABLE IF NOT EXISTS parents (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  parent_code VARCHAR(40) NOT NULL UNIQUE,
  full_name VARCHAR(160) NOT NULL,
  relation_type ENUM('Father', 'Mother', 'Guardian') NOT NULL DEFAULT 'Father',
  mobile VARCHAR(20) NOT NULL,
  email VARCHAR(191) NULL,
  occupation VARCHAR(140) NULL,
  address TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  INDEX idx_parents_active (is_active, deleted_at),
  INDEX idx_parents_mobile (mobile),
  CONSTRAINT fk_parents_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_parents_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Parent <-> Student Relationships (supports multiple children per parent & multiple guardians per student)
CREATE TABLE IF NOT EXISTS parent_students (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  parent_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  relationship ENUM('Father', 'Mother', 'Guardian') NOT NULL DEFAULT 'Guardian',
  is_primary_guardian TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  linked_by INT UNSIGNED NULL,
  linked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  unlinked_by INT UNSIGNED NULL,
  unlinked_at DATETIME NULL,
  UNIQUE KEY uq_parent_student_pair (parent_id, student_id),
  INDEX idx_ps_parent_active (parent_id, is_active),
  INDEX idx_ps_student_active (student_id, is_active),
  CONSTRAINT fk_ps_parent FOREIGN KEY (parent_id) REFERENCES parents(id) ON DELETE CASCADE,
  CONSTRAINT fk_ps_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_ps_linked_by FOREIGN KEY (linked_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_ps_unlinked_by FOREIGN KEY (unlinked_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Parent-Student Relationship Audit History
CREATE TABLE IF NOT EXISTS parent_student_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  parent_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  action ENUM('linked', 'unlinked', 'relinked') NOT NULL,
  relationship VARCHAR(40) NOT NULL,
  performed_by INT UNSIGNED NULL,
  notes VARCHAR(300) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_psh_parent (parent_id, created_at),
  INDEX idx_psh_student (student_id, created_at),
  CONSTRAINT fk_psh_parent FOREIGN KEY (parent_id) REFERENCES parents(id) ON DELETE CASCADE,
  CONSTRAINT fk_psh_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_psh_performed_by FOREIGN KEY (performed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Enrolments (a student can enrol in multiple courses/batches independently)
CREATE TABLE IF NOT EXISTS enrolments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  course_id INT UNSIGNED NOT NULL,
  batch_id INT UNSIGNED NOT NULL,
  enrolment_date DATE NOT NULL,
  agreed_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  status ENUM('active', 'transferred', 'completed', 'dropped') NOT NULL DEFAULT 'active',
  transferred_from_batch_id INT UNSIGNED NULL,
  transfer_reason VARCHAR(300) NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_enrol_student_status (student_id, status),
  INDEX idx_enrol_batch_status (batch_id, status),
  INDEX idx_enrol_course (course_id),
  CONSTRAINT fk_enrol_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_enrol_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  CONSTRAINT fk_enrol_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE RESTRICT,
  CONSTRAINT fk_enrol_prev_batch FOREIGN KEY (transferred_from_batch_id) REFERENCES batches(id) ON DELETE SET NULL,
  CONSTRAINT fk_enrol_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. Student Profile History
CREATE TABLE IF NOT EXISTS student_profile_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  action VARCHAR(80) NOT NULL,
  summary VARCHAR(300) NOT NULL,
  changes_json JSON NULL,
  performed_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sph_student (student_id, created_at),
  CONSTRAINT fk_sph_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_sph_performed_by FOREIGN KEY (performed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed Core Coaching & Computer Courses (idempotent)
INSERT IGNORE INTO courses (code, name, category, duration, description, default_fee_amount, admission_fee_amount) VALUES
  ('CRS-C9', 'Class 9 Coaching', 'academic_coaching', '12 Months', 'Academic coaching for Class 9 (Mathematics, Science, Social Science, English)', 6000.00, 500.00),
  ('CRS-C10-BSEB', 'Class 10 Bihar Board', 'academic_coaching', '12 Months', 'Board exam focused coaching for Class 10 Bihar Board (BSEB)', 7200.00, 500.00),
  ('CRS-C10-CBSE', 'Class 10 CBSE', 'academic_coaching', '12 Months', 'Board exam focused coaching for Class 10 CBSE', 8400.00, 500.00),
  ('CRS-BCC', 'Basic Computer', 'computer_course', '3 Months', 'Fundamentals of computer, MS Office, Internet & typing', 2500.00, 300.00),
  ('CRS-DCA', 'DCA', 'computer_course', '6 Months', 'Diploma in Computer Applications', 4500.00, 500.00),
  ('CRS-ADCA', 'ADCA', 'computer_course', '12 Months', 'Advanced Diploma in Computer Applications', 8500.00, 500.00),
  ('CRS-TALLY', 'Tally with GST', 'professional_training', '4 Months', 'Practical accounting with TallyPrime and GST compliance', 4000.00, 400.00),
  ('CRS-EXCEL', 'Advanced Excel', 'professional_training', '2 Months', 'Formulas, Pivot Tables, Dashboards & Data Analysis', 3000.00, 300.00),
  ('CRS-WEB', 'Web Designing', 'professional_training', '4 Months', 'HTML, CSS, JavaScript, Responsive UI Design', 5500.00, 500.00);
