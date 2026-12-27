-- Tech Zen पाठशाला (TZP) — Initial Normalized Relational Schema
-- MySQL 8.0+ / MariaDB 10.4+ (XAMPP Compatible)
-- Engine: InnoDB | Charset: utf8mb4 (Supports Hindi Devanagari text natively)

CREATE TABLE IF NOT EXISTS schema_migrations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  filename VARCHAR(255) NOT NULL UNIQUE,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1. Admins (Privileged Admin-only accounts — NO teacher/student/parent roles)
CREATE TABLE IF NOT EXISTS admins (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin') NOT NULL DEFAULT 'admin',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Media Assets (Backblaze B2 / Local Dev metadata ONLY — NO binary blobs in MySQL!)
CREATE TABLE IF NOT EXISTS media_assets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  storage_provider ENUM('b2', 'local') NOT NULL DEFAULT 'local',
  bucket_name VARCHAR(191) NULL,
  object_key VARCHAR(512) NOT NULL UNIQUE,
  original_filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_extension VARCHAR(20) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  visibility ENUM('public', 'private') NOT NULL DEFAULT 'public',
  category ENUM('logo', 'hero', 'course', 'coaching', 'gallery', 'library', 'other') NOT NULL DEFAULT 'other',
  public_url VARCHAR(1024) NULL,
  checksum_sha256 CHAR(64) NULL,
  uploaded_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_media_category (category),
  INDEX idx_media_provider (storage_provider),
  CONSTRAINT fk_media_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Computer Courses (Strictly separate from Coaching Classes)
CREATE TABLE IF NOT EXISTS computer_courses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  slug VARCHAR(191) NOT NULL UNIQUE,
  category VARCHAR(100) NOT NULL DEFAULT 'Computer Technology',
  short_description VARCHAR(500) NOT NULL,
  detailed_description TEXT NOT NULL,
  duration VARCHAR(100) NULL,
  eligibility VARCHAR(200) NULL,
  fee_display VARCHAR(100) NULL,
  fee_visible TINYINT(1) NOT NULL DEFAULT 0,
  syllabus_json JSON NULL,
  highlights_json JSON NULL,
  image_asset_id INT UNSIGNED NULL,
  image_url VARCHAR(1024) NULL,
  display_order INT NOT NULL DEFAULT 0,
  status ENUM('draft', 'published') NOT NULL DEFAULT 'published',
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_courses_status_order (status, display_order),
  INDEX idx_courses_featured (is_featured, status),
  CONSTRAINT fk_course_image_asset FOREIGN KEY (image_asset_id) REFERENCES media_assets(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Coaching Classes (Strictly separate from Computer Courses)
CREATE TABLE IF NOT EXISTS coaching_classes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  slug VARCHAR(191) NOT NULL UNIQUE,
  track ENUM('pre_foundation', 'foundation', 'olympiad', 'other') NOT NULL DEFAULT 'foundation',
  class_range VARCHAR(80) NOT NULL,
  boards_json JSON NOT NULL,
  short_description VARCHAR(500) NOT NULL,
  detailed_description TEXT NULL,
  highlights_json JSON NULL,
  image_asset_id INT UNSIGNED NULL,
  image_url VARCHAR(1024) NULL,
  display_order INT NOT NULL DEFAULT 0,
  status ENUM('draft', 'published') NOT NULL DEFAULT 'published',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_coaching_track_status (track, status, display_order),
  CONSTRAINT fk_coaching_image_asset FOREIGN KEY (image_asset_id) REFERENCES media_assets(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Coaching Subjects (Editable per coaching class)
CREATE TABLE IF NOT EXISTS coaching_subjects (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  coaching_class_id INT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_coaching_subjects_class (coaching_class_id, display_order),
  CONSTRAINT fk_subject_coaching_class FOREIGN KEY (coaching_class_id) REFERENCES coaching_classes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Gallery Items
CREATE TABLE IF NOT EXISTS gallery_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  caption TEXT NULL,
  category ENUM('Institute', 'Classroom', 'Computer Lab', 'Students', 'Events', 'Achievements') NOT NULL,
  media_asset_id INT UNSIGNED NOT NULL,
  alt_text VARCHAR(255) NOT NULL,
  media_type ENUM('image', 'video') NOT NULL DEFAULT 'image',
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_gallery_cat_status (category, status, sort_order),
  CONSTRAINT fk_gallery_media_asset FOREIGN KEY (media_asset_id) REFERENCES media_assets(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Library Classes (Supports both School Notes & Computer Learning tracks)
CREATE TABLE IF NOT EXISTS library_classes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  track ENUM('school', 'computer') NOT NULL,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(191) NOT NULL UNIQUE,
  description VARCHAR(400) NULL,
  display_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_lib_classes_track (track, is_active, display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Library Subjects (For School Notes; Computer Learning can use a default module/subject or optional subject)
CREATE TABLE IF NOT EXISTS library_subjects (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  library_class_id INT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(191) NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_lib_subject_class_slug (library_class_id, slug),
  INDEX idx_lib_subjects_class (library_class_id, is_active, display_order),
  CONSTRAINT fk_lib_subject_class FOREIGN KEY (library_class_id) REFERENCES library_classes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Library Chapters
CREATE TABLE IF NOT EXISTS library_chapters (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  library_class_id INT UNSIGNED NOT NULL,
  library_subject_id INT UNSIGNED NULL,
  title VARCHAR(200) NOT NULL,
  chapter_number INT NULL,
  display_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_lib_chapters_lookup (library_class_id, library_subject_id, is_active, display_order),
  CONSTRAINT fk_lib_chapter_class FOREIGN KEY (library_class_id) REFERENCES library_classes(id) ON DELETE CASCADE,
  CONSTRAINT fk_lib_chapter_subject FOREIGN KEY (library_subject_id) REFERENCES library_subjects(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Library Resources (Public PDF/PPT/PPTX notes — NO student login required!)
CREATE TABLE IF NOT EXISTS library_resources (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(220) NOT NULL,
  description TEXT NULL,
  track ENUM('school', 'computer') NOT NULL,
  library_class_id INT UNSIGNED NOT NULL,
  library_subject_id INT UNSIGNED NULL,
  library_chapter_id INT UNSIGNED NULL,
  media_asset_id INT UNSIGNED NOT NULL,
  file_type ENUM('PDF', 'PPT', 'PPTX') NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  download_count INT UNSIGNED NOT NULL DEFAULT 0,
  published_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_lib_res_public (status, track, library_class_id, library_subject_id, library_chapter_id),
  CONSTRAINT fk_lib_res_class FOREIGN KEY (library_class_id) REFERENCES library_classes(id) ON DELETE RESTRICT,
  CONSTRAINT fk_lib_res_subject FOREIGN KEY (library_subject_id) REFERENCES library_subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_lib_res_chapter FOREIGN KEY (library_chapter_id) REFERENCES library_chapters(id) ON DELETE SET NULL,
  CONSTRAINT fk_lib_res_asset FOREIGN KEY (media_asset_id) REFERENCES media_assets(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Admissions (Private Admin-only applicant records — NEVER exposed on public GET!)
CREATE TABLE IF NOT EXISTS admissions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_number VARCHAR(40) NOT NULL UNIQUE,
  student_full_name VARCHAR(160) NOT NULL,
  date_of_birth DATE NULL,
  gender ENUM('Male', 'Female', 'Other', 'Prefer not to say') NULL,
  student_mobile VARCHAR(20) NOT NULL,
  whatsapp_number VARCHAR(20) NULL,
  email VARCHAR(191) NULL,
  father_guardian_name VARCHAR(160) NOT NULL,
  mother_name VARCHAR(160) NULL,
  parent_mobile VARCHAR(20) NOT NULL,
  full_address TEXT NOT NULL,
  previous_qualification VARCHAR(160) NULL,
  school_or_board_name VARCHAR(180) NULL,
  admission_category ENUM('computer_course', 'coaching_class') NOT NULL,
  selected_program_id INT UNSIGNED NULL,
  selected_program_name VARCHAR(180) NOT NULL,
  board_selection ENUM('CBSE', 'Bihar Board', 'Not applicable') NOT NULL DEFAULT 'Not applicable',
  additional_message TEXT NULL,
  consent_accepted TINYINT(1) NOT NULL DEFAULT 1,
  consent_at DATETIME NOT NULL,
  status ENUM('New', 'Contacted', 'Under Review', 'Approved', 'Rejected') NOT NULL DEFAULT 'New',
  admin_notes TEXT NULL,
  submission_fingerprint CHAR(64) NULL,
  source_ip_hash CHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_admissions_status_created (status, created_at),
  INDEX idx_admissions_category (admission_category),
  INDEX idx_admissions_fingerprint (submission_fingerprint, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Website Content (Admin-editable CMS blocks + Hero/Logo + Achievements)
CREATE TABLE IF NOT EXISTS website_content (
  content_key VARCHAR(120) PRIMARY KEY,
  content_value TEXT NULL,
  content_json JSON NULL,
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_content_updated_by FOREIGN KEY (updated_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Contact Settings (Single-row official institute details)
CREATE TABLE IF NOT EXISTS contact_settings (
  id TINYINT UNSIGNED PRIMARY KEY,
  institute_name VARCHAR(160) NOT NULL,
  short_name VARCHAR(40) NOT NULL,
  director_name VARCHAR(120) NOT NULL,
  institute_type VARCHAR(180) NOT NULL,
  phone_number VARCHAR(30) NOT NULL,
  whatsapp_number VARCHAR(30) NOT NULL,
  email VARCHAR(191) NOT NULL,
  address TEXT NOT NULL,
  google_maps_link VARCHAR(512) NOT NULL,
  google_maps_embed_url VARCHAR(1024) NULL,
  social_links_json JSON NULL,
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_contact_updated_by FOREIGN KEY (updated_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. Announcements (Notice strip / updates managed by Admin)
CREATE TABLE IF NOT EXISTS announcements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(220) NOT NULL,
  message TEXT NULL,
  link_url VARCHAR(512) NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  display_order INT NOT NULL DEFAULT 0,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_announcements_active (is_published, display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Activity Logs (Admin Audit Trail)
CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  admin_id INT UNSIGNED NULL,
  admin_email VARCHAR(191) NULL,
  action VARCHAR(120) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(80) NULL,
  outcome ENUM('success', 'failure') NOT NULL DEFAULT 'success',
  details_json JSON NULL,
  ip_address VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_activity_created (created_at),
  INDEX idx_activity_action (action, entity_type),
  CONSTRAINT fk_activity_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
