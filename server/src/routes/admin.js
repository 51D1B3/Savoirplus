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
const {
  creerSecret,
  chiffrerSecret,
  dechiffrerSecret,
  verifierCode,
} = require("../utils/totp");

const routeur = express.Router();
const dossierTemporaire = path.join(pdfDir, ".tmp");
fs.mkdirSync(dossierTemporaire, { recursive: true });

const televersement = multer({
  defParamCharset: "utf8",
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

const initialesNom = (valeur, nomChamp) => {
  const lettres = valeur
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
  if (lettres.length < 2) {
    throw erreurFrancaise(400, `Le champ « ${nomChamp} » doit contenir au moins deux lettres.`);
  }
  return lettres.slice(0, 2);
};

const prefixeCodeUtilisateur = (nom, prenom) =>
  `${initialesNom(nom, "nom")}${initialesNom(prenom, "prénom")}`;

const verifierAdministrateurPrincipal = (requete, reponse, suivante) => {
  if (requete.admin.role !== "administrateur") {
    return reponse.status(403).json({ erreur: "Seul l’administrateur principal peut gérer les utilisateurs." });
  }
  return suivante();
};

const emailValide = (valeur) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valeur) && !valeur.endsWith("@example.com");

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

const creerJetonAdmin = (admin) =>
  jwt.sign(
    {
      sub: String(admin.id),
      email: admin.email,
      role: admin.role,
      changementInitialRequis: Boolean(admin.mot_de_passe_a_changer),
      doubleFacteurVerifie: admin.role === "administrateur",
    },
    secretJwt(),
    { algorithm: "HS256", expiresIn: "2h" },
  );

const reponseConnexionAdmin = (admin) => ({
  jeton: creerJetonAdmin(admin),
  administrateur: {
    id: admin.id,
    nom: admin.nom,
    prenom: admin.prenom,
    codeUtilisateur: admin.code_utilisateur,
    email: admin.email,
    role: admin.role,
    changementInitialRequis: Boolean(admin.mot_de_passe_a_changer),
  },
});

const verifierJetonEtapeDeuxFacteurs = (etape) => async (requete, reponse, suivante) => {
  const entete = requete.headers.authorization || "";
  const correspondance = /^Bearer\s+(.+)$/i.exec(entete);
  if (!correspondance) {
    return reponse.status(401).json({ erreur: "La vérification de connexion a expiré. Recommencez." });
  }

  let jeton;
  try {
    jeton = jwt.verify(correspondance[1], secretJwt(), { algorithms: ["HS256"] });
  } catch {
    return reponse.status(401).json({ erreur: "La vérification de connexion a expiré. Recommencez." });
  }
  if (jeton.purpose !== `totp-${etape}` || !idValide(jeton.sub)) {
    return reponse.status(401).json({ erreur: "La vérification de connexion est invalide." });
  }

  try {
    const [admins] = await db.execute(
      `SELECT id, nom, prenom, code_utilisateur, email, mot_de_passe_a_changer,
              role, actif, totp_active, totp_secret, totp_pending_secret
       FROM admins WHERE id = ? LIMIT 1`,
      [Number(jeton.sub)],
    );
    const admin = admins[0];
    if (!admin || admin.role !== "administrateur" || Number(admin.actif) !== 1) {
      return reponse.status(401).json({ erreur: "La vérification de connexion n’est plus valide." });
    }
    requete.adminEtapeDeuxFacteurs = admin;
    return suivante();
  } catch (erreur) {
    return suivante(erreur);
  }
};

routeur.post(
  "/connexion",
  gererErreurRoute(async (requete, reponse) => {
    const identifiantBrut = texte(
      requete.body?.identifiant ?? requete.body?.email,
      "code utilisateur ou e-mail",
      190,
    );
    const identifiant = identifiantBrut.includes("@")
      ? identifiantBrut.toLowerCase()
      : identifiantBrut.toUpperCase();
    const motDePasse = motDePasseValide(requete.body?.motDePasse, "mot de passe");
    if (!emailValide(identifiant) && !/^[A-Z]{4}\d{2}$/.test(identifiant)) {
      throw erreurFrancaise(400, "Code utilisateur ou e-mail invalide.");
    }

    const [admins] = await db.execute(
      `SELECT id, nom, prenom, code_utilisateur, email, mot_de_passe_hash,
              mot_de_passe_a_changer, role, totp_active
       FROM admins
       WHERE actif = 1
         AND ((role = 'administrateur' AND email = ?)
              OR (role = 'utilisateur' AND (email = ? OR code_utilisateur = ?)))
       LIMIT 1`,
      [identifiant, identifiant, identifiant],
    );
    const admin = admins[0];
    const valide = admin
      ? await bcrypt.compare(motDePasse, admin.mot_de_passe_hash)
      : await bcrypt.compare(
          motDePasse,
          "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy",
        );

    if (!admin || !valide) {
      throw erreurFrancaise(401, "Adresse e-mail, code utilisateur ou mot de passe incorrect.");
    }

    if (admin.role === "administrateur") {
      const etape = Number(admin.totp_active) === 1 ? "verification" : "configuration";
      const jetonEtapeDeuxFacteurs = jwt.sign(
        { sub: String(admin.id), purpose: `totp-${etape}` },
        secretJwt(),
        { algorithm: "HS256", expiresIn: "10m" },
      );
      return reponse.json({ etapeDeuxFacteurs: etape, jetonEtapeDeuxFacteurs });
    }
    return reponse.json(reponseConnexionAdmin(admin));
  }),
);

routeur.get(
  "/2fa/configuration",
  verifierJetonEtapeDeuxFacteurs("configuration"),
  gererErreurRoute(async (requete, reponse) => {
    const admin = requete.adminEtapeDeuxFacteurs;
    if (Number(admin.totp_active) === 1) {
      throw erreurFrancaise(409, "La double authentification est déjà activée.");
    }
    let secret;
    if (admin.totp_pending_secret) {
      secret = dechiffrerSecret(admin.totp_pending_secret);
    } else {
      await db.execute(
        `UPDATE admins SET totp_pending_secret = ?
         WHERE id = ? AND role = 'administrateur' AND totp_active = 0
           AND totp_pending_secret IS NULL`,
        [chiffrerSecret(creerSecret()), admin.id],
      );
      const [comptes] = await db.execute(
        "SELECT totp_active, totp_pending_secret FROM admins WHERE id = ? LIMIT 1",
        [admin.id],
      );
      if (!comptes[0] || Number(comptes[0].totp_active) === 1 || !comptes[0].totp_pending_secret) {
        throw erreurFrancaise(409, "La configuration a changé. Reconnectez-vous et recommencez.");
      }
      secret = dechiffrerSecret(comptes[0].totp_pending_secret);
    }
    return reponse.json({ secret });
  }),
);

routeur.post(
  "/2fa/configuration",
  verifierJetonEtapeDeuxFacteurs("configuration"),
  gererErreurRoute(async (requete, reponse) => {
    const admin = requete.adminEtapeDeuxFacteurs;
    if (Number(admin.totp_active) === 1 || !admin.totp_pending_secret) {
      throw erreurFrancaise(409, "La configuration de la double authentification a expiré. Recommencez.");
    }
    const secret = dechiffrerSecret(admin.totp_pending_secret);
    const compteur = verifierCode(secret, requete.body?.code);
    if (compteur === null) {
      throw erreurFrancaise(401, "Code invalide ou expiré. Vérifiez l’heure de votre téléphone et réessayez.");
    }
    const [resultat] = await db.execute(
      `UPDATE admins
       SET totp_secret = totp_pending_secret, totp_pending_secret = NULL,
           totp_active = 1, totp_last_counter = ?
       WHERE id = ? AND role = 'administrateur' AND totp_active = 0
         AND totp_pending_secret = ?`,
      [compteur, admin.id, admin.totp_pending_secret],
    );
    if (!resultat.affectedRows) {
      throw erreurFrancaise(409, "La configuration a changé. Reconnectez-vous et recommencez.");
    }
    return reponse.json(reponseConnexionAdmin(admin));
  }),
);

routeur.post(
  "/2fa/verification",
  verifierJetonEtapeDeuxFacteurs("verification"),
  gererErreurRoute(async (requete, reponse) => {
    const admin = requete.adminEtapeDeuxFacteurs;
    if (Number(admin.totp_active) !== 1 || !admin.totp_secret) {
      throw erreurFrancaise(401, "La double authentification doit être configurée à nouveau.");
    }
    const secret = dechiffrerSecret(admin.totp_secret);
    const compteur = verifierCode(secret, requete.body?.code);
    if (compteur === null) {
      throw erreurFrancaise(401, "Code invalide ou expiré. Vérifiez l’heure de votre téléphone et réessayez.");
    }
    const [resultat] = await db.execute(
      `UPDATE admins SET totp_last_counter = ?
       WHERE id = ? AND role = 'administrateur' AND totp_active = 1
         AND (totp_last_counter IS NULL OR totp_last_counter < ?)`,
      [compteur, admin.id, compteur],
    );
    if (!resultat.affectedRows) {
      throw erreurFrancaise(401, "Ce code a déjà été utilisé. Attendez le code suivant et réessayez.");
    }
    return reponse.json(reponseConnexionAdmin(admin));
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
      `SELECT id, nom, prenom, code_utilisateur AS codeUtilisateur, email, role,
              totp_active AS doubleFacteurActif
       FROM admins WHERE id = ? LIMIT 1`,
      [Number(requete.admin.sub)],
    );
    if (!admins[0]) throw erreurFrancaise(401, "Le compte administrateur n'existe plus.");
    return reponse.json(admins[0]);
  }),
);

