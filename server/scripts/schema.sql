CREATE DATABASE IF NOT EXISTS biblio
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE biblio;

CREATE TABLE IF NOT EXISTS cours (
  id INT AUTO_INCREMENT PRIMARY KEY,
  titre VARCHAR(255) NOT NULL,
  fichier_uuid CHAR(36) NOT NULL UNIQUE,
  fichier_nom VARCHAR(255) NOT NULL,
  fichier_taille BIGINT NOT NULL,
  nb_telechargements INT NOT NULL DEFAULT 0,
  publie TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_publie (publie),
  INDEX idx_updated (updated_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nom VARCHAR(100) NULL,
  prenom VARCHAR(100) NULL,
  code_utilisateur CHAR(6) NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  mot_de_passe_hash VARCHAR(255) NOT NULL,
  mot_de_passe_a_changer TINYINT(1) NOT NULL DEFAULT 1,
  role VARCHAR(24) NOT NULL DEFAULT 'administrateur',
  actif TINYINT(1) NOT NULL DEFAULT 1,
  totp_secret VARCHAR(255) NULL,
  totp_pending_secret VARCHAR(255) NULL,
  totp_active TINYINT(1) NOT NULL DEFAULT 0,
  totp_last_counter BIGINT UNSIGNED NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE INDEX uq_admins_code_utilisateur (code_utilisateur),
  INDEX idx_admins_role_actif (role, actif)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS codes_utilisateurs (
  code CHAR(6) PRIMARY KEY,
  cree_le TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS suggestions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  message TEXT NOT NULL,
  lu TINYINT(1) NOT NULL DEFAULT 0,
  etoile TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_suggestions_lu_created (lu, created_at)
) ENGINE=InnoDB;

