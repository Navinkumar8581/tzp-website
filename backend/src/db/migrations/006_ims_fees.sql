-- Tech Zen पाठशाला (TZP) — IMS Phase 3C: Fee & Installment Management
-- Additive migration: reuses students, courses, batches, enrolments, users, audit_logs.

-- 1. Fee Structures (course-wise and optional batch-wise)
CREATE TABLE IF NOT EXISTS fee_structures (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id INT UNSIGNED NOT NULL,
  batch_id INT UNSIGNED NULL,
  name VARCHAR(160) NOT NULL,
  admission_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  monthly_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  total_course_fee DECIMAL(10,2) NOT NULL,
  installment_count TINYINT UNSIGNED NOT NULL DEFAULT 1,
  late_fee_per_day DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  grace_days TINYINT UNSIGNED NOT NULL DEFAULT 5,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_fs_course_active (course_id, is_active),
  INDEX idx_fs_batch (batch_id),
  CONSTRAINT fk_fs_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  CONSTRAINT fk_fs_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
  CONSTRAINT fk_fs_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Student Fee Accounts (linked 1-to-1 with an enrolment)
CREATE TABLE IF NOT EXISTS student_fee_accounts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  enrolment_id INT UNSIGNED NOT NULL UNIQUE,
  course_id INT UNSIGNED NOT NULL,
  batch_id INT UNSIGNED NOT NULL,
  fee_structure_id INT UNSIGNED NULL,
  gross_fee DECIMAL(10,2) NOT NULL,
  concession_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  late_fee_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  net_payable DECIMAL(10,2) NOT NULL,
  total_paid DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  advance_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  remaining_balance DECIMAL(10,2) NOT NULL,
  status ENUM('Pending', 'Partial', 'Paid', 'Overdue') NOT NULL DEFAULT 'Pending',
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sfa_student (student_id, status),
  INDEX idx_sfa_course (course_id, status),
  INDEX idx_sfa_batch (batch_id, status),
  CONSTRAINT fk_sfa_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_sfa_enrolment FOREIGN KEY (enrolment_id) REFERENCES enrolments(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sfa_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sfa_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sfa_structure FOREIGN KEY (fee_structure_id) REFERENCES fee_structures(id) ON DELETE SET NULL,
  CONSTRAINT fk_sfa_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Fee Installments
CREATE TABLE IF NOT EXISTS fee_installments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fee_account_id BIGINT UNSIGNED NOT NULL,
  installment_number SMALLINT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL,
  due_date DATE NOT NULL,
  amount_due DECIMAL(10,2) NOT NULL,
  amount_paid DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  status ENUM('Pending', 'Partial', 'Paid', 'Overdue', 'Waived') NOT NULL DEFAULT 'Pending',
  notes VARCHAR(255) NULL,
  updated_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_acc_installment_no (fee_account_id, installment_number),
  INDEX idx_fi_due_status (due_date, status),
  CONSTRAINT fk_fi_account FOREIGN KEY (fee_account_id) REFERENCES student_fee_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_fi_updated_by FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Fee Concessions & Scholarships
CREATE TABLE IF NOT EXISTS fee_concessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fee_account_id BIGINT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  concession_type ENUM('fixed', 'percentage', 'scholarship', 'special') NOT NULL,
  value_input DECIMAL(10,2) NOT NULL,
  calculated_amount DECIMAL(10,2) NOT NULL,
  reason VARCHAR(300) NOT NULL,
  approved_by INT UNSIGNED NOT NULL,
  approved_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_fc_account (fee_account_id),
  CONSTRAINT fk_fc_account FOREIGN KEY (fee_account_id) REFERENCES student_fee_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_fc_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_fc_approved_by FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Fee Payments (Offline collection records)
CREATE TABLE IF NOT EXISTS fee_payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fee_account_id BIGINT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  installment_id BIGINT UNSIGNED NULL,
  amount DECIMAL(10,2) NOT NULL,
  payment_method ENUM('Cash', 'UPI', 'Bank Transfer', 'Other') NOT NULL DEFAULT 'Cash',
  transaction_ref VARCHAR(120) NULL,
  payment_date DATE NOT NULL,
  is_advance TINYINT(1) NOT NULL DEFAULT 0,
  remarks VARCHAR(300) NULL,
  status ENUM('Completed', 'Cancelled') NOT NULL DEFAULT 'Completed',
  collected_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_fp_account (fee_account_id, status),
  INDEX idx_fp_date_method (payment_date, payment_method, status),
  INDEX idx_fp_student (student_id, payment_date),
  CONSTRAINT fk_fp_account FOREIGN KEY (fee_account_id) REFERENCES student_fee_accounts(id) ON DELETE RESTRICT,
  CONSTRAINT fk_fp_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
  CONSTRAINT fk_fp_installment FOREIGN KEY (installment_id) REFERENCES fee_installments(id) ON DELETE SET NULL,
  CONSTRAINT fk_fp_collected_by FOREIGN KEY (collected_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Fee Receipts (Immutable issued receipts — cancellations update status/reason only, never overwrite amounts!)
CREATE TABLE IF NOT EXISTS fee_receipts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  receipt_number VARCHAR(50) NOT NULL UNIQUE,
  payment_id BIGINT UNSIGNED NOT NULL UNIQUE,
  fee_account_id BIGINT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  amount_received DECIMAL(10,2) NOT NULL,
  previous_balance DECIMAL(10,2) NOT NULL,
  remaining_balance DECIMAL(10,2) NOT NULL,
  payment_method ENUM('Cash', 'UPI', 'Bank Transfer', 'Other') NOT NULL,
  payment_date DATE NOT NULL,
  status ENUM('Issued', 'Cancelled') NOT NULL DEFAULT 'Issued',
  cancelled_reason VARCHAR(300) NULL,
  cancelled_by INT UNSIGNED NULL,
  cancelled_at DATETIME NULL,
  issued_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_fr_student (student_id, payment_date),
  INDEX idx_fr_status (status, payment_date),
  CONSTRAINT fk_fr_payment FOREIGN KEY (payment_id) REFERENCES fee_payments(id) ON DELETE RESTRICT,
  CONSTRAINT fk_fr_account FOREIGN KEY (fee_account_id) REFERENCES student_fee_accounts(id) ON DELETE RESTRICT,
  CONSTRAINT fk_fr_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
  CONSTRAINT fk_fr_issued_by FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_fr_cancelled_by FOREIGN KEY (cancelled_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Fee Refunds
CREATE TABLE IF NOT EXISTS fee_refunds (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  refund_reference VARCHAR(50) NOT NULL UNIQUE,
  receipt_id BIGINT UNSIGNED NOT NULL,
  payment_id BIGINT UNSIGNED NOT NULL,
  fee_account_id BIGINT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  refund_amount DECIMAL(10,2) NOT NULL,
  refund_method ENUM('Cash', 'UPI', 'Bank Transfer', 'Other') NOT NULL DEFAULT 'Cash',
  reason VARCHAR(300) NOT NULL,
  refund_date DATE NOT NULL,
  processed_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_frf_student (student_id, refund_date),
  CONSTRAINT fk_frf_receipt FOREIGN KEY (receipt_id) REFERENCES fee_receipts(id) ON DELETE RESTRICT,
  CONSTRAINT fk_frf_payment FOREIGN KEY (payment_id) REFERENCES fee_payments(id) ON DELETE RESTRICT,
  CONSTRAINT fk_frf_account FOREIGN KEY (fee_account_id) REFERENCES student_fee_accounts(id) ON DELETE RESTRICT,
  CONSTRAINT fk_frf_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
  CONSTRAINT fk_frf_processed_by FOREIGN KEY (processed_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Fee Adjustments (Audit trail for installment edits, late fees, reversals)
CREATE TABLE IF NOT EXISTS fee_adjustments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fee_account_id BIGINT UNSIGNED NOT NULL,
  adjustment_type ENUM('late_fee', 'waiver', 'installment_edit', 'cancellation_reversal', 'manual_adjustment') NOT NULL,
  amount_delta DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  description VARCHAR(320) NOT NULL,
  performed_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_fa_account (fee_account_id, created_at),
  CONSTRAINT fk_fa_account FOREIGN KEY (fee_account_id) REFERENCES student_fee_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_fa_user FOREIGN KEY (performed_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
