const path = require("path");

require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const valeurObligatoire = (nom) => {
  const valeur = process.env[nom];
  if (!valeur) {
    throw new Error(`La variable d'environnement ${nom} est obligatoire.`);
  }
  return valeur;
};

const secretJwt = () => {
  const secret = valeurObligatoire("JWT_SECRET");
  if (
    secret.length < 32 ||
    secret === "remplacer_par_une_cle_aleatoire_de_64_caracteres_minimum_1234567890"
  ) {
    throw new Error("JWT_SECRET doit contenir au moins 32 caractères aléatoires.");
  }
  return secret;
};

const motDePasseDb = valeurObligatoire("DB_PASSWORD");
if (motDePasseDb === "changer_ce_mot_de_passe") {
  throw new Error("Remplacez le mot de passe MySQL d'exemple dans .env.");
}

module.exports = {
  valeurObligatoire,
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || "127.0.0.1",
  pdfDir: process.env.PDF_DIR || path.resolve("pdf"),
  secretJwt,
  db: {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: valeurObligatoire("DB_USER"),
    password: motDePasseDb,
    database: valeurObligatoire("DB_NAME"),
    charset: "utf8mb4",
  },
};

