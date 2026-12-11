export async function obtenirJson(url) {
  const reponse = await fetch(url, {
    headers: { Accept: "application/json" },
  });

  const contenu = await reponse.json().catch(() => null);
  if (!reponse.ok) {
    throw new Error(contenu?.erreur || "Impossible de charger les données.");
  }

  return Array.isArray(contenu) ? contenu : contenu?.value || contenu;
}

