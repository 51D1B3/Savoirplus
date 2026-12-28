import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Fuse from "fuse.js";
import { chargerCatalogue } from "../services/catalogue-db";
import CarteCours from "../composants/CarteCours";

export default function Catalogue({ recherche, setRecherche }) {
  const [cours, setCours] = useState([]);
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
    <main className="contenu-page page-catalogue">
      <section className="introduction-catalogue" aria-labelledby="titre-catalogue">
        <p className="surtitre">Bibliothèque numérique</p>
        <h1 id="titre-catalogue">Les ressources pour faire grandir vos connaissances</h1>
        <p>Retrouvez les supports de cours utiles à votre apprentissage, réunis au même endroit.</p>
      </section>
      {erreur && (
        <div className="alerte alerte-erreur" role="alert">
          <strong>Impossible de charger le catalogue.</strong>
          <span>{erreur}</span>
        </div>
      )}

      <section className="panneau-nouveautes" aria-labelledby="titre-nouveautes">
        <div className="nouveautes-entete">
          <div>
            <h2 id="titre-nouveautes">Nouveautés</h2>
            <p>
              {depuisCache
                ? "Catalogue disponible hors ligne"
                : `${coursFiltres.length} support${coursFiltres.length === 1 ? "" : "s"} à découvrir`}
            </p>
          </div>
          <Link className="lien-en-savoir-plus" to="/a-propos">En savoir plus</Link>
        </div>
        {dateCatalogue && (
          <p className="date-catalogue">
            Catalogue {depuisCache ? "enregistré" : "actualisé"} le{" "}
            {new Date(dateCatalogue).toLocaleString("fr-FR", {
              dateStyle: "short",
              timeStyle: "short",
            })}
          </p>
        )}
        <div className="outils-catalogue">
          <section className="zone-recherche" aria-label="Recherche de cours">
            <div className="barre-recherche">
              <img src="/icons/search.png" alt="" />
              <input
                type="search"
                value={recherche}
                onChange={(evenement) => setRecherche(evenement.target.value)}
                placeholder="Tapez pour rechercher un cours..."
                aria-label="Rechercher un cours"
              />
              {recherche && (
                <button type="button" onClick={() => setRecherche("")} aria-label="Effacer la recherche">
                  ×
                </button>
              )}
            </div>
          </section>
          <label className="barre-tri">
            <span>Trier</span>
            <select value={tri} onChange={(evenement) => setTri(evenement.target.value)}>
              <option value="recent">Plus récents</option>
              <option value="alphabetique">Ordre alphabétique</option>
            </select>
          </label>
        </div>
        {chargement ? (
          <div className="grille-cours nouveautes-cours" aria-busy="true">
            {[1, 2, 3, 4, 5, 6].map((item) => <div className="squelette-carte" key={item}></div>)}
          </div>
        ) : coursFiltres.length ? (
          <div className="grille-cours nouveautes-cours">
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
      </section>
    </main>
  );
}