routeur.get(
  "/utilisateurs",
  verifierAdministrateurPrincipal,
  gererErreurRoute(async (requete, reponse) => {
    const [utilisateurs] = await db.execute(
      `SELECT id, nom, prenom, code_utilisateur AS codeUtilisateur,
              email, actif, created_at AS creeLe
       FROM admins
       WHERE role = 'utilisateur'
       ORDER BY created_at DESC, id DESC`,
    );
    return reponse.json(utilisateurs);
  }),
);

routeur.post(
  "/utilisateurs/code",
  verifierAdministrateurPrincipal,
  gererErreurRoute(async (requete, reponse) => {
    const nom = texte(requete.body?.nom, "nom", 100);
    const prenom = texte(requete.body?.prenom, "prénom", 100);
    const prefixe = prefixeCodeUtilisateur(nom, prenom);
    const [codesUtilises] = await db.execute(
      `SELECT code FROM codes_utilisateurs WHERE code LIKE ?
       UNION
       SELECT code_utilisateur AS code FROM admins WHERE code_utilisateur LIKE ?`,
      [`${prefixe}%`, `${prefixe}%`],
    );
    const suffixesUtilises = new Set(
      codesUtilises.map((ligne) => ligne.code.slice(4)),
    );
    const suffixesDisponibles = Array.from({ length: 100 }, (_, index) =>
      String(index).padStart(2, "0"),
    ).filter((suffixe) => !suffixesUtilises.has(suffixe));

    if (!suffixesDisponibles.length) {
      throw erreurFrancaise(409, "Tous les codes possibles pour ces initiales sont déjà utilisés.");
    }

    const suffixe = suffixesDisponibles[crypto.randomInt(suffixesDisponibles.length)];
    return reponse.json({ codeUtilisateur: `${prefixe}${suffixe}` });
  }),
);

