const gestionnaireErreurs = (erreur, requete, reponse, prochaine) => {
  void prochaine;
  if (reponse.headersSent) {
    return reponse.end();
  }

  console.error("Erreur serveur :", erreur);
  const erreurMulter = erreur.name === "MulterError";
  const statut = erreurMulter && erreur.code === "LIMIT_FILE_SIZE"
    ? 413
    : erreur.status && Number.isInteger(erreur.status)
      ? erreur.status
      : 500;
  const messagesMulter = {
    LIMIT_FILE_SIZE: "Le fichier dépasse la taille maximale autorisée de 50 Mo.",
    LIMIT_UNEXPECTED_FILE: "Un seul fichier PDF est accepté.",
  };
  const message = erreurMulter
    ? messagesMulter[erreur.code] || "Le fichier envoyé ne peut pas être traité."
    : statut >= 500
      ? "Une erreur interne du serveur est survenue."
      : erreur.message;

  return reponse.status(statut).json({ erreur: message });
};

module.exports = { gestionnaireErreurs };

