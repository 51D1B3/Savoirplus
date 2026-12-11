USE biblio;

SET @colonne_description = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cours'
    AND COLUMN_NAME = 'description'
);

SET @sql_colonne_description = IF(
  @colonne_description > 0,
  'ALTER TABLE cours DROP COLUMN description',
  'SELECT 1'
);
PREPARE migration_colonne_description FROM @sql_colonne_description;
EXECUTE migration_colonne_description;
DEALLOCATE PREPARE migration_colonne_description;

SET @colonne_auteur = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cours'
    AND COLUMN_NAME = 'auteur'
);

SET @sql_colonne_auteur = IF(
  @colonne_auteur > 0,
  'ALTER TABLE cours DROP COLUMN auteur',
  'SELECT 1'
);
PREPARE migration_colonne_auteur FROM @sql_colonne_auteur;
EXECUTE migration_colonne_auteur;
DEALLOCATE PREPARE migration_colonne_auteur;
