import { openDB } from "idb";

const NOM_BASE = "numbib-hors-ligne";
const VERSION_BASE = 2;
const CLE_DATE_CATALOGUE = "dateCatalogue";

const obtenirBase = () =>
  openDB(NOM_BASE, VERSION_BASE, {
    upgrade(base, ancienneVersion, nouvelleVersion, transaction) {
      if (!base.objectStoreNames.contains("catalogue")) {
        base.createObjectStore("catalogue", { keyPath: "id" });
      }
      if (!base.objectStoreNames.contains("coursEnregistres")) {
        base.createObjectStore("coursEnregistres", { keyPath: "id" });
      }
      if (!base.objectStoreNames.contains("donnees")) {
        base.createObjectStore("donnees");
      }
      if (ancienneVersion < 2) {
        const donnees = transaction.objectStore("donnees");
        donnees.delete("niveaux");
        donnees.delete("matieres");
      }
    },
  });

async function obtenirJson(url) {
  const reponse = await fetch(url, { headers: { Accept: "application/json" } });
  const resultat = await reponse.json().catch(() => null);
  if (!reponse.ok) {
    throw new Error(resultat?.erreur || "Les informations du catalogue ne sont pas disponibles.");
  }
  return Array.isArray(resultat) ? resultat : resultat?.value || resultat;
}

async function chargerDepuisCache() {
  const base = await obtenirBase();
  const [cours, dateCatalogue] = await Promise.all([
    base.getAll("catalogue"),
    base.get("donnees", CLE_DATE_CATALOGUE),
  ]);
  return { cours, dateCatalogue };
}

export async function chargerCatalogue() {
  const [resultatCours] = await Promise.allSettled([obtenirJson("/api/catalogue")]);
  const cache = await chargerDepuisCache();
  const cours = resultatCours.status === "fulfilled" ? resultatCours.value : cache.cours;

  if (resultatCours.status === "rejected" && cache.cours.length === 0) {
    throw new Error("Le catalogue n'est pas encore disponible hors ligne. Connectez-vous à internet une première fois.");
  }

  const dateCatalogue =
    resultatCours.status === "fulfilled" ? new Date().toISOString() : cache.dateCatalogue;

  if (resultatCours.status === "fulfilled") {
    const base = await obtenirBase();
    const transaction = base.transaction(["catalogue", "donnees"], "readwrite");
    await transaction.objectStore("catalogue").clear();
    for (const coursItem of cours) {
      await transaction.objectStore("catalogue").put(coursItem);
    }
    await transaction.objectStore("donnees").put(dateCatalogue, CLE_DATE_CATALOGUE);
    await transaction.done;
  }

  return {
    cours,
    dateCatalogue,
    depuisCache: resultatCours.status === "rejected",
  };
}

export async function lireDateCatalogue() {
  const base = await obtenirBase();
  return base.get("donnees", CLE_DATE_CATALOGUE);
}

export async function lireCoursEnregistre(id) {
  const base = await obtenirBase();
  return base.get("coursEnregistres", Number(id));
}

export async function lireCoursEnregistres() {
  const base = await obtenirBase();
  const enregistres = await base.getAll("coursEnregistres");
  const cache = await caches.open("pdf-v1");
  const disponibles = [];

  for (const cours of enregistres) {
    const reponse = await cache.match(`/api/cours/${cours.id}/fichier`);
    if (reponse) {
      disponibles.push(cours);
    } else {
      await base.delete("coursEnregistres", cours.id);
    }
  }

  return disponibles;
}

export async function lirePdfEnregistre(id) {
  const cache = await caches.open("pdf-v1");
  return cache.match(`/api/cours/${Number(id)}/fichier`);
}

export async function enregistrerPdfHorsLigne(cours, onProgression = () => {}) {
  const stockage = navigator.storage;
  if (!stockage?.estimate) {
    throw new Error("Ce navigateur ne permet pas de vérifier l'espace de stockage disponible.");
  }

  const estimation = await stockage.estimate();
  const tailleAnnoncee = Number(cours.taille) || 0;
  if (
    estimation.quota &&
    estimation.usage !== undefined &&
    estimation.quota - estimation.usage < tailleAnnoncee
  ) {
    throw new Error("L'espace disponible sur cet appareil est insuffisant pour enregistrer ce cours.");
  }

  let stockagePersistant = false;
  if (stockage.persist) {
    stockagePersistant = await stockage.persist();
  }

  const url = `/api/cours/${Number(cours.id)}/fichier`;
  const requete = new Request(url, { method: "GET" });
  const urlTelechargement = `${url}?actualisation=${Date.now()}`;
  const reponse = await fetch(urlTelechargement, { cache: "no-store" });
  if (!reponse.ok) {
    const resultat = await reponse.json().catch(() => null);
    throw new Error(resultat?.erreur || "Impossible de télécharger ce PDF. Vérifiez votre connexion.");
  }
  if (!reponse.headers.get("content-type")?.toLowerCase().includes("application/pdf")) {
    throw new Error("Le serveur n'a pas renvoyé un fichier PDF valide.");
  }

  const total = Number(reponse.headers.get("content-length")) || tailleAnnoncee;
  const cache = await caches.open("pdf-v1");
  let cachePromise;

  try {
    cachePromise = cache.put(requete, reponse.clone());
    if (reponse.body?.getReader) {
      const lecteur = reponse.body.getReader();
      let recu = 0;
      while (true) {
        const { done, value } = await lecteur.read();
        if (done) break;
        recu += value.byteLength;
        onProgression({ recu, total, pourcentage: total ? Math.min(100, Math.round((recu / total) * 100)) : null });
      }
    } else {
      onProgression({ recu: total, total, pourcentage: 100 });
    }
    await cachePromise;

    const base = await obtenirBase();
    await base.put(
      "coursEnregistres",
      {
        ...cours,
        id: Number(cours.id),
        taille: total || tailleAnnoncee,
        dateEnregistrement: new Date().toISOString(),
        dateMiseAJourEnregistree: cours.date_mise_a_jour,
        stockagePersistant,
      },
    );
    return { stockagePersistant };
  } catch (erreur) {
    await cache.delete(requete);
    throw erreur;
  }
}

export async function retirerCoursEnregistre(id) {
  const cache = await caches.open("pdf-v1");
  await cache.delete(`/api/cours/${Number(id)}/fichier`);
  const base = await obtenirBase();
  await base.delete("coursEnregistres", Number(id));
}

export async function retirerTousLesCoursEnregistres() {
  const cache = await caches.open("pdf-v1");
  await cache.keys().then((cles) => Promise.all(cles.map((cle) => cache.delete(cle))));
  const base = await obtenirBase();
  await base.clear("coursEnregistres");
}

export async function telechargerPdfEnregistre(cours) {
  const reponse = await lirePdfEnregistre(cours.id);
  if (!reponse) {
    throw new Error("Ce cours n'est pas enregistré sur cet appareil.");
  }

  const fichier = await reponse.blob();
  const url = URL.createObjectURL(fichier);
  const lien = document.createElement("a");
  const nom = (cours.fichier_nom || cours.titre || "cours")
    .replace(/[\\/:*?"<>|\r\n]/g, "-")
    .replace(/\.pdf$/i, "");
  lien.href = url;
  lien.download = `${nom}.pdf`;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function obtenirEspaceEnregistre() {
  const liste = await lireCoursEnregistres();
  return {
    cours: liste,
    taille: liste.reduce((total, item) => total + (Number(item.taille) || 0), 0),
  };
}
