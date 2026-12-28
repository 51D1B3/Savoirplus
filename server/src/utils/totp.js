const crypto = require("crypto");

const alphabetBase32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const tailleCode = 6;
const dureeIntervalle = 30;

function encoderBase32(donnees) {
  let bits = 0;
  let valeur = 0;
  let resultat = "";

  for (const octet of donnees) {
    valeur = (valeur << 8) | octet;
    bits += 8;
    while (bits >= 5) {
      resultat += alphabetBase32[(valeur >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) resultat += alphabetBase32[(valeur << (5 - bits)) & 31];
  return resultat;
}

function decoderBase32(secret) {
  let bits = 0;
  let valeur = 0;
  const octets = [];

  for (const caractere of secret.toUpperCase().replace(/=+$/, "")) {
    const index = alphabetBase32.indexOf(caractere);
    if (index < 0) throw new Error("Secret TOTP invalide.");
    valeur = (valeur << 5) | index;
    bits += 5;
    if (bits >= 8) {
      octets.push((valeur >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  if (bits > 0 && (valeur & ((1 << bits) - 1)) !== 0) {
    throw new Error("Secret TOTP invalide.");
  }
  return Buffer.from(octets);
}

function creerSecret() {
  return encoderBase32(crypto.randomBytes(20));
}

function cleChiffrement() {
  const valeur = process.env.TOTP_ENCRYPTION_KEY;
  if (!valeur) throw new Error("La variable TOTP_ENCRYPTION_KEY est obligatoire pour la double authentification.");
  const cle = Buffer.from(valeur, "base64");
  if (cle.length !== 32 || cle.toString("base64") !== valeur) {
    throw new Error("TOTP_ENCRYPTION_KEY doit être une clé Base64 valide de 32 octets.");
  }
  return cle;
}

function verifierCleChiffrement() {
  cleChiffrement();
}

function chiffrerSecret(secret) {
  const nonce = crypto.randomBytes(12);
  const chiffreur = crypto.createCipheriv("aes-256-gcm", cleChiffrement(), nonce);
  const chiffre = Buffer.concat([chiffreur.update(secret, "utf8"), chiffreur.final()]);
  return [
    "v1",
    nonce.toString("base64"),
    chiffreur.getAuthTag().toString("base64"),
    chiffre.toString("base64"),
  ].join(":");
}

function dechiffrerSecret(secretChiffre) {
  const [version, nonceBase64, tagBase64, contenuBase64, extra] = String(secretChiffre).split(":");
  if (version !== "v1" || !nonceBase64 || !tagBase64 || !contenuBase64 || extra) {
    throw new Error("Le secret TOTP enregistré est invalide.");
  }
  const dechiffreur = crypto.createDecipheriv(
    "aes-256-gcm",
    cleChiffrement(),
    Buffer.from(nonceBase64, "base64"),
  );
  dechiffreur.setAuthTag(Buffer.from(tagBase64, "base64"));
  return Buffer.concat([
    dechiffreur.update(Buffer.from(contenuBase64, "base64")),
    dechiffreur.final(),
  ]).toString("utf8");
}

function codePourCompteur(secret, compteur) {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(compteur));
  const empreinte = crypto.createHmac("sha1", decoderBase32(secret)).update(message).digest();
  const decalage = empreinte[empreinte.length - 1] & 15;
  const nombre = (
    ((empreinte[decalage] & 127) << 24) |
    ((empreinte[decalage + 1] & 255) << 16) |
    ((empreinte[decalage + 2] & 255) << 8) |
    (empreinte[decalage + 3] & 255)
  ) % (10 ** tailleCode);
  return String(nombre).padStart(tailleCode, "0");
}

function verifierCode(secret, code, horodatage = Date.now()) {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
  const compteurActuel = Math.floor(horodatage / 1000 / dureeIntervalle);
  const saisie = Buffer.from(code);
  let compteurValide = null;

  for (const compteur of [compteurActuel - 1, compteurActuel, compteurActuel + 1]) {
    const attendu = Buffer.from(codePourCompteur(secret, compteur));
    if (crypto.timingSafeEqual(saisie, attendu)) compteurValide = compteur;
  }
  return compteurValide;
}

module.exports = {
  creerSecret,
  chiffrerSecret,
  dechiffrerSecret,
  verifierCode,
  encoderBase32,
  codePourCompteur,
  verifierCleChiffrement,
};
