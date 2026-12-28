USE biblio;

CREATE TABLE IF NOT EXISTS suggestions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  message TEXT NOT NULL,
  lu TINYINT(1) NOT NULL DEFAULT 0,
  etoile TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_suggestions_lu_created (lu, created_at)
) ENGINE=InnoDB;

SET @colonne_etoile = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'suggestions'
    AND COLUMN_NAME = 'etoile'
);

SET @sql_colonne_etoile = IF(
  @colonne_etoile = 0,
  'ALTER TABLE suggestions ADD COLUMN etoile TINYINT(1) NOT NULL DEFAULT 0 AFTER lu',
  'SELECT 1'
);
PREPARE migration_colonne_etoile FROM @sql_colonne_etoile;
EXECUTE migration_colonne_etoile;
DEALLOCATE PREPARE migration_colonne_etoile;
