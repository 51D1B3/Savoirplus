const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const db = require("../db");
const { pdfDir, secretJwt } = require("../config");
const { verifierJetonAdmin } = require("../middleware/auth");

const routeur = express.Router();
const dossierTemporaire = path.join(pdfDir, ".tmp");
fs.mkdirSync(dossierTemporaire, { recursive: true });

const televersement = multer({
  storage: multer.diskStorage({
    destination: dossierTemporaire,
    filename: (requete, fichier, callback) => callback(null, `${crypto.randomUUID()}.upload`),
  }),
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
});

const erreurFrancaise = (statut, message) => {
  const erreur = new Error(message);
  erreur.status = statut;
  return erreur;
};

const idValide = (valeur) => {
  const id = Number(valeur);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const texte = (valeur, nom, maximum, obligatoire = true) => {
  if (valeur === undefined || valeur === null) {
    if (!obligatoire) return null;
    throw erreurFrancaise(400, `Le champ « ${nom} » est obligatoire.`);
  }
  if (typeof valeur !== "string") {
    throw erreurFrancaise(400, `Le champ « ${nom} » est invalide.`);
  }
  const resultat = valeur.trim();
  if ((!resultat && obligatoire) || resultat.length > maximum) {
    throw erreurFrancaise(400, `Le champ « ${nom} » est invalide ou trop long.`);
  }
  return resultat || null;
};

const motDePasseValide = (valeur, nom) => {
  if (typeof valeur !== "string" || valeur.length === 0 || valeur.length > 200) {
    throw erreurFrancaise(400, `Le champ « ${nom} » est invalide.`);
  }
  return valeur;
};

const validerPdf = async (fichier) => {
  if (!fichier) {
    throw erreurFrancaise(400, "Veuillez sélectionner un fichier PDF.");
  }

  if (
    fichier.mimetype !== "application/pdf" ||
    !/\.pdf$/i.test(fichier.originalname || "")
  ) {
    throw erreurFrancaise(400, "Le fichier doit être un document PDF.");
  }

  const handle = await fs.promises.open(fichier.path, "r");
  try {
    const signature = Buffer.alloc(5);
    const { bytesRead } = await handle.read(signature, 0, signature.length, 0);
    if (bytesRead !== 5 || signature.toString("ascii") !== "%PDF-") {
      throw erreurFrancaise(400, "Le fichier sélectionné n'est pas un PDF valide.");
    }
  } finally {
    await handle.close();
  }
};

const nettoyerFichierTemporaire = async (fichier) => {
  if (!fichier?.path) return;
  await fs.promises.rm(fichier.path, { force: true });
};

const enregistrerPdf = async (fichier) => {
  await validerPdf(fichier);
  const uuid = crypto.randomUUID();
  const cheminFinal = path.join(pdfDir, `${uuid}.pdf`);
  const nomOriginal = path.basename(fichier.originalname).replace(/[\\/\r\n"]/g, "_");
  const nomLisible = nomOriginal.slice(0, 250).replace(/[^\p{L}\p{N}._ -]/gu, "_");
  await fs.promises.rename(fichier.path, cheminFinal);
  fichier.path = null;
  return {
    uuid,
    chemin: cheminFinal,
    nom: nomLisible.toLowerCase().endsWith(".pdf") ? nomLisible : `${nomLisible}.pdf`,
    taille: fichier.size,
  };
};

const supprimerFichierPdf = async (uuid) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid)) {
    return;
  }
  await fs.promises.rm(path.join(pdfDir, `${uuid}.pdf`), { force: true });
};

const avecTeleversement = (gestionnaire) => (requete, reponse, suivante) => {
  televersement.single("fichier")(requete, reponse, (erreur) => {
    if (erreur) return suivante(erreur);
    return gestionnaire(requete, reponse, suivante);
  });
};

const gererErreurRoute = (gestionnaire) => async (requete, reponse, suivante) => {
  try {
    await gestionnaire(requete, reponse);
  } catch (erreur) {
    return suivante(erreur);
  }
};

