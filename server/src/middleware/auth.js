const jwt = require("jsonwebtoken");
const { secretJwt } = require("../config");
const db = require("../db");

async function verifierJetonAdmin(requete, reponse, suivante) {
  const entete = requete.headers.authorization || "";
  const correspondance = /^Bearer\s+(.+)$/i.exec(entete);

  if (!correspondance) {
    return reponse.status(401).json({ erreur: "Connexion administrateur requise." });
  }

  let administrateur;
  try {
    administrateur = jwt.verify(correspondance[1], secretJwt(), {
      algorithms: ["HS256"],
    });
  } catch (erreur) {
    return reponse.status(401).json({ erreur: "Votre session a expiré. Reconnectez-vous." });
  }

  try {
    const [admins] = await db.execute(
      "SELECT mot_de_passe_a_changer, role, actif, totp_active FROM admins WHERE id = ? LIMIT 1",
      [Number(administrateur.sub)],
    );
    if (
      !admins[0] ||
      Number(admins[0].actif) !== 1 ||
      Boolean(admins[0].mot_de_passe_a_changer) !==
        Boolean(administrateur.changementInitialRequis)
    ) {
      return reponse.status(401).json({ erreur: "Votre session a expiré. Reconnectez-vous." });
    }
    if (
      admins[0].role === "administrateur" &&
      (Number(admins[0].totp_active) !== 1 || administrateur.doubleFacteurVerifie !== true)
    ) {
      return reponse.status(403).json({
        code: "TOTP_REQUIRED",
        erreur: "La double authentification doit être configurée avant d’accéder à l’administration.",
      });
    }
    requete.admin = { ...administrateur, role: admins[0].role };
    return suivante();
  } catch (erreur) {
    return suivante(erreur);
  }
}

module.exports = { verifierJetonAdmin };
