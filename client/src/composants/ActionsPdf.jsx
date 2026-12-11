import { useEffect, useState } from "react";
import { lireCoursEnregistre, telechargerPdfEnregistre } from "../services/catalogue-db";

function messageHorsLigne() {
  return "Ce cours n'est pas enregistré. Connectez-vous à internet pour l'ouvrir ou le télécharger.";
}

export default function ActionsPdf({ cours, compacte = false }) {
  const [enregistre, setEnregistre] = useState(false);
  const [erreur, setErreur] = useState("");
  const [action, setAction] = useState("");
  const urlPdf = `/api/cours/${cours.id}/fichier`;

  useEffect(() => {
    let actif = true;
    lireCoursEnregistre(cours.id)
      .then((sauvegarde) => {
        if (actif) setEnregistre(Boolean(sauvegarde));
      })
      .catch((erreurLecture) => {
        if (actif) setErreur(erreurLecture.message);
      });

    return () => {
      actif = false;
    };
  }, [cours.id]);

  function ouvrir() {
    setErreur("");
    if (!enregistre && !navigator.onLine) {
      setErreur(messageHorsLigne());
      return;
    }
    window.open(urlPdf, "_blank", "noopener,noreferrer");
  }

  async function telecharger() {
    setAction("telecharger");
    setErreur("");
    try {
      if (enregistre) {
        await telechargerPdfEnregistre(cours);
      } else if (navigator.onLine) {
        const lien = document.createElement("a");
        lien.href = `${urlPdf}?dl=1`;
        lien.download = "";
        document.body.appendChild(lien);
        lien.click();
        lien.remove();
      } else {
        throw new Error(messageHorsLigne());
      }
    } catch (erreurTelechargement) {
      setErreur(erreurTelechargement.message);
    } finally {
      setAction("");
    }
  }

  return (
    <div className={`actions-pdf${compacte ? " actions-pdf-compactes" : ""}`}>
      <div className="boutons-pdf">
        <button type="button" className="bouton bouton-principal" onClick={ouvrir}>
          Ouvrir
        </button>
        <button
          type="button"
          className="bouton bouton-secondaire"
          onClick={telecharger}
          disabled={action !== ""}
        >
          {action === "telecharger" ? "Préparation…" : "Télécharger"}
        </button>
      </div>
      {erreur && <p className="message-pdf message-pdf-erreur" role="alert">{erreur}</p>}
    </div>
  );
}
