import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import AdminUtilisateurs from "./AdminUtilisateurs";

const CLE_JETON = "numbib-admin-token";
const CLE_CHANGEMENT_INITIAL = "numbib-admin-password-change-required";

async function requeteAdmin(url, options = {}, jetonRemplacement) {
  const entetes = new Headers(options.headers || {});
  const jeton = jetonRemplacement || sessionStorage.getItem(CLE_JETON);
  if (jeton) entetes.set("Authorization", `Bearer ${jeton}`);
  if (options.body && !(options.body instanceof FormData)) {
    entetes.set("Content-Type", "application/json");
  }

  const reponse = await fetch(url, { ...options, headers: entetes });
  const resultat = reponse.status === 204 ? null : await reponse.json().catch(() => null);
  if (!reponse.ok) {
    if ((reponse.status === 401 || resultat?.code === "TOTP_REQUIRED") && !jetonRemplacement) {
      sessionStorage.removeItem(CLE_JETON);
    }
    throw new Error(resultat?.erreur || "La demande n'a pas pu aboutir.");
  }
  return resultat;
}

const formulaireVide = {
  titre: "",
};

function ConnexionAdmin({ apresConnexion, information, erreurInitiale }) {
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [codeDeuxFacteurs, setCodeDeuxFacteurs] = useState("");
  const [etapeDeuxFacteurs, setEtapeDeuxFacteurs] = useState("");
  const [jetonEtapeDeuxFacteurs, setJetonEtapeDeuxFacteurs] = useState("");
  const [secretDeuxFacteurs, setSecretDeuxFacteurs] = useState("");
  const [erreur, setErreur] = useState(erreurInitiale || "");
  const [informationAffichee, setInformationAffichee] = useState(information || "");
  const [chargement, setChargement] = useState(false);

  useEffect(() => {
    setInformationAffichee(information || "");
  }, [information]);

  useEffect(() => {
    if (!erreur && !informationAffichee) return undefined;
    const minuteur = window.setTimeout(() => {
      setErreur("");
      setInformationAffichee("");
    }, 3000);
    return () => window.clearTimeout(minuteur);
  }, [erreur, informationAffichee]);

  function terminerConnexion(resultat) {
    sessionStorage.setItem(CLE_JETON, resultat.jeton);
    sessionStorage.setItem(
      CLE_CHANGEMENT_INITIAL,
      String(Boolean(resultat.administrateur.changementInitialRequis)),
    );
    apresConnexion(resultat.administrateur);
  }

  async function connecter(evenement) {
    evenement.preventDefault();
    setErreur("");
    setInformationAffichee("");
    setChargement(true);
    sessionStorage.removeItem(CLE_JETON);
    sessionStorage.removeItem(CLE_CHANGEMENT_INITIAL);
    try {
      const resultat = await requeteAdmin("/api/admin/connexion", {
        method: "POST",
        body: JSON.stringify({ identifiant, motDePasse }),
      });
      setMotDePasse("");
      if (resultat.etapeDeuxFacteurs) {
        setJetonEtapeDeuxFacteurs(resultat.jetonEtapeDeuxFacteurs);
        if (resultat.etapeDeuxFacteurs === "configuration") {
          const configuration = await requeteAdmin(
            "/api/admin/2fa/configuration",
            {},
            resultat.jetonEtapeDeuxFacteurs,
          );
          setSecretDeuxFacteurs(configuration.secret);
        }
        setEtapeDeuxFacteurs(resultat.etapeDeuxFacteurs);
        return;
      }
      terminerConnexion(resultat);
    } catch (erreurConnexion) {
      setErreur(erreurConnexion.message);
    } finally {
      setChargement(false);
    }
  }

  async function validerDeuxFacteurs(evenement) {
    evenement.preventDefault();
    setErreur("");
    setChargement(true);
    try {
      const resultat = await requeteAdmin(
        `/api/admin/2fa/${etapeDeuxFacteurs}`,
        {
          method: "POST",
          body: JSON.stringify({ code: codeDeuxFacteurs }),
        },
        jetonEtapeDeuxFacteurs,
      );
      terminerConnexion(resultat);
    } catch (erreurVerification) {
      setErreur(erreurVerification.message);
      setCodeDeuxFacteurs("");
    } finally {
      setChargement(false);
    }
  }

  function annulerDeuxFacteurs() {
    setEtapeDeuxFacteurs("");
    setJetonEtapeDeuxFacteurs("");
    setSecretDeuxFacteurs("");
    setCodeDeuxFacteurs("");
    setMotDePasse("");
    setErreur("");
  }

  return (
    <main className="admin-connexion-page">
      <form
        className="admin-connexion"
        onSubmit={etapeDeuxFacteurs ? validerDeuxFacteurs : connecter}
        onInvalidCapture={(evenement) => {
          evenement.preventDefault();
          setErreur("Vérifiez les champs obligatoires avant de continuer.");
        }}
      >
        <Link className="admin-logo" to="/" aria-label="Retour au catalogue SavoirPlus">
          <img src="/icons/logo-site.png" alt="" />
        </Link>
        <span className="admin-surtitre">Espace sécurisé</span>
        <h1>Connexion à l’espace de gestion</h1>
        <p>Connectez-vous pour gérer la bibliothèque numérique.</p>
        {informationAffichee && <div className="admin-alerte admin-alerte-succes" role="status">{informationAffichee}</div>}
        {erreur && <div className="admin-alerte admin-alerte-erreur" role="alert">{erreur}</div>}
        {!etapeDeuxFacteurs ? (
          <>
            <label>
              Code utilisateur ou adresse e-mail
              <input type="text" autoComplete="username" required maxLength={190} value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} />
            </label>
            <label>
              Mot de passe
              <input type="password" autoComplete="current-password" required value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} />
            </label>
            <button className="admin-bouton admin-bouton-principal" disabled={chargement}>
              {chargement ? "Connexion..." : "Se connecter"}
            </button>
          </>
        ) : (
          <>
            <h2>{etapeDeuxFacteurs === "configuration" ? "Activer la double authentification" : "Vérification en deux étapes"}</h2>
            {etapeDeuxFacteurs === "configuration" ? (
              <>
                <p>Dans une application d’authentification, ajoutez un compte SavoirPlus et saisissez cette clé secrète :</p>
                <div className="admin-code-genere admin-cle-totp">{secretDeuxFacteurs}</div>
                <p>Choisissez le type de code temporel (TOTP), puis saisissez le code à 6 chiffres affiché par l’application.</p>
              </>
            ) : (
              <p>Ouvrez votre application d’authentification et saisissez le code actuel à 6 chiffres.</p>
            )}
            <label>
              Code de vérification
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={codeDeuxFacteurs}
                onChange={(e) => setCodeDeuxFacteurs(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
            </label>
            <button className="admin-bouton admin-bouton-principal" disabled={chargement || codeDeuxFacteurs.length !== 6}>
              {chargement ? "Vérification..." : "Valider le code"}
            </button>
            <button type="button" className="admin-bouton admin-bouton-secondaire" disabled={chargement} onClick={annulerDeuxFacteurs}>
              Annuler et revenir à la connexion
            </button>
          </>
        )}
        <Link className="admin-retour-site" to="/">← Retour au catalogue</Link>
      </form>
    </main>
  );
}