routeur.post(
  "/connexion",
  gererErreurRoute(async (requete, reponse) => {
    const email = texte(requete.body?.email, "e-mail", 190).toLowerCase();
    const motDePasse = motDePasseValide(requete.body?.motDePasse, "mot de passe");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw erreurFrancaise(400, "Adresse e-mail ou mot de passe invalide.");
    }

    const [admins] = await db.execute(
      `SELECT id, email, mot_de_passe_hash, mot_de_passe_a_changer
       FROM admins WHERE email = ? LIMIT 1`,
      [email],
    );
    const admin = admins[0];
    const valide = admin
      ? await bcrypt.compare(motDePasse, admin.mot_de_passe_hash)
      : await bcrypt.compare(
          motDePasse,
          "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy",
        );

    if (!admin || !valide) {
      throw erreurFrancaise(401, "Adresse e-mail ou mot de passe incorrect.");
    }

    const jeton = jwt.sign(
      {
        sub: String(admin.id),
        email: admin.email,
        changementInitialRequis: Boolean(admin.mot_de_passe_a_changer),
      },
      secretJwt(),
      { algorithm: "HS256", expiresIn: "2h" },
    );
    return reponse.json({
      jeton,
      administrateur: {
        id: admin.id,
        email: admin.email,
        changementInitialRequis: Boolean(admin.mot_de_passe_a_changer),
      },
    });
  }),
);

routeur.use(verifierJetonAdmin);
routeur.use((requete, reponse, suivante) => {
  if (requete.admin.changementInitialRequis && requete.path !== "/mot-de-passe") {
    return reponse.status(403).json({
      erreur: "Changez le mot de passe initial avant d'utiliser l'administration.",
    });
  }
  return suivante();
});

routeur.get(
  "/compte",
  gererErreurRoute(async (requete, reponse) => {
    const [admins] = await db.execute(
      "SELECT id, email FROM admins WHERE id = ? LIMIT 1",
      [Number(requete.admin.sub)],
    );
    if (!admins[0]) throw erreurFrancaise(401, "Le compte administrateur n'existe plus.");
    return reponse.json(admins[0]);
  }),
);

routeur.get(
  "/cours",
  gererErreurRoute(async (requete, reponse) => {
    const [cours] = await db.execute(
      `SELECT c.id, c.titre, c.fichier_uuid,
              c.fichier_nom, c.fichier_taille AS taille, c.nb_telechargements,
              c.publie, c.created_at, c.updated_at
       FROM cours c
       ORDER BY c.updated_at DESC, c.titre ASC`,
    );
    return reponse.json(cours);
  }),
);

routeur.post(
  "/cours",
  avecTeleversement(
    gererErreurRoute(async (requete, reponse) => {
      let pdf;
      try {
        const titre = texte(requete.body?.titre, "titre", 255);
        pdf = await enregistrerPdf(requete.file);

        const [resultat] = await db.execute(
          `INSERT INTO cours
             (titre, fichier_uuid, fichier_nom, fichier_taille)
           VALUES (?, ?, ?, ?)`,
          [
            titre,
            pdf.uuid,
            pdf.nom,
            pdf.taille,
          ],
        );
        return reponse.status(201).json({ id: resultat.insertId, message: "Cours créé." });
      } catch (erreur) {
        if (pdf) await supprimerFichierPdf(pdf.uuid);
        throw erreur;
      } finally {
        await nettoyerFichierTemporaire(requete.file);
      }
    }),
  ),
);

routeur.put(
  "/cours/:id",
  avecTeleversement(
    gererErreurRoute(async (requete, reponse) => {
      let nouveauPdf;
      const id = idValide(requete.params.id);
      if (!id) {
        await nettoyerFichierTemporaire(requete.file);
        throw erreurFrancaise(400, "Identifiant de cours invalide.");
      }

      let transactionValidee = false;
      try {
        const titre = texte(requete.body?.titre, "titre", 255);
        const valeurPublication = requete.body?.publie;
        let publie = null;
        if (valeurPublication !== undefined) {
          if (valeurPublication !== "true" && valeurPublication !== "false") {
            throw erreurFrancaise(400, "Le statut de publication est invalide.");
          }
          publie = valeurPublication === "true" ? 1 : 0;
        }
        if (requete.file) {
          nouveauPdf = await enregistrerPdf(requete.file);
        }

        const connexion = await db.getConnection();
        let ancienUuid;
        try {
          await connexion.beginTransaction();
          const [existants] = await connexion.execute(
            "SELECT fichier_uuid FROM cours WHERE id = ? FOR UPDATE",
            [id],
          );
          if (existants.length === 0) {
            throw erreurFrancaise(404, "Ce cours est introuvable.");
          }
          ancienUuid = existants[0].fichier_uuid;
          await connexion.execute(
            `UPDATE cours
             SET titre = ?, publie = COALESCE(?, publie),
                 fichier_uuid = COALESCE(?, fichier_uuid),
                 fichier_nom = COALESCE(?, fichier_nom),
                 fichier_taille = COALESCE(?, fichier_taille)
             WHERE id = ?`,
            [
              titre,
              publie,
              nouveauPdf?.uuid || null,
              nouveauPdf?.nom || null,
              nouveauPdf?.taille ?? null,
              id,
            ],
          );
          await connexion.commit();
          transactionValidee = true;
        } catch (erreur) {
          await connexion.rollback();
          throw erreur;
        } finally {
          connexion.release();
        }

        if (nouveauPdf && ancienUuid !== nouveauPdf.uuid) {
          await supprimerFichierPdf(ancienUuid);
        }
        return reponse.json({ message: "Cours mis à jour." });
      } catch (erreur) {
        if (nouveauPdf && !transactionValidee) await supprimerFichierPdf(nouveauPdf.uuid);
        throw erreur;
      } finally {
        await nettoyerFichierTemporaire(requete.file);
      }
    }),
  ),
);

