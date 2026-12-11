import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { obtenirEspaceEnregistre, retirerCoursEnregistre, retirerTousLesCoursEnregistres, telechargerPdfEnregistre } from "../services/catalogue-db";

function formatTaille(octets) {
  if (!octets) return "0 Ko";
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`;
  return `${(octets / (1024 * 1024)).toFixed(1)} Mo`;
}

export default function MesCours() {
  const [cours, setCours] = useState([]);
  const [taille, setTaille] = useState(0);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");

  async function actualiser() {
    setChargement(true);
    setErreur("");
    try {
      const espace = await obtenirEspaceEnregistre();
      setCours(espace.cours);
      setTaille(espace.taille);
    } catch (erreurLecture) {
      setErreur(erreurLecture.message);
    } finally {
      setChargement(false);
    }
  }

  useEffect(() => {
    actualiser();
  }, []);

  async function retirer(id) {
    try {
      await retirerCoursEnregistre(id);
      await actualiser();
    } catch (erreurRetrait) {
      setErreur(erreurRetrait.message);
    }
  }

  async function toutRetirer() {
    if (!window.confirm("Retirer tous les cours enregistrés de cet appareil ?")) return;
    try {
      await retirerTousLesCoursEnregistres();
      await actualiser();
    } catch (erreurRetrait) {
      setErreur(erreurRetrait.message);
    }
  }

  return (
    <main className="contenu-page page-simple">
      <div className="mes-cours-entete">
        <div><p className="surtitre mes-cours-surtitre">Bibliothèque personnelle</p><h1>Mes cours enregistrés</h1><p>Vos supports disponibles même sans connexion.</p></div>
        {cours.length > 0 && <button type="button" className="bouton bouton-secondaire" onClick={toutRetirer}>Tout retirer</button>}
      </div>
      <div className="espace-utilise"><span aria-hidden="true">▣</span><strong>{formatTaille(taille)} utilisés</strong><small>{cours.length} cours enregistrés sur cet appareil</small></div>
      {erreur && <div className="alerte alerte-erreur" role="alert">{erreur}</div>}
      {chargement ? (
        <p className="chargement-texte">Chargement de vos cours…</p>
      ) : cours.length ? (
        <div className="liste-mes-cours">
          {cours.map((item) => (
            <article className="element-mes-cours" key={item.id}>
              <span className="icone-pdf" aria-hidden="true">PDF</span>
              <div className="infos-mes-cours">
                <Link to={`/cours/${item.id}`}>{item.titre}</Link>
                <small>{formatTaille(Number(item.taille) || 0)}</small>
              </div>
              <button type="button" className="bouton bouton-secondaire" onClick={() => telechargerPdfEnregistre(item).catch((e) => setErreur(e.message))}>Télécharger</button>
              <button type="button" className="bouton-retirer" onClick={() => retirer(item.id)} aria-label={`Retirer ${item.titre}`}>×</button>
            </article>
          ))}
        </div>
      ) : (
        <div className="etat-vide">
          <span aria-hidden="true">↓</span>
          <h2>Aucun cours enregistré</h2>
          <p>Enregistrez un cours depuis le catalogue pour le retrouver ici sans connexion.</p>
          <Link className="bouton-lien" to="/">Parcourir le catalogue</Link>
        </div>
      )}
    </main>
  );
}

