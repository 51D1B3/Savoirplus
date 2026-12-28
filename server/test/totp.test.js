const test = require("node:test");
const assert = require("node:assert/strict");
const {
  creerSecret,
  chiffrerSecret,
  dechiffrerSecret,
  verifierCode,
  codePourCompteur,
} = require("../src/utils/totp");

test("generates valid TOTP codes for an RFC 6238 test vector", () => {
  const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  assert.equal(codePourCompteur(secret, 1), "287082");
  assert.equal(verifierCode(secret, "287082", 30_000), 1);
});

test("rejects malformed or incorrect TOTP codes", () => {
  const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  assert.equal(verifierCode(secret, "12345", 30_000), null);
  assert.equal(verifierCode(secret, "000000", 30_000), null);
});

test("creates unique authenticator secrets", () => {
  const premier = creerSecret();
  const second = creerSecret();
  assert.match(premier, /^[A-Z2-7]{32}$/);
  assert.notEqual(premier, second);
});

test("encrypts and decrypts the authenticator secret", () => {
  const cleInitiale = process.env.TOTP_ENCRYPTION_KEY;
  process.env.TOTP_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  try {
    const chiffre = chiffrerSecret("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    assert.notEqual(chiffre, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    assert.equal(dechiffrerSecret(chiffre), "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  } finally {
    if (cleInitiale === undefined) delete process.env.TOTP_ENCRYPTION_KEY;
    else process.env.TOTP_ENCRYPTION_KEY = cleInitiale;
  }
});
