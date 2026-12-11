import { useEffect, useMemo, useState } from "react";
import Fuse from "fuse.js";
import { chargerCatalogue } from "../services/catalogue-db";
import CarteCours from "../composants/CarteCours";

export default function Catalogue() {
  const [cours, setCours] = useState([]);
  const [recherche, setRecherche] = useState("");
  const [tri, setTri] = useState("recent");
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [dateCatalogue, setDateCatalogue] = useState("");
  const [depuisCache, setDepuisCache] = useState(false);

  useEffect(() => {
    let actif = true;

    chargerCatalogue()
      .then((donnees) => {
        if (!actif) return;
        setCours(donnees.cours);
        setDateCatalogue(donnees.dateCatalogue || "");
        setDepuisCache(donnees.depuisCache);
      })
      .catch((erreurChargee) => {
        if (actif) setErreur(erreurChargee.message);
      })
      .finally(() => {
        if (actif) setChargement(false);
      });

    return () => {
      actif = false;
    };
  }, []);

  const coursFiltres = useMemo(() => {
    let resultat = [...cours];

    if (recherche.trim()) {
      const fuse = new Fuse(resultat, {
        keys: ["titre"],
        threshold: 0.35,
        ignoreLocation: true,
      });
      resultat = fuse.search(recherche.trim()).map(({ item }) => item);
    }

    resultat.sort((a, b) => {
      if (tri === "alphabetique") return a.titre.localeCompare(b.titre, "fr");
      return new Date(b.date_mise_a_jour) - new Date(a.date_mise_a_jour);
    });

    return resultat;
  }, [cours, recherche, tri]);

  return (
    <main className="contenu-page">
      <section className="bandeau-catalogue" aria-labelledby="titre-catalogue">
        <div>
          <p className="surtitre">Bibliothèque numérique</p>
          <h1 id="titre-catalogue">Vos cours au bon endroit</h1>
          <p>Trouvez rapidement les supports utiles à vos études.</p>
        </div>
      </section>
      {dateCatalogue && (
        <p className="date-catalogue">
          Catalogue {depuisCache ? "disponible hors ligne" : "actualisé"} le{" "}
          {new Date(dateCatalogue).toLocaleString("fr-FR", {
            dateStyle: "short",
            timeStyle: "short",
          })}
        </p>
      )}

      <section className="zone-recherche" aria-label="Recherche de cours">
        <div className="barre-recherche">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={recherche}
            onChange={(evenement) => setRecherche(evenement.target.value)}
            placeholder="Rechercher un cours par son titre..."
            aria-label="Rechercher un cours"
          />
          {recherche && (
            <button type="button" onClick={() => setRecherche("")} aria-label="Effacer la recherche">
              ×
            </button>
          )}
        </div>
      </section>

      <section className="barre-tri" aria-label="Tri du catalogue">
        <label>
          <span>Trier</span>
          <select value={tri} onChange={(evenement) => setTri(evenement.target.value)}>
            <option value="recent">Plus récents</option>
            <option value="alphabetique">Ordre alphabétique</option>
          </select>
        </label>
      </section>

      {erreur && (
        <div className="alerte alerte-erreur" role="alert">
          <strong>Impossible de charger le catalogue.</strong>
          <span>{erreur}</span>
        </div>
      )}

      {chargement ? (
        <div className="grille-cours" aria-busy="true">
          {[1, 2, 3, 4].map((item) => <div className="squelette-carte" key={item}></div>)}
        </div>
      ) : (
        <>
          <div className="entete-resultats">
            <h2>Catalogue</h2>
            <span>{coursFiltres.length} cours</span>
          </div>
          {coursFiltres.length ? (
            <div className="grille-cours">
              {coursFiltres.map((item) => <CarteCours cours={item} key={item.id} />)}
            </div>
          ) : (
            <div className="etat-vide">
              <span aria-hidden="true">⌕</span>
              <h2>Aucun cours trouvé</h2>
              <p>Modifiez votre recherche.</p>
              <button type="button" onClick={() => setRecherche("")}>
                Réinitialiser
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}

