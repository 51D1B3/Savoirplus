USE biblio;

SET @colonne_totp_secret = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'totp_secret'
);
SET @sql_colonne_totp_secret = IF(@colonne_totp_secret = 0,
  'ALTER TABLE admins ADD COLUMN totp_secret VARCHAR(255) NULL AFTER actif', 'SELECT 1');
PREPARE migration_colonne_totp_secret FROM @sql_colonne_totp_secret;
EXECUTE migration_colonne_totp_secret;
DEALLOCATE PREPARE migration_colonne_totp_secret;

SET @colonne_totp_pending_secret = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'totp_pending_secret'
);
SET @sql_colonne_totp_pending_secret = IF(@colonne_totp_pending_secret = 0,
  'ALTER TABLE admins ADD COLUMN totp_pending_secret VARCHAR(255) NULL AFTER totp_secret', 'SELECT 1');
PREPARE migration_colonne_totp_pending_secret FROM @sql_colonne_totp_pending_secret;
EXECUTE migration_colonne_totp_pending_secret;
DEALLOCATE PREPARE migration_colonne_totp_pending_secret;

SET @colonne_totp_active = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'totp_active'
);
SET @sql_colonne_totp_active = IF(@colonne_totp_active = 0,
  'ALTER TABLE admins ADD COLUMN totp_active TINYINT(1) NOT NULL DEFAULT 0 AFTER totp_pending_secret', 'SELECT 1');
PREPARE migration_colonne_totp_active FROM @sql_colonne_totp_active;
EXECUTE migration_colonne_totp_active;
DEALLOCATE PREPARE migration_colonne_totp_active;

SET @colonne_totp_last_counter = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'totp_last_counter'
);
SET @sql_colonne_totp_last_counter = IF(@colonne_totp_last_counter = 0,
  'ALTER TABLE admins ADD COLUMN totp_last_counter BIGINT UNSIGNED NULL AFTER totp_active', 'SELECT 1');
PREPARE migration_colonne_totp_last_counter FROM @sql_colonne_totp_last_counter;
EXECUTE migration_colonne_totp_last_counter;
DEALLOCATE PREPARE migration_colonne_totp_last_counter;
