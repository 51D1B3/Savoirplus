const express = require("express");
const crypto = require("crypto");
const db = require("../db");

const routeur = express.Router();

routeur.get("/catalogue", async (requete, reponse, suivante) => {
  try {
    const [cours] = await db.execute(
      `SELECT c.id,
              c.titre,
              c.fichier_taille AS taille,
              c.updated_at AS date_mise_a_jour
       FROM cours c
       WHERE c.publie = 1
       ORDER BY c.updated_at DESC, c.titre ASC`,
    );

    const contenu = JSON.stringify(cours);
    const etag = `"${crypto.createHash("sha256").update(contenu).digest("hex")}"`;
    reponse.set("ETag", etag);
    reponse.set("Cache-Control", "no-cache");

    const etagsClient = String(requete.headers["if-none-match"] || "")
      .split(",")
      .map((valeur) =>
        valeur
          .trim()
          .replace(/^W\//, "")
          .replace(/^"(.+)"$/, "$1")
          .trim(),
      )
      .filter(Boolean);

    const etagNormalise = etag.replace(/^"(.+)"$/, "$1");
    if (etagsClient.includes(etagNormalise)) {
      return reponse.status(304).end();
    }

    return reponse.json(cours);
  } catch (erreur) {
    return suivante(erreur);
  }
});

module.exports = routeur;

