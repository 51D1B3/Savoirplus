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
      "SELECT mot_de_passe_a_changer FROM admins WHERE id = ? LIMIT 1",
      [Number(administrateur.sub)],
    );
    if (
      !admins[0] ||
      Boolean(admins[0].mot_de_passe_a_changer) !==
        Boolean(administrateur.changementInitialRequis)
    ) {
      return reponse.status(401).json({ erreur: "Votre session a expiré. Reconnectez-vous." });
    }
    requete.admin = administrateur;
    return suivante();
  } catch (erreur) {
    return suivante(erreur);
  }
}

module.exports = { verifierJetonAdmin };
