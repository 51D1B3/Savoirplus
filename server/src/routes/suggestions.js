const express = require("express");
const db = require("../db");
const { limiteSuggestions } = require("../middleware/limites");

const routeur = express.Router();
const longueurMaximale = 2000;

routeur.post("/suggestions", limiteSuggestions, async (requete, reponse, suivante) => {
  try {
    const message = requete.body?.message;
    if (typeof message !== "string") {
      return reponse.status(400).json({ erreur: "Saisissez une suggestion." });
    }

    const contenu = message.trim();
    if (!contenu) {
      return reponse.status(400).json({ erreur: "Saisissez une suggestion." });
    }
    if (contenu.length > longueurMaximale) {
      return reponse.status(400).json({ erreur: "La suggestion ne peut pas dépasser 2 000 caractères." });
    }

    const [resultat] = await db.execute(
      "INSERT INTO suggestions (message) VALUES (?)",
      [contenu],
    );
    return reponse.status(201).json({
      id: resultat.insertId,
      message: "Votre suggestion a été envoyée.",
    });
  } catch (erreur) {
    return suivante(erreur);
  }
});

module.exports = routeur;
