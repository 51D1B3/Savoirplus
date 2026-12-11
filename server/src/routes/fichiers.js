const express = require("express");
const fs = require("fs");
const path = require("path");
const db = require("../db");
const { pdfDir } = require("../config");

const routeur = express.Router();

const erreurFrancaise = (statut, message) => {
  const erreur = new Error(message);
  erreur.status = statut;
  return erreur;
};

const nomTelechargement = (nomFichier) =>
  String(nomFichier)
    .replace(/[\r\n"]/g, "")
    .replace(/[^\p{L}\p{N}._ -]/gu, "_");

routeur.get("/cours/:id/fichier", async (requete, reponse, suivante) => {
  let flux;

  try {
    const id = Number(requete.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw erreurFrancaise(400, "Identifiant de cours invalide.");
    }

    const [resultats] = await db.execute(
      `SELECT id, titre, fichier_uuid, fichier_nom, fichier_taille, publie
       FROM cours
       WHERE id = ?`,
      [id],
    );

    if (resultats.length === 0) {
      throw erreurFrancaise(404, "Ce cours est introuvable.");
    }

    const cours = resultats[0];
    if (cours.publie !== 1) {
      throw erreurFrancaise(404, "Ce cours n'est pas publié.");
    }

    const fichier = path.join(pdfDir, `${cours.fichier_uuid}.pdf`);
    const fichierReel = path.resolve(fichier);
    const dossierReel = path.resolve(pdfDir);

    if (!fichierReel.startsWith(`${dossierReel}${path.sep}`)) {
      throw erreurFrancaise(404, "Le fichier du cours est introuvable.");
    }

    let stat;
    try {
      stat = await fs.promises.stat(fichierReel);
    } catch (erreur) {
      if (erreur.code === "ENOENT") {
        throw erreurFrancaise(404, "Le fichier PDF est introuvable.");
      }
      throw erreur;
    }

    if (!stat.isFile()) {
      throw erreurFrancaise(404, "Le fichier PDF est introuvable.");
    }

    const taille = stat.size;
    const tete = requete.headers.range;
    const dlForce = requete.query.dl === "1";

    reponse.set({
      "Accept-Ranges": "bytes",
      "Content-Type": "application/pdf",
      "Content-Length": taille,
      "Cache-Control": "private, max-age=300",
    });

    const nom = nomTelechargement(cours.fichier_nom);
    if (dlForce) {
      reponse.set("Content-Disposition", `attachment; filename="${nom}"`);
    } else {
      reponse.set("Content-Disposition", `inline; filename="${nom}"`);
    }

    let debut = 0;
    let fin = taille - 1;

    if (tete) {
      const correspondance = /^bytes=(\d*)-(\d*)$/.exec(tete.trim());
      if (!correspondance) {
        reponse.set("Content-Range", `bytes */${taille}`);
        reponse.set("Content-Length", "0");
        reponse.status(416);
        return reponse.end();
      }

      if (correspondance[1] === "") {
        const dernier = Number(correspondance[2]);
        if (!Number.isInteger(dernier) || dernier <= 0) {
          reponse.set("Content-Range", `bytes */${taille}`);
          reponse.set("Content-Length", "0");
          reponse.status(416);
          return reponse.end();
        }
        debut = Math.max(taille - dernier, 0);
      } else {
        debut = Number(correspondance[1]);
        if (correspondance[2] !== "") {
          fin = Math.min(Number(correspondance[2]), fin);
        }
      }

      if (debut > fin || debut >= taille) {
        reponse.set("Content-Range", `bytes */${taille}`);
        reponse.set("Content-Length", "0");
        reponse.status(416);
        return reponse.end();
      }

      reponse.status(206);
      reponse.set("Content-Range", `bytes ${debut}-${fin}/${taille}`);
      reponse.set("Content-Length", fin - debut + 1);
    }

    if (dlForce && requete.method !== "HEAD") {
      await db.execute(
        "UPDATE cours SET nb_telechargements = nb_telechargements + 1 WHERE id = ?",
        [id],
      );
    }

    flux = fs.createReadStream(fichierReel, { start: debut, end: fin });
    flux.on("error", (erreurFlux) => {
      if (!reponse.headersSent) {
        suivante(erreurFlux);
      } else {
        reponse.destroy(erreurFlux);
      }
    });
    flux.pipe(reponse);
  } catch (erreur) {
    if (flux) {
      flux.destroy();
    }
    return suivante(erreur);
  }
});

module.exports = routeur;
