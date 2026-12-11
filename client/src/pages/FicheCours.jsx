import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { chargerCatalogue, lirePdfEnregistre } from "../services/catalogue-db";
import ActionsPdf from "../composants/ActionsPdf";

function formatTaille(octets) {
  if (!octets) return "Taille inconnue";
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`;
  return `${(octets / (1024 * 1024)).toFixed(1)} Mo`;
}

export default function FicheCours() {
  const { id } = useParams();
  const [cours, setCours] = useState(null);
  const [erreur, setErreur] = useState("");
  const [enLigne, setEnLigne] = useState(navigator.onLine);
  const [pdfEnregistre, setPdfEnregistre] = useState(false);

  useEffect(() => {
    chargerCatalogue()
      .then(({ cours: liste }) => setCours(liste.find((item) => String(item.id) === id) || null))
      .catch((erreurChargee) => setErreur(erreurChargee.message));
  }, [id]);

  useEffect(() => {
    const connexionRetablie = () => setEnLigne(true);
    const connexionPerdue = () => setEnLigne(false);
    window.addEventListener("online", connexionRetablie);
    window.addEventListener("offline", connexionPerdue);
    return () => {
      window.removeEventListener("online", connexionRetablie);
      window.removeEventListener("offline", connexionPerdue);
    };
  }, []);

  useEffect(() => {
    if (!cours) return;
    let actif = true;
    lirePdfEnregistre(cours.id)
      .then((reponse) => {
        if (actif) setPdfEnregistre(Boolean(reponse));
      })
      .catch((erreurLecture) => {
        if (actif) setErreur(erreurLecture.message);
      });
    return () => {
      actif = false;
    };
  }, [cours]);

  if (erreur) return <main className="contenu-page"><div className="alerte alerte-erreur">{erreur}</div></main>;
  if (!cours) return <main className="contenu-page"><p className="chargement-texte">Chargement du cours...</p></main>;

  const urlPdf = `/api/cours/${cours.id}/fichier`;

  return (
    <main className="contenu-page fiche-page">
      <Link className="retour" to="/">← Retour au catalogue</Link>
      <article className="fiche-cours">
        <div className="lecteur-pdf">
          {!enLigne && !pdfEnregistre ? (
            <div className="pdf-hors-ligne-indisponible">
              <span aria-hidden="true">⌁</span>
              <strong>Ce cours n’est pas enregistré.</strong>
              <p>Connectez-vous à internet pour l’ouvrir ou l’enregistrer.</p>
            </div>
          ) : (
            <iframe
              src={`${urlPdf}#toolbar=1&navpanes=0&view=FitH`}
              title={cours.titre}
            />
          )}
        </div>
        <aside className="details-cours">
          <h1>{cours.titre}</h1>
          <dl className="infos-cours">
            <dt>Taille</dt><dd>{formatTaille(cours.taille)}</dd>
          </dl>
          <ActionsPdf cours={cours} />
        </aside>
      </article>
    </main>
  );
}