function Champ({ label, children }) {
  return <label className="admin-champ"><span>{label}</span>{children}</label>;
}

export default function Admin() {
  const [connecte, setConnecte] = useState(Boolean(sessionStorage.getItem(CLE_JETON)));
  const [changementInitialRequis, setChangementInitialRequis] = useState(
    sessionStorage.getItem(CLE_CHANGEMENT_INITIAL) === "true",
  );
  const [confirmation, setConfirmation] = useState(null);
  const [administrateur, setAdministrateur] = useState(null);
  const [vue, setVue] = useState("resume");
  const [cours, setCours] = useState([]);
  const [stats, setStats] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [nombreSuggestions, setNombreSuggestions] = useState(0);
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  const [informationConnexion, setInformationConnexion] = useState("");
  const [chargement, setChargement] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [coursModifie, setCoursModifie] = useState(null);
  const [formCours, setFormCours] = useState(formulaireVide);
  const [fichier, setFichier] = useState(null);
  const [reinitialiserCle, setReinitialiserCle] = useState(0);
  const minuteurRetour = useRef(null);

  const effacerRetour = useCallback(() => {
    if (minuteurRetour.current) window.clearTimeout(minuteurRetour.current);
    minuteurRetour.current = null;
    setMessage("");
    setErreur("");
  }, []);

  const afficherRetour = useCallback((type, texte) => {
    if (minuteurRetour.current) window.clearTimeout(minuteurRetour.current);
    setMessage(type === "succes" ? texte : "");
    setErreur(type === "erreur" ? texte : "");
    minuteurRetour.current = window.setTimeout(() => {
      setMessage("");
      setErreur("");
      minuteurRetour.current = null;
    }, 3000);
  }, []);

  const notifier = useCallback((texte) => {
    afficherRetour("succes", texte);
  }, [afficherRetour]);

  const signalerErreur = useCallback((texte) => {
    afficherRetour("erreur", texte);
  }, [afficherRetour]);

  function demanderConfirmation({ titre, texte, libelleConfirmer, action, messageAnnulation }) {
    effacerRetour();
    setConfirmation({ titre, texte, libelleConfirmer, action, messageAnnulation });
  }

  function refuserConfirmation() {
    const messageAnnulation = confirmation?.messageAnnulation;
    setConfirmation(null);
    if (messageAnnulation) signalerErreur(messageAnnulation);
  }

  async function validerConfirmation() {
    if (!confirmation) return;
    const { action } = confirmation;
    setConfirmation(null);
    try {
      await action();
    } catch (erreurAction) {
      signalerErreur(erreurAction instanceof Error ? erreurAction.message : "L'action demandée n'a pas pu aboutir.");
    }
  }

  const chargerDonnees = useCallback(async (operationEnregistree = false) => {
    setChargement(true);
    try {
      const [listeCours, statistiques, compte] = await Promise.all([
        requeteAdmin("/api/admin/cours"),
        requeteAdmin("/api/admin/stats"),
        requeteAdmin("/api/admin/compte"),
      ]);
      setCours(listeCours);
      setStats(statistiques);
      setAdministrateur(compte);
      return true;
    } catch (erreurChargee) {
      signalerErreur(
        operationEnregistree
          ? `L'opération a été enregistrée, mais l'actualisation a échoué : ${erreurChargee.message}`
          : erreurChargee.message,
      );
      if (!sessionStorage.getItem(CLE_JETON)) setConnecte(false);
      return false;
    } finally {
      setChargement(false);
    }
  }, [signalerErreur]);

  useEffect(() => {
    if (connecte && !changementInitialRequis) chargerDonnees();
  }, [connecte, changementInitialRequis, chargerDonnees]);

  useEffect(() => {
    if (!connecte || changementInitialRequis) return undefined;

    let actif = true;
    let requeteEnCours = false;
    let erreurSignalee = false;

    async function actualiserSuggestions() {
      if (requeteEnCours) return;
      requeteEnCours = true;
      try {
        if (vue === "suggestions") {
          const resultat = await requeteAdmin("/api/admin/suggestions");
          if (!actif) return;
          setSuggestions(resultat.suggestions);
          setNombreSuggestions(0);
          if (resultat.nonLues > 0) {
            await requeteAdmin("/api/admin/suggestions/lues", { method: "POST" });
            if (!actif) return;
          }
        } else {
          const resultat = await requeteAdmin("/api/admin/suggestions/compte");
          if (!actif) return;
          setNombreSuggestions(resultat.nombre);
        }
        erreurSignalee = false;
      } catch (erreurActualisation) {
        if (!actif) return;
        if (!sessionStorage.getItem(CLE_JETON)) {
          setConnecte(false);
          return;
        }
        if (!erreurSignalee) {
          signalerErreur(
            `Actualisation des suggestions impossible : ${erreurActualisation.message}`,
          );
          erreurSignalee = true;
        }
      } finally {
        requeteEnCours = false;
      }
    }

    actualiserSuggestions();
    const intervalle = window.setInterval(actualiserSuggestions, 5000);
    return () => {
      actif = false;
      window.clearInterval(intervalle);
    };
  }, [connecte, changementInitialRequis, vue, signalerErreur]);

  const coursFiltres = useMemo(() => {
    const terme = recherche.trim().toLocaleLowerCase("fr");
    if (!terme) return cours;
    return cours.filter((item) =>
      String(item.titre || "").toLocaleLowerCase("fr").includes(terme),
    );
  }, [cours, recherche]);

  function ouvrirCreationCours() {
    setCoursModifie(null);
    setFormCours(formulaireVide);
    setFichier(null);
    setReinitialiserCle((cle) => cle + 1);
    setVue("cours-formulaire");
  }

  function ouvrirModificationCours(item) {
    setCoursModifie(item);
    setFormCours({
      titre: item.titre,
    });
    setFichier(null);
    setReinitialiserCle((cle) => cle + 1);
    setVue("cours-formulaire");
  }

  async function enregistrerCours(evenement) {
    evenement.preventDefault();
    effacerRetour();
    if (!coursModifie && !fichier) {
      signalerErreur("Sélectionnez le fichier PDF du cours.");
      return;
    }

    const donnees = new FormData();
    Object.entries(formCours).forEach(([cle, valeur]) => donnees.append(cle, String(valeur)));
    if (fichier) donnees.append("fichier", fichier);

    try {
      await requeteAdmin(
        coursModifie ? `/api/admin/cours/${coursModifie.id}` : "/api/admin/cours",
        { method: coursModifie ? "PUT" : "POST", body: donnees },
      );
      const actualisationReussie = await chargerDonnees(true);
      setVue("cours");
      if (!actualisationReussie) return;
      notifier(coursModifie ? "Le cours a été mis à jour." : "Le cours a été ajouté.");
    } catch (erreurEnregistrement) {
      signalerErreur(erreurEnregistrement.message);
    }
  }

  function supprimerCours(item) {
    demanderConfirmation({
      titre: "Confirmer la suppression",
      texte: `Supprimer « ${item.titre} » et son fichier PDF ? Cette action est définitive.`,
      libelleConfirmer: "Supprimer le cours",
      messageAnnulation: "Suppression annulée.",
      action: async () => {
        await requeteAdmin(`/api/admin/cours/${item.id}`, { method: "DELETE" });
        if (await chargerDonnees(true)) notifier("Le cours et son PDF ont été supprimés.");
      },
    });
  }

  async function basculerPublication(item) {
    effacerRetour();
    const donnees = new FormData();
    donnees.append("titre", item.titre);
    donnees.append("publie", String(!item.publie));
    try {
      await requeteAdmin(`/api/admin/cours/${item.id}`, { method: "PUT", body: donnees });
      if (!(await chargerDonnees(true))) return;
      notifier(item.publie ? "Cours dépublié." : "Cours publié.");
    } catch (erreurPublication) {
      signalerErreur(erreurPublication.message);
    }
  }

  async function basculerEtoileSuggestion(suggestion) {
    effacerRetour();
    const etoile = !Boolean(suggestion.etoile);
    try {
      await requeteAdmin(`/api/admin/suggestions/${suggestion.id}/etoile`, {
        method: "PUT",
        body: JSON.stringify({ etoile }),
      });
      setSuggestions((actuelles) => actuelles.map((item) =>
        item.id === suggestion.id ? { ...item, etoile: Number(etoile) } : item,
      ));
      notifier(etoile ? "Suggestion marquée d’une étoile." : "Étoile retirée de la suggestion.");
    } catch (erreurEtoile) {
      signalerErreur(erreurEtoile.message);
    }
  }

  function viderSuggestions() {
    demanderConfirmation({
      titre: "Vider la boîte de suggestions",
      texte: "Supprimer définitivement toutes les suggestions ? Cette action est irréversible.",
      libelleConfirmer: "Tout supprimer",
      messageAnnulation: "Suppression des suggestions annulée.",
      action: async () => {
        await requeteAdmin("/api/admin/suggestions", { method: "DELETE" });
        setSuggestions([]);
        setNombreSuggestions(0);
        notifier("Toutes les suggestions ont été supprimées.");
      },
    });
  }

  async function changerMotDePasse(evenement) {
    evenement.preventDefault();
    const donnees = new FormData(evenement.currentTarget);
    effacerRetour();
    try {
      const resultat = await requeteAdmin("/api/admin/mot-de-passe", {
        method: "POST",
        body: JSON.stringify({
          ancienMotDePasse: donnees.get("ancien"),
          nouveauMotDePasse: donnees.get("nouveau"),
        }),
      });
      sessionStorage.removeItem(CLE_JETON);
      sessionStorage.removeItem(CLE_CHANGEMENT_INITIAL);
      setInformationConnexion(resultat.message);
      setConnecte(false);
      setChangementInitialRequis(false);
      setErreur("");
    } catch (erreurMotDePasse) {
      signalerErreur(erreurMotDePasse.message);
    }
  }

  function seDeconnecter() {
    effacerRetour();
    sessionStorage.removeItem(CLE_JETON);
    sessionStorage.removeItem(CLE_CHANGEMENT_INITIAL);
    setConnecte(false);
    setAdministrateur(null);
    setVue("resume");
    setInformationConnexion("Déconnexion effectuée.");
  }

  function demanderDeconnexion() {
    demanderConfirmation({
      titre: "Confirmer la déconnexion",
      texte: "Voulez-vous vraiment vous déconnecter de votre espace administrateur ?",
      libelleConfirmer: "Me déconnecter",
      messageAnnulation: "Déconnexion annulée.",
      action: seDeconnecter,
    });
  }

  useEffect(() => () => {
    if (minuteurRetour.current) window.clearTimeout(minuteurRetour.current);
  }, []);

  if (!connecte) {
    return (
      <ConnexionAdmin
        apresConnexion={(admin) => {
          setAdministrateur(admin);
          setInformationConnexion("");
          effacerRetour();
          setChangementInitialRequis(Boolean(admin.changementInitialRequis));
          setConnecte(true);
          if (!admin.changementInitialRequis) notifier("Connexion administrateur réussie.");
        }}
        information={informationConnexion}
        erreurInitiale={erreur}
      />
    );
  }

  if (changementInitialRequis) {
    return (
      <main className="admin-connexion-page">
        <form
          className="admin-connexion"
          onSubmit={changerMotDePasse}
          onInvalidCapture={(evenement) => {
            evenement.preventDefault();
            signalerErreur("Vérifiez le mot de passe et sa longueur minimale de 16 caractères.");
          }}
        >
          <span className="admin-surtitre">Première connexion</span>
          <h1>Protégez votre compte</h1>
          <p>Un nouveau mot de passe est obligatoire avant tout accès à l’administration.</p>
          {erreur && <div className="admin-alerte admin-alerte-erreur" role="alert">{erreur}</div>}
          <Champ label="Mot de passe initial">
            <input name="ancien" type="password" required autoComplete="current-password" />
          </Champ>
          <Champ label="Nouveau mot de passe (16 caractères minimum)">
            <input name="nouveau" type="password" required minLength={16} autoComplete="new-password" />
          </Champ>
          <button className="admin-bouton admin-bouton-principal">Changer le mot de passe</button>
        </form>
      </main>
    );
  }

  return (
    <div className="admin-application">
      <aside className="admin-barre-laterale">
        <Link className="admin-identite" to="/">
          <img className="admin-logo" src="/icons/logo-site.png" alt="" />
          <span>SavoirPlus<small>Administration</small></span>
        </Link>
        <nav className="admin-navigation" aria-label="Administration">
          <button className={vue === "resume" ? "actif" : ""} onClick={() => setVue("resume")}><img src="/icons/admin-house.png" alt="" aria-hidden="true" />Dashboard</button>
          {administrateur?.role === "administrateur" && (
            <button className={vue === "utilisateurs" ? "actif" : ""} onClick={() => { effacerRetour(); setVue("utilisateurs"); }}>
              <span className="admin-utilisateurs-icone" aria-hidden="true">
                <img src="/icons/admin-users.png" alt="" />
              </span>
              Utilisateurs
            </button>
          )}
          <button className={vue.startsWith("cours") ? "actif" : ""} onClick={() => setVue("cours")}><img src="/icons/admin-cours.png" alt="" aria-hidden="true" />Gestion des cours</button>
          <button
            className={vue === "suggestions" ? "actif" : ""}
            onClick={() => { effacerRetour(); setNombreSuggestions(0); setVue("suggestions"); }}
            aria-label={`${nombreSuggestions} suggestion${nombreSuggestions === 1 ? "" : "s"} reçue${nombreSuggestions === 1 ? "" : "s"}`}
          >
            <span className="admin-suggestion-icone" aria-hidden="true">
              <img src="/icons/admin-suggestions.png" alt="" />
              {nombreSuggestions > 0 && (
                <span className="admin-suggestion-badge">
                  {nombreSuggestions > 99 ? "99+" : nombreSuggestions}
                </span>
              )}
            </span>
            Suggestions
          </button>
          <button className={vue === "parametres" ? "actif" : ""} onClick={() => setVue("parametres")}><img src="/icons/admin-settings.png" alt="" aria-hidden="true" />Paramètres</button>
        </nav>
        <button type="button" className="admin-deconnexion" onClick={demanderDeconnexion}><img src="/icons/admin-log-out.png" alt="" aria-hidden="true" />Déconnexion</button>
        <div className="admin-profil">
          <span className="admin-avatar">{(administrateur?.email || "A").slice(0, 1).toUpperCase()}</span>
          <span className="admin-email">
            {administrateur?.email || "Administrateur"}
            <small>{administrateur?.role === "utilisateur" ? "Utilisateur" : "Administrateur"}</small>
          </span>
        </div>
      </aside>

      <main className="admin-principal">
        <header className="admin-haut">
          <div>
            <h1>{vue === "resume" ? "Dashboard" : vue === "utilisateurs" ? "Utilisateurs" : vue === "cours-formulaire" ? (coursModifie ? "Modifier un cours" : "Ajouter un cours") : vue === "cours" ? "Gestion des cours" : vue === "suggestions" ? "Suggestions" : "Paramètres"}</h1>
          </div>
        </header>

        {erreur && <div className="admin-alerte admin-alerte-erreur" role="alert">{erreur}</div>}
        {message && <div className="admin-alerte admin-alerte-succes" role="status">{message}</div>}
        {chargement && <div className="admin-chargement">Actualisation des données…</div>}

        {vue === "resume" && (
          <section className="admin-vue">
            <div className="admin-bienvenue">
              <div className="admin-bienvenue-contenu"><h2>Bonjour{administrateur?.email ? `, ${administrateur.email.split("@")[0]}` : ""}</h2><p>Gérez vos cours et suivez l’activité de la bibliothèque.</p></div>
            </div>
            <div className="admin-indicateurs">
              <article><span className="indicateur-icone bleu">▤</span><div><small>Total des cours</small><strong>{stats?.nombre_cours ?? "—"}</strong></div></article>
              <article><span className="indicateur-icone vert">↓</span><div><small>Téléchargements</small><strong>{stats?.total_telechargements ?? "—"}</strong></div></article>
              <article><span className="indicateur-icone orange">◉</span><div><small>Cours publiés</small><strong>{cours.filter((item) => item.publie).length}</strong></div></article>
            </div>
            <div className="admin-panneau">
              <div className="admin-panneau-entete"><div><h2>Cours récemment modifiés</h2><p>Accès rapide aux derniers supports ajoutés.</p></div><button className="admin-lien-bouton" onClick={() => setVue("cours")}>Voir tous les cours →</button></div>
              <TableCours cours={cours.slice(0, 5)} modifier={ouvrirModificationCours} publication={basculerPublication} supprimer={supprimerCours} />
            </div>
            <div className="admin-panneaux-bas">
              <div className="admin-panneau admin-panneau-populaire">
                <div className="admin-panneau-entete"><div><h2>Les plus téléchargés</h2><p>Supports les plus consultés.</p></div></div>
                <Classement liste={stats?.plus_telecharges || []} />
              </div>
            </div>
          </section>
        )}

        {vue === "cours" && (
          <section className="admin-vue admin-panneau">
            <div className="admin-panneau-entete admin-entete-cours">
              <div><h2>Catalogue des cours</h2><p>{cours.length} support{cours.length === 1 ? "" : "s"} au total</p></div>
              <button className="admin-bouton admin-bouton-principal" onClick={ouvrirCreationCours}>＋ Ajouter un cours</button>
            </div>
            <div className="admin-outils-tableau">
              <label className="admin-recherche">
                <img src="/icons/search.png" alt="" />
                <input
                  type="search"
                  placeholder="Rechercher un cours..."
                  aria-label="Rechercher un cours"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                />
              </label>
              <span>{coursFiltres.length} résultat{coursFiltres.length === 1 ? "" : "s"}</span>
            </div>
            <TableCours cours={coursFiltres} modifier={ouvrirModificationCours} publication={basculerPublication} supprimer={supprimerCours} />
          </section>
        )}

        {vue === "utilisateurs" && administrateur?.role === "administrateur" && (
          <AdminUtilisateurs
            requeteAdmin={requeteAdmin}
            notifier={notifier}
            signalerErreur={signalerErreur}
            demanderConfirmation={demanderConfirmation}
          />
        )}

        {vue === "cours-formulaire" && (
          <section className="admin-vue admin-panneau">
            <div className="admin-panneau-entete"><div><h2>{coursModifie ? "Modifier les informations" : "Nouveau support de cours"}</h2><p>Les champs marqués d’un astérisque sont obligatoires.</p></div></div>
            <form
              className="admin-form-cours"
              onSubmit={enregistrerCours}
              onInvalidCapture={(evenement) => {
                evenement.preventDefault();
                signalerErreur("Renseignez les champs obligatoires et sélectionnez un PDF valide.");
              }}
            >
              <div className="admin-form-grille">
                <Champ label="Titre du cours *"><input required maxLength={255} value={formCours.titre} onChange={(e) => setFormCours({ ...formCours, titre: e.target.value })} /></Champ>
                <div className="admin-colonne-large">
                  <Champ label={coursModifie ? "Remplacer le PDF (facultatif)" : "Fichier PDF *"}>
                    <input key={reinitialiserCle} type="file" accept="application/pdf,.pdf" required={!coursModifie} onChange={(e) => setFichier(e.target.files?.[0] || null)} />
                  </Champ>
                  <small className="admin-aide">{coursModifie ? `Fichier actuel : ${coursModifie.fichier_nom}. ` : ""}PDF uniquement, 50 Mo maximum.</small>
                </div>
              </div>
              <div className="admin-actions-form"><button type="button" className="admin-bouton admin-bouton-secondaire" onClick={() => { setVue("cours"); signalerErreur(coursModifie ? "Modification annulée." : "Ajout annulé."); }}>Annuler</button><button className="admin-bouton admin-bouton-principal">{coursModifie ? "Enregistrer les modifications" : "Ajouter le cours"}</button></div>
            </form>
          </section>
        )}

        {vue === "suggestions" && (
          <section className="admin-vue admin-panneau admin-suggestions">
            <div className="admin-panneau-entete admin-suggestions-entete">
              <div>
                <h2>Suggestions des étudiants</h2>
                <p>Les nouveaux messages apparaissent automatiquement.</p>
              </div>
              <button
                type="button"
                className="admin-bouton admin-bouton-danger admin-bouton-vider-suggestions"
                onClick={viderSuggestions}
                disabled={!suggestions.length}
              >
                <img src="/icons/admin-delete.png" alt="" aria-hidden="true" />
                Vider la boîte
              </button>
            </div>
            {suggestions.length ? (
              <div className="admin-suggestions-liste">
                {suggestions.map((suggestion) => (
                  <article
                    className={`admin-suggestion ${suggestion.etoile ? "est-etoilee" : ""}`}
                    key={suggestion.id}
                  >
                    <div className="admin-suggestion-entete">
                      <time dateTime={suggestion.created_at}>
                        {new Date(suggestion.created_at).toLocaleString("fr-FR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </time>
                      <button
                        type="button"
                        className={`admin-suggestion-favori ${suggestion.etoile ? "active" : ""}`}
                        aria-label={suggestion.etoile ? "Retirer l’étoile" : "Marquer d’une étoile"}
                        aria-pressed={Boolean(suggestion.etoile)}
                        onClick={() => basculerEtoileSuggestion(suggestion)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="m12 3.5 2.65 5.37 5.93.86-4.29 4.18 1.01 5.9L12 17.02l-5.3 2.79 1.01-5.9-4.29-4.18 5.93-.86L12 3.5Z" />
                        </svg>
                      </button>
                    </div>
                    <p>{suggestion.message}</p>
                  </article>
                ))}
              </div>
            ) : (
              <div className="admin-vide">Aucune suggestion reçue pour le moment.</div>
            )}
          </section>
        )}

        {vue === "parametres" && (
          <section className="admin-vue admin-panneau admin-securite">
            <div className="admin-panneau-entete"><div><h2>Informations du compte</h2><p>Votre profil administrateur SavoirPlus.</p></div></div>
            <dl className="admin-informations-compte">
              {administrateur?.codeUtilisateur && (
                <>
                  <dt>Code utilisateur</dt>
                  <dd>{administrateur.codeUtilisateur}</dd>
                </>
              )}
              <dt>Adresse e-mail</dt>
              <dd>{administrateur?.email || "Chargement…"}</dd>
              {administrateur?.role === "administrateur" && (
                <>
                  <dt>Double authentification</dt>
                  <dd>Activée avec une application TOTP</dd>
                </>
              )}
            </dl>
            <div className="admin-panneau-entete admin-entete-mot-de-passe"><div><h2>Changer le mot de passe</h2><p>Choisissez un mot de passe d’au moins 16 caractères.</p></div></div>
            <form
              onSubmit={changerMotDePasse}
              onInvalidCapture={(evenement) => {
                evenement.preventDefault();
                signalerErreur("Vérifiez les mots de passe et leur longueur minimale de 16 caractères.");
              }}
            >
              <Champ label="Mot de passe actuel"><input name="ancien" type="password" required autoComplete="current-password" /></Champ>
              <Champ label="Nouveau mot de passe"><input name="nouveau" type="password" required minLength={16} autoComplete="new-password" /></Champ>
              <button className="admin-bouton admin-bouton-principal">Mettre à jour le mot de passe</button>
            </form>
          </section>
        )}
      </main>
      {confirmation && (
        <div
          className="admin-confirmation-fond"
          onMouseDown={(evenement) => {
            if (evenement.target === evenement.currentTarget) refuserConfirmation();
          }}
        >
          <section
            className="admin-confirmation"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-confirmation-titre"
            onKeyDown={(evenement) => {
              if (evenement.key === "Escape") refuserConfirmation();
            }}
          >
            <h2 id="admin-confirmation-titre">{confirmation.titre}</h2>
            <p>{confirmation.texte}</p>
            <div className="admin-confirmation-actions">
              <button type="button" className="admin-bouton admin-bouton-secondaire" autoFocus onClick={refuserConfirmation}>Annuler</button>
              <button type="button" className="admin-bouton admin-bouton-danger" onClick={validerConfirmation}>{confirmation.libelleConfirmer}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function TableCours({ cours, modifier, publication, supprimer }) {
  if (!cours.length) return <div className="admin-vide">Aucun cours à afficher.</div>;
  return (
    <div className="admin-tableau-conteneur">
      <table className="admin-tableau">
        <thead><tr><th>Titre du cours</th><th>Téléchargements</th><th>État</th><th>Actions</th></tr></thead>
        <tbody>
          {cours.map((item) => (
            <tr key={item.id}>
              <td><strong>{item.titre}</strong><small>{item.fichier_nom}</small></td>
              <td>{item.nb_telechargements}</td>
              <td><span className={`admin-statut ${item.publie ? "publie" : "brouillon"}`}>{item.publie ? "Publié" : "Masqué"}</span></td>
              <td><div className="admin-actions-ligne"><button onClick={() => modifier(item)}>Modifier</button><button onClick={() => publication(item)}>{item.publie ? "Masquer" : "Publier"}</button><button className="danger" onClick={() => supprimer(item)}>Supprimer</button></div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Classement({ liste }) {
  if (!liste.length) return <div className="admin-vide">Les statistiques apparaîtront après les premiers téléchargements.</div>;
  return <ol className="admin-classement">{liste.map((item, index) => <li key={item.id}><span className="classement-numero">{String(index + 1).padStart(2, "0")}</span><span className="classement-titre"><strong>{item.titre}</strong></span><strong>{item.nb_telechargements}<small> téléchargements</small></strong></li>)}</ol>;
}