routeur.post(
  "/utilisateurs",
  verifierAdministrateurPrincipal,
  gererErreurRoute(async (requete, reponse) => {
    const nom = texte(requete.body?.nom, "nom", 100);
    const prenom = texte(requete.body?.prenom, "prénom", 100);
    const code = texte(requete.body?.codeUtilisateur, "code utilisateur", 6).toUpperCase();
    const email = texte(requete.body?.email, "e-mail", 190).toLowerCase();
    const motDePasse = motDePasseValide(requete.body?.motDePasse, "mot de passe");
    if (!/^[A-Z]{4}\d{2}$/.test(code) || code.slice(0, 4) !== prefixeCodeUtilisateur(nom, prenom)) {
      throw erreurFrancaise(400, "Le code utilisateur ne correspond pas au nom et au prénom.");
    }
    if (!emailValide(email)) {
      throw erreurFrancaise(400, "L’adresse e-mail est invalide.");
    }
    if (motDePasse.length < 16) {
      throw erreurFrancaise(400, "Le mot de passe généré doit contenir au moins 16 caractères.");
    }

    const hash = await bcrypt.hash(motDePasse, 12);
    const connexion = await db.getConnection();
    try {
      await connexion.beginTransaction();
      await connexion.execute(
        "INSERT INTO codes_utilisateurs (code) VALUES (?)",
        [code],
      );
      const [resultat] = await connexion.execute(
        `INSERT INTO admins
           (nom, prenom, code_utilisateur, email, mot_de_passe_hash,
            mot_de_passe_a_changer, role, actif)
         VALUES (?, ?, ?, ?, ?, 0, 'utilisateur', 1)`,
        [nom, prenom, code, email, hash],
      );
      await connexion.commit();
      return reponse.status(201).json({ id: resultat.insertId, message: "Compte utilisateur créé." });
    } catch (erreur) {
      await connexion.rollback();
      throw erreur;
    } finally {
      connexion.release();
    }
  }),
);