routeur.delete(
  "/cours/:id",
  gererErreurRoute(async (requete, reponse) => {
    const id = idValide(requete.params.id);
    if (!id) throw erreurFrancaise(400, "Identifiant de cours invalide.");
    const [cours] = await db.execute("SELECT fichier_uuid FROM cours WHERE id = ?", [id]);
    if (cours.length === 0) throw erreurFrancaise(404, "Ce cours est introuvable.");
    await db.execute("DELETE FROM cours WHERE id = ?", [id]);
    await supprimerFichierPdf(cours[0].fichier_uuid);
    return reponse.json({ message: "Cours supprimé." });
  }),
);

routeur.get(
  "/stats",
  gererErreurRoute(async (requete, reponse) => {
    const [[totaux]] = await db.execute(
      `SELECT COUNT(*) AS nombre_cours,
              COALESCE(SUM(nb_telechargements), 0) AS total_telechargements
       FROM cours`,
    );
    const [plusTelecharges] = await db.execute(
      `SELECT c.id, c.titre, c.nb_telechargements
       FROM cours c
       ORDER BY c.nb_telechargements DESC, c.titre ASC
       LIMIT 10`,
    );
    return reponse.json({ ...totaux, plus_telecharges: plusTelecharges });
  }),
);

routeur.post(
  "/mot-de-passe",
  gererErreurRoute(async (requete, reponse) => {
    const ancien = motDePasseValide(requete.body?.ancienMotDePasse, "ancien mot de passe");
    const nouveau = motDePasseValide(requete.body?.nouveauMotDePasse, "nouveau mot de passe");
    if (nouveau.length < 16) {
      throw erreurFrancaise(400, "Le nouveau mot de passe doit contenir au moins 16 caractères.");
    }
    const [admins] = await db.execute(
      "SELECT mot_de_passe_hash FROM admins WHERE id = ? LIMIT 1",
      [Number(requete.admin.sub)],
    );
    if (!admins[0] || !(await bcrypt.compare(ancien, admins[0].mot_de_passe_hash))) {
      throw erreurFrancaise(401, "L'ancien mot de passe est incorrect.");
    }
    if (await bcrypt.compare(nouveau, admins[0].mot_de_passe_hash)) {
      throw erreurFrancaise(400, "Choisissez un mot de passe différent de l'ancien.");
    }
    const hash = await bcrypt.hash(nouveau, 12);
    await db.execute(
      "UPDATE admins SET mot_de_passe_hash = ?, mot_de_passe_a_changer = 0 WHERE id = ?",
      [
        hash,
        Number(requete.admin.sub),
      ],
    );
    return reponse.json({ message: "Mot de passe modifié. Reconnectez-vous avec le nouveau." });
  }),
);

routeur.use((erreur, requete, reponse, suivante) => {
  if (erreur.code === "ER_DUP_ENTRY") {
    return reponse.status(409).json({ erreur: "Cette valeur existe déjà." });
  }
  if (erreur.code === "ER_ROW_IS_REFERENCED_2") {
    return reponse.status(409).json({
      erreur: "Suppression impossible : des cours utilisent encore cet élément.",
    });
  }
  return suivante(erreur);
});

module.exports = routeur;
