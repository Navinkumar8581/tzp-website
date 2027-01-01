-- Additive enhancements for TZP IMS (Authorized Signature + Scheduled & Targeted Announcements)

ALTER TABLE contact_settings
  ADD COLUMN authorized_signature_name VARCHAR(120) NULL,
  ADD COLUMN authorized_signature_url TEXT NULL;

ALTER TABLE announcements
  ADD COLUMN target_audience ENUM('ALL', 'PUBLIC', 'PARENT', 'STUDENT', 'TEACHER') NOT NULL DEFAULT 'ALL',
  ADD COLUMN starts_at DATETIME NULL,
  ADD COLUMN ends_at DATETIME NULL;
