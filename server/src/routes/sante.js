const express = require("express");
const db = require("../db");

const routeur = express.Router();

routeur.get("/sante", async (requete, reponse, suivante) => {
  try {
    await db.execute("SELECT 1");
    return reponse.json({ statut: "ok" });
  } catch (erreur) {
    return suivante(erreur);
  }
});

module.exports = routeur;

