const bcrypt = require("bcrypt");
const db = require("../src/db");

function lireIdentifiantsInitiaux() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const motDePasse = process.env.ADMIN_PASSWORD_INITIAL;
  if (!email || !motDePasse) {
    throw new Error("ADMIN_EMAIL et ADMIN_PASSWORD_INITIAL doivent être définis dans .env.");
  }
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.endsWith("@example.com")
  ) {
    throw new Error("ADMIN_EMAIL doit être une adresse réelle, pas une valeur d'exemple.");
  }
  if (
    motDePasse.length < 16 ||
    motDePasse.length > 200 ||
    ["changercemotdepasse10", "changermotdepasse"].some((exemple) =>
      motDePasse.toLowerCase().includes(exemple),
    )
  ) {
    throw new Error("ADMIN_PASSWORD_INITIAL doit être un secret unique de 16 à 200 caractères.");
  }
  return { email, motDePasse };
}

async function seed() {
  const { email, motDePasse } = lireIdentifiantsInitiaux();
  const connexion = await db.getConnection();

  try {
    await connexion.beginTransaction();

    const hash = await bcrypt.hash(motDePasse, 12);
    await connexion.execute(
      `INSERT INTO admins (email, mot_de_passe_hash, mot_de_passe_a_changer)
       VALUES (?, ?, 1)
       ON DUPLICATE KEY UPDATE email = VALUES(email)`,
      [email, hash],
    );

    await connexion.commit();
    console.log("Initialisation du compte administrateur terminée.");
  } catch (erreur) {
    await connexion.rollback();
    throw erreur;
  } finally {
    connexion.release();
    await db.end();
  }
}

seed().catch((erreur) => {
  console.error("Erreur pendant l'initialisation :", erreur.message);
  process.exitCode = 1;
});
