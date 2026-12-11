const rateLimit = require("express-rate-limit");

const limiteApi = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { erreur: "Trop de demandes. Réessayez dans quelques minutes." },
});

const limiteConnexionAdmin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { erreur: "Trop de tentatives. Réessayez dans 15 minutes." },
});

module.exports = { limiteApi, limiteConnexionAdmin };

