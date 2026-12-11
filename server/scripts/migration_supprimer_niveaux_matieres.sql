SET @contrainte_niveau = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cours'
    AND CONSTRAINT_NAME = 'fk_cours_niveau'
);

SET @sql_niveau = IF(
  @contrainte_niveau > 0,
  'ALTER TABLE cours DROP FOREIGN KEY fk_cours_niveau',
  'SELECT 1'
);
PREPARE migration_niveau FROM @sql_niveau;
EXECUTE migration_niveau;
DEALLOCATE PREPARE migration_niveau;

SET @contrainte_matiere = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cours'
    AND CONSTRAINT_NAME = 'fk_cours_matiere'
);

SET @sql_matiere = IF(
  @contrainte_matiere > 0,
  'ALTER TABLE cours DROP FOREIGN KEY fk_cours_matiere',
  'SELECT 1'
);
PREPARE migration_matiere FROM @sql_matiere;
EXECUTE migration_matiere;
DEALLOCATE PREPARE migration_matiere;

SET @colonne_niveau = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cours'
    AND COLUMN_NAME = 'niveau_id'
);

SET @sql_colonne_niveau = IF(
  @colonne_niveau > 0,
  'ALTER TABLE cours DROP COLUMN niveau_id',
  'SELECT 1'
);
PREPARE migration_colonne_niveau FROM @sql_colonne_niveau;
EXECUTE migration_colonne_niveau;
DEALLOCATE PREPARE migration_colonne_niveau;

SET @colonne_matiere = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cours'
    AND COLUMN_NAME = 'matiere_id'
);

SET @sql_colonne_matiere = IF(
  @colonne_matiere > 0,
  'ALTER TABLE cours DROP COLUMN matiere_id',
  'SELECT 1'
);
PREPARE migration_colonne_matiere FROM @sql_colonne_matiere;
EXECUTE migration_colonne_matiere;
DEALLOCATE PREPARE migration_colonne_matiere;

DROP TABLE IF EXISTS niveaux, matieres;
