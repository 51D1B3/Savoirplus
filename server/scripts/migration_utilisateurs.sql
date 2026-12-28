USE biblio;

SET @colonne_nom = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'nom'
);
SET @sql_colonne_nom = IF(@colonne_nom = 0,
  'ALTER TABLE admins ADD COLUMN nom VARCHAR(100) NULL AFTER id', 'SELECT 1');
PREPARE migration_colonne_nom FROM @sql_colonne_nom;
EXECUTE migration_colonne_nom;
DEALLOCATE PREPARE migration_colonne_nom;

SET @colonne_prenom = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'prenom'
);
SET @sql_colonne_prenom = IF(@colonne_prenom = 0,
  'ALTER TABLE admins ADD COLUMN prenom VARCHAR(100) NULL AFTER nom', 'SELECT 1');
PREPARE migration_colonne_prenom FROM @sql_colonne_prenom;
EXECUTE migration_colonne_prenom;
DEALLOCATE PREPARE migration_colonne_prenom;

SET @colonne_code = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'code_utilisateur'
);
SET @sql_colonne_code = IF(@colonne_code = 0,
  'ALTER TABLE admins ADD COLUMN code_utilisateur CHAR(6) NULL AFTER prenom', 'SELECT 1');
PREPARE migration_colonne_code FROM @sql_colonne_code;
EXECUTE migration_colonne_code;
DEALLOCATE PREPARE migration_colonne_code;

SET @colonne_role = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'role'
);
SET @sql_colonne_role = IF(@colonne_role = 0,
  'ALTER TABLE admins ADD COLUMN role VARCHAR(24) NOT NULL DEFAULT ''administrateur'' AFTER mot_de_passe_a_changer', 'SELECT 1');
PREPARE migration_colonne_role FROM @sql_colonne_role;
EXECUTE migration_colonne_role;
DEALLOCATE PREPARE migration_colonne_role;

SET @colonne_actif = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'actif'
);
SET @sql_colonne_actif = IF(@colonne_actif = 0,
  'ALTER TABLE admins ADD COLUMN actif TINYINT(1) NOT NULL DEFAULT 1 AFTER role', 'SELECT 1');
PREPARE migration_colonne_actif FROM @sql_colonne_actif;
EXECUTE migration_colonne_actif;
DEALLOCATE PREPARE migration_colonne_actif;

SET @index_code = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND INDEX_NAME = 'uq_admins_code_utilisateur'
);
SET @sql_index_code = IF(@index_code = 0,
  'ALTER TABLE admins ADD UNIQUE INDEX uq_admins_code_utilisateur (code_utilisateur)', 'SELECT 1');
PREPARE migration_index_code FROM @sql_index_code;
EXECUTE migration_index_code;
DEALLOCATE PREPARE migration_index_code;

SET @index_role_actif = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND INDEX_NAME = 'idx_admins_role_actif'
);
SET @sql_index_role_actif = IF(@index_role_actif = 0,
  'ALTER TABLE admins ADD INDEX idx_admins_role_actif (role, actif)', 'SELECT 1');
PREPARE migration_index_role_actif FROM @sql_index_role_actif;
EXECUTE migration_index_role_actif;
DEALLOCATE PREPARE migration_index_role_actif;

CREATE TABLE IF NOT EXISTS codes_utilisateurs (
  code CHAR(6) PRIMARY KEY,
  cree_le TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
