import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { creerApercuPdf } from "../services/pdfApercu";
import ActionsPdf from "./ActionsPdf";

function formatTaille(octets) {
  if (!octets) return "Taille inconnue";
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`;
  return `${(octets / (1024 * 1024)).toFixed(1)} Mo`;
}

export default function CarteCours({ cours }) {
  const apercuRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [apercu, setApercu] = useState("");
  const [chargementApercu, setChargementApercu] = useState(true);
  const urlPdf = `/api/cours/${cours.id}/fichier`;

  useEffect(() => {
    const element = apercuRef.current;
    if (!element) return undefined;
    if (!("IntersectionObserver" in window)) {
      setVisible(true);
      return undefined;
    }

    const observateur = new IntersectionObserver(
      ([entree]) => {
        if (entree.isIntersecting) {
          setVisible(true);
          observateur.disconnect();
        }
      },
      { rootMargin: "180px" },
    );
    observateur.observe(element);
    return () => observateur.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    let actif = true;
    setChargementApercu(true);

    creerApercuPdf(urlPdf)
      .then((image) => {
        if (actif) setApercu(image);
      })
      .catch((erreurApercu) => {
        console.error("Impossible de générer l’aperçu de la première page :", erreurApercu);
        if (actif) setApercu("");
      })
      .finally(() => {
        if (actif) setChargementApercu(false);
      });

    return () => {
      actif = false;
    };
  }, [urlPdf, visible]);

  return (
    <article className="carte-cours">
      <Link ref={apercuRef} className="apercu-cours" to={`/cours/${cours.id}`} aria-label={`Voir ${cours.titre}`}>
        {chargementApercu ? (
          <div className="apercu-chargement" aria-label="Chargement de l'aperçu">
            <span className="spinner"></span>
          </div>
        ) : apercu ? (
          <img src={apercu} alt={`Première page de ${cours.titre}`} />
        ) : (
          <div className="apercu-indisponible">
            <span aria-hidden="true">PDF</span>
          </div>
        )}
        <span className="format-pdf">PDF</span>
      </Link>

      <div className="contenu-carte">
        <Link className="titre-carte" to={`/cours/${cours.id}`}>
          <h2>{cours.titre}</h2>
        </Link>
        <div className="meta-carte">
          <span>{formatTaille(cours.taille)}</span>
        </div>
        <ActionsPdf cours={cours} compacte />
      </div>
    </article>
  );
}