routeur.put(
  "/utilisateurs/:id",
  verifierAdministrateurPrincipal,
  gererErreurRoute(async (requete, reponse) => {
    const id = idValide(requete.params.id);
    if (!id) throw erreurFrancaise(400, "Identifiant utilisateur invalide.");
    const nom = texte(requete.body?.nom, "nom", 100);
    const prenom = texte(requete.body?.prenom, "prénom", 100);
    const email = texte(requete.body?.email, "e-mail", 190).toLowerCase();
    if (!emailValide(email)) throw erreurFrancaise(400, "L’adresse e-mail est invalide.");

    const [existants] = await db.execute(
      "SELECT id FROM admins WHERE id = ? AND role = 'utilisateur' LIMIT 1",
      [id],
    );
    if (!existants.length) throw erreurFrancaise(404, "Cet utilisateur est introuvable.");

    await db.execute(
      `UPDATE admins SET nom = ?, prenom = ?, email = ?
       WHERE id = ? AND role = 'utilisateur'`,
      [nom, prenom, email, id],
    );
    return reponse.json({ message: "Compte utilisateur modifié." });
  }),
);

routeur.put(
  "/utilisateurs/:id/actif",
  verifierAdministrateurPrincipal,
  gererErreurRoute(async (requete, reponse) => {
    const id = idValide(requete.params.id);
    if (!id) throw erreurFrancaise(400, "Identifiant utilisateur invalide.");
    if (typeof requete.body?.actif !== "boolean") {
      throw erreurFrancaise(400, "Le statut du compte est invalide.");
    }

    const [resultat] = await db.execute(
      "UPDATE admins SET actif = ? WHERE id = ? AND role = 'utilisateur'",
      [requete.body.actif ? 1 : 0, id],
    );
    if (!resultat.affectedRows) throw erreurFrancaise(404, "Cet utilisateur est introuvable.");
    return reponse.json({ message: requete.body.actif ? "Compte réactivé." : "Compte désactivé." });
  }),
);

