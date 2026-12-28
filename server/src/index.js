const express = require("express");
const path = require("path");
const helmet = require("helmet");
const cors = require("cors");
const compression = require("compression");
const { host, port, secretJwt } = require("./config");
const {
  limiteApi,
  limiteConnexionAdmin,
  limiteVerificationDeuxFacteurs,
} = require("./middleware/limites");
const { gestionnaireErreurs } = require("./middleware/erreurs");
const { verifierCleChiffrement } = require("./utils/totp");
const routeCatalogue = require("./routes/catalogue");
const routeSante = require("./routes/sante");
const routeFichiers = require("./routes/fichiers");
const routeAdmin = require("./routes/admin");
const routeSuggestions = require("./routes/suggestions");

const application = express();
secretJwt();
verifierCleChiffrement();

application.use(helmet());
application.use(cors({ origin: false }));
application.use(compression());
application.use(express.json({ limit: "1mb" }));
application.use("/api", limiteApi);
application.use("/api", routeCatalogue);
application.use("/api", routeFichiers);
application.use("/api", routeSante);
application.use("/api", routeSuggestions);
application.use("/api/admin/connexion", limiteConnexionAdmin);
application.use("/api/admin/2fa/verification", limiteVerificationDeuxFacteurs);
application.use("/api/admin/2fa/configuration", (requete, reponse, suivante) =>
  requete.method === "POST"
    ? limiteVerificationDeuxFacteurs(requete, reponse, suivante)
    : suivante(),
);
application.use("/api/admin", routeAdmin);

const dossierClient = path.resolve(__dirname, "../../client/dist");
application.use(express.static(dossierClient, {
  maxAge: "1h",
  etag: true,
  index: "index.html",
}));

application.get(/^\/(?!api(?:\/|$)).*/, (requete, reponse) => {
  reponse.sendFile(path.join(dossierClient, "index.html"));
});

application.use((requete, reponse) => {
  reponse.status(404).json({ erreur: "Route introuvable." });
});

application.use(gestionnaireErreurs);

application.listen(port, host, () => {
  console.log(`✅ Serveur Bibliotheque démarré sur ${host}:${port}.`);
});

