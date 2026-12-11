SET @colonne_initiale_presente = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'admins'
    AND COLUMN_NAME = 'mot_de_passe_a_changer'
);

SET @migration_admin = IF(
  @colonne_initiale_presente = 0,
  'ALTER TABLE admins ADD COLUMN mot_de_passe_a_changer TINYINT(1) NOT NULL DEFAULT 1',
  'SELECT 1'
);

PREPARE instruction_admin FROM @migration_admin;
EXECUTE instruction_admin;
DEALLOCATE PREPARE instruction_admin;
