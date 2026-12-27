# MySQL Backup & Restore Procedure

## 1. Local XAMPP Backup (Windows)
```powershell
$date = Get-Date -Format "yyyy-MM-dd_HHmm"
& "C:\xampp\mysql\bin\mysqldump.exe" -u root --routines --triggers --single-transaction tech_zen_pathshala > "tzp-backup-$date.sql"
```

## 2. Production Backup (Linux / Managed MySQL)
```bash
mysqldump -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p \
  --single-transaction --routines --triggers --set-gtid-purged=OFF \
  "$DB_NAME" | gzip > "tzp-backup-$(date +%F_%H%M).sql.gz"
```

## 3. Restore Test (Always test on a staging/temporary DB first!)
```bash
# Create temp DB
mysql -u root -e "CREATE DATABASE tzp_restore_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
# Restore dump
mysql -u root tzp_restore_test < tzp-backup-YYYY-MM-DD_HHMM.sql
# Verify row counts
mysql -u root tzp_restore_test -e "SHOW TABLES; SELECT COUNT(*) FROM admissions; SELECT COUNT(*) FROM computer_courses;"
```

## 4. Retention Recommendation
- Daily automated backup (last 7–14 days)
- Weekly off-site backup copy (last 4–8 weeks)
- Store encrypted backup archives outside the Git repository and web root.
