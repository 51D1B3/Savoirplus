import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

export default function ControlesPwa() {
  const [enLigne, setEnLigne] = useState(navigator.onLine);
  const [evenementInstallation, setEvenementInstallation] = useState(null);
  const [aideIphone, setAideIphone] = useState(false);
  const [installationFaite, setInstallationFaite] = useState(false);
  const {
    needRefresh: [nouvelleVersion, definirNouvelleVersion],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisterError(erreur) {
      console.error("Impossible d'enregistrer le service worker :", erreur);
    },
  });

  useEffect(() => {
    const connexionRetablie = () => setEnLigne(true);
    const connexionPerdue = () => setEnLigne(false);
    const installationDisponible = (evenement) => {
      evenement.preventDefault();
      setEvenementInstallation(evenement);
    };
    const installationTerminee = () => {
      setInstallationFaite(true);
      setEvenementInstallation(null);
      setAideIphone(false);
    };

    window.addEventListener("online", connexionRetablie);
    window.addEventListener("offline", connexionPerdue);
    window.addEventListener("beforeinstallprompt", installationDisponible);
    window.addEventListener("appinstalled", installationTerminee);

    return () => {
      window.removeEventListener("online", connexionRetablie);
      window.removeEventListener("offline", connexionPerdue);
      window.removeEventListener("beforeinstallprompt", installationDisponible);
      window.removeEventListener("appinstalled", installationTerminee);
    };
  }, []);

  const iphone =
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const dejaInstallee =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean(navigator.standalone) ||
    installationFaite;

  async function installer() {
    if (!evenementInstallation) return;
    await evenementInstallation.prompt();
    await evenementInstallation.userChoice;
    setEvenementInstallation(null);
  }

  return (
    <>
      {!enLigne && (
        <div className="bandeau-hors-ligne" role="status">
          <strong>Vous êtes hors ligne.</strong>
          <span>Le catalogue et vos cours enregistrés restent disponibles.</span>
        </div>
      )}

      {nouvelleVersion && (
        <div className="notification-pwa notification-mise-a-jour" role="status">
          <span>Une nouvelle version est disponible.</span>
          <button type="button" onClick={() => updateServiceWorker(true)}>Actualiser</button>
          <button
            type="button"
            className="fermer-notification-pwa"
            onClick={() => definirNouvelleVersion(false)}
            aria-label="Fermer"
          >
            ×
          </button>
        </div>
      )}

      {!dejaInstallee && evenementInstallation && (
        <button className="invitation-installation" type="button" onClick={installer}>
          Installer l’application
        </button>
      )}

      {!dejaInstallee && iphone && (
        <div className="aide-installation-iphone">
          <button
            type="button"
            className="invitation-installation"
            onClick={() => setAideIphone(!aideIphone)}
          >
            Installer l’application
          </button>
          {aideIphone && (
            <div className="bulle-installation">
              <button type="button" aria-label="Fermer l’aide" onClick={() => setAideIphone(false)}>×</button>
              <strong>Ajouter SavoirPlus à l’écran d’accueil</strong>
              <span>Dans Safari, touchez <b>Partager</b>, puis <b>Sur l’écran d’accueil</b>.</span>
            </div>
          )}
        </div>
      )}
    </>
  );
}