routeur.put(
  "/utilisateurs/:id/mot-de-passe",
  verifierAdministrateurPrincipal,
  gererErreurRoute(async (requete, reponse) => {
    const id = idValide(requete.params.id);
    if (!id) throw erreurFrancaise(400, "Identifiant utilisateur invalide.");
    const motDePasse = motDePasseValide(requete.body?.motDePasse, "mot de passe");
    if (motDePasse.length < 16) {
      throw erreurFrancaise(400, "Le mot de passe généré doit contenir au moins 16 caractères.");
    }

    const hash = await bcrypt.hash(motDePasse, 12);
    const [resultat] = await db.execute(
      `UPDATE admins SET mot_de_passe_hash = ?
       WHERE id = ? AND role = 'utilisateur'`,
      [hash, id],
    );
    if (!resultat.affectedRows) throw erreurFrancaise(404, "Cet utilisateur est introuvable.");
    return reponse.json({ message: "Mot de passe réinitialisé." });
  }),
);

routeur.delete(
  "/utilisateurs/:id",
  verifierAdministrateurPrincipal,
  gererErreurRoute(async (requete, reponse) => {
    const id = idValide(requete.params.id);
    if (!id) throw erreurFrancaise(400, "Identifiant utilisateur invalide.");
    const [resultat] = await db.execute(
      "DELETE FROM admins WHERE id = ? AND role = 'utilisateur'",
      [id],
    );
    if (!resultat.affectedRows) throw erreurFrancaise(404, "Cet utilisateur est introuvable.");
    return reponse.json({ message: "Compte utilisateur supprimé." });
  }),
);

routeur.get(
  "/suggestions/compte",
  gererErreurRoute(async (requete, reponse) => {
    const [[resultat]] = await db.execute(
      "SELECT COUNT(*) AS nombre FROM suggestions WHERE lu = 0",
    );
    return reponse.json({ nombre: resultat.nombre });
  }),
);

routeur.get(
  "/suggestions",
  gererErreurRoute(async (requete, reponse) => {
    const [suggestions] = await db.execute(
      `SELECT id, message, created_at, etoile
       FROM suggestions
       ORDER BY created_at DESC, id DESC`,
    );
    const [[compte]] = await db.execute(
      "SELECT COUNT(*) AS nombre FROM suggestions WHERE lu = 0",
    );
    return reponse.json({ suggestions, nonLues: compte.nombre });
  }),
);

routeur.post(
  "/suggestions/lues",
  gererErreurRoute(async (requete, reponse) => {
    await db.execute("UPDATE suggestions SET lu = 1 WHERE lu = 0");
    return reponse.json({ message: "Suggestions consultées." });
  }),
);

routeur.put(
  "/suggestions/:id/etoile",
  gererErreurRoute(async (requete, reponse) => {
    const id = idValide(requete.params.id);
    if (!id) throw erreurFrancaise(400, "Identifiant de suggestion invalide.");
    if (typeof requete.body?.etoile !== "boolean") {
      throw erreurFrancaise(400, "Le statut de l’étoile est invalide.");
    }

    const [suggestions] = await db.execute(
      "SELECT id FROM suggestions WHERE id = ? LIMIT 1",
      [id],
    );
    if (!suggestions.length) throw erreurFrancaise(404, "Cette suggestion est introuvable.");

    await db.execute(
      "UPDATE suggestions SET etoile = ? WHERE id = ?",
      [requete.body.etoile ? 1 : 0, id],
    );
    return reponse.json({ etoile: requete.body.etoile });
  }),
);

routeur.delete(
  "/suggestions",
  gererErreurRoute(async (requete, reponse) => {
    await db.execute("DELETE FROM suggestions");
    return reponse.json({ message: "Toutes les suggestions ont été supprimées." });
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
