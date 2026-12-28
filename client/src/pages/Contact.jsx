import { useEffect, useRef, useState } from "react";

const numeroWhatsApp = "224623841149";
const messageWhatsApp = "Bonjour, je vous contacte depuis le site SavoirPlus.";
const lienWhatsApp = `https://wa.me/${numeroWhatsApp}?text=${encodeURIComponent(messageWhatsApp)}`;

export default function Contact() {
  const [message, setMessage] = useState("");
  const [retour, setRetour] = useState(null);
  const [chargement, setChargement] = useState(false);
  const minuteurRetour = useRef(null);

  function effacerRetour() {
    if (minuteurRetour.current) window.clearTimeout(minuteurRetour.current);
    minuteurRetour.current = null;
    setRetour(null);
  }

  function afficherRetour(type, texte) {
    if (minuteurRetour.current) window.clearTimeout(minuteurRetour.current);
    setRetour({ type, texte });
    minuteurRetour.current = window.setTimeout(() => {
      setRetour(null);
      minuteurRetour.current = null;
    }, 3000);
  }

  useEffect(() => () => {
    if (minuteurRetour.current) window.clearTimeout(minuteurRetour.current);
  }, []);

  async function envoyerSuggestion(evenement) {
    evenement.preventDefault();
    effacerRetour();
    setChargement(true);

    try {
      const reponse = await fetch("/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const resultat = await reponse.json().catch(() => null);
      if (!reponse.ok) {
        throw new Error(resultat?.erreur || "La suggestion n'a pas pu être envoyée.");
      }

      setMessage("");
      afficherRetour("succes", resultat?.message || "Suggestion envoyée.");
    } catch (erreur) {
      afficherRetour(
        "erreur",
        erreur instanceof Error ? erreur.message : "La suggestion n'a pas pu être envoyée.",
      );
    } finally {
      setChargement(false);
    }
  }

  function annulerSaisie() {
    setMessage("");
    afficherRetour("info", "Saisie annulée.");
  }

  return (
    <main className="contenu-page page-simple page-contact">
      {retour && (
        <div
          className={`contact-retour contact-retour-${retour.type}`}
          role={retour.type === "erreur" ? "alert" : "status"}
        >
          {retour.texte}
        </div>
      )}
      <p className="surtitre">SavoirPlus</p>
      <h1>Contact</h1>
      <p>Partagez une suggestion ou une remarque pour aider SavoirPlus à améliorer sa bibliothèque.</p>
      <form className="form-contact" onSubmit={envoyerSuggestion}>
        <label className="contact-champ">
          <span>Votre suggestion</span>
          <textarea
            required
            maxLength={2000}
            rows={8}
            value={message}
            onChange={(evenement) => setMessage(evenement.target.value)}
            placeholder="Écrivez votre suggestion ici..."
          />
        </label>
        <div className="contact-actions">
          <button type="button" className="contact-annuler" onClick={annulerSaisie} disabled={chargement}>
            Annuler
          </button>
          <button type="submit" className="contact-envoyer" disabled={chargement}>
            {chargement ? "Envoi..." : "Envoyer"}
          </button>
        </div>
      </form>
      <section className="contact-whatsapp">
        <p>Ecrivez sur WhatsApp</p>
        <a href={lienWhatsApp} target="_blank" rel="noopener noreferrer">
          Taper pour ouvrir WhatsApp 
        </a>
      </section>
    </main>
  );
}
