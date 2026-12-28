import { useCallback, useEffect, useState } from "react";

function genererMotDePasse() {
  const groupes = [
    "ABCDEFGHJKLMNPQRSTUVWXYZ",
    "abcdefghijkmnpqrstuvwxyz",
    "23456789",
    "!@#$%&*+-_?",
  ];
  const caracteres = groupes.join("");
  const aleatoires = new Uint32Array(24);
  window.crypto.getRandomValues(aleatoires);
  const motDePasse = groupes.map((groupe, index) => groupe[aleatoires[index] % groupe.length]);

  for (let index = groupes.length; index < aleatoires.length; index += 1) {
    motDePasse.push(caracteres[aleatoires[index] % caracteres.length]);
  }
  for (let index = motDePasse.length - 1; index > 0; index -= 1) {
    const aleatoire = window.crypto.getRandomValues(new Uint32Array(1))[0] % (index + 1);
    [motDePasse[index], motDePasse[aleatoire]] = [motDePasse[aleatoire], motDePasse[index]];
  }
  return motDePasse.join("");
}

function ChampUtilisateur({ label, children }) {
  return <label className="admin-champ"><span>{label}</span>{children}</label>;
}

export default function AdminUtilisateurs({
  requeteAdmin,
  notifier,
  signalerErreur,
  demanderConfirmation,
}) {
  const [utilisateurs, setUtilisateurs] = useState([]);
  const [etape, setEtape] = useState("");
  const [chargement, setChargement] = useState(false);
  const [nom, setNom] = useState("");
  const [prenom, setPrenom] = useState("");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [cible, setCible] = useState(null);
  const [formulaireEdition, setFormulaireEdition] = useState({ nom: "", prenom: "", email: "" });

  const chargerUtilisateurs = useCallback(async () => {
    const resultat = await requeteAdmin("/api/admin/utilisateurs");
    setUtilisateurs(resultat);
  }, [requeteAdmin]);

  async function actualiserListeApresModification() {
    try {
      await chargerUtilisateurs();
    } catch (erreur) {
      signalerErreur(`Modification enregistrée, mais la liste n’a pas pu être actualisée : ${erreur.message}`);
    }
  }

  useEffect(() => {
    chargerUtilisateurs().catch((erreur) => signalerErreur(erreur.message));
  }, [chargerUtilisateurs, signalerErreur]);

  function commencerCreation() {
    setNom("");
    setPrenom("");
    setCode("");
    setEmail("");
    setMotDePasse("");
    setEtape("noms");
  }

  function fermerDialogue() {
    setEtape("");
    setMotDePasse("");
  }

  async function validerIdentite(evenement) {
    evenement.preventDefault();
    setChargement(true);
    try {
      const resultat = await requeteAdmin("/api/admin/utilisateurs/code", {
        method: "POST",
        body: JSON.stringify({ nom, prenom }),
      });
      setCode(resultat.codeUtilisateur);
      setEtape("code");
    } catch (erreur) {
      signalerErreur(erreur.message);
    } finally {
      setChargement(false);
    }
  }

  function continuerVersIdentifiants() {
    try {
      setMotDePasse(genererMotDePasse());
      setEmail("");
      setEtape("identifiants");
    } catch {
      signalerErreur("La génération sécurisée du mot de passe n’est pas disponible dans ce navigateur.");
    }
  }

  async function creerUtilisateur(evenement) {
    evenement.preventDefault();
    setChargement(true);
    try {
      await requeteAdmin("/api/admin/utilisateurs", {
        method: "POST",
        body: JSON.stringify({ nom, prenom, codeUtilisateur: code, email, motDePasse }),
      });
      notifier("Le compte utilisateur a été créé.");
      setEtape("identifiants-crees");
      await actualiserListeApresModification();
    } catch (erreur) {
      signalerErreur(erreur.message);
    } finally {
      setChargement(false);
    }
  }

  function ouvrirEdition(utilisateur) {
    setCible(utilisateur);
    setFormulaireEdition({
      nom: utilisateur.nom,
      prenom: utilisateur.prenom,
      email: utilisateur.email,
    });
    setEtape("modifier");
  }

  async function enregistrerEdition(evenement) {
    evenement.preventDefault();
    setChargement(true);
    try {
      await requeteAdmin(`/api/admin/utilisateurs/${cible.id}`, {
        method: "PUT",
        body: JSON.stringify(formulaireEdition),
      });
      fermerDialogue();
      notifier("Le compte utilisateur a été modifié.");
      await actualiserListeApresModification();
    } catch (erreur) {
      signalerErreur(erreur.message);
    } finally {
      setChargement(false);
    }
  }

  function changerActivation(utilisateur) {
    const actif = Number(utilisateur.actif) !== 1;
    demanderConfirmation({
      titre: actif ? "Réactiver ce compte ?" : "Désactiver ce compte ?",
      texte: actif
        ? `Le compte de ${utilisateur.prenom} ${utilisateur.nom} pourra de nouveau se connecter.`
        : `Le compte de ${utilisateur.prenom} ${utilisateur.nom} ne pourra plus se connecter.`,
      libelleConfirmer: actif ? "Réactiver" : "Désactiver",
      action: async () => {
        await requeteAdmin(`/api/admin/utilisateurs/${utilisateur.id}/actif`, {
          method: "PUT",
          body: JSON.stringify({ actif }),
        });
        notifier(actif ? "Compte réactivé." : "Compte désactivé.");
        await actualiserListeApresModification();
      },
    });
  }

  function supprimerUtilisateur(utilisateur) {
    demanderConfirmation({
      titre: "Supprimer ce compte ?",
      texte: `Le compte de ${utilisateur.prenom} ${utilisateur.nom} sera supprimé définitivement.`,
      libelleConfirmer: "Supprimer le compte",
      action: async () => {
        await requeteAdmin(`/api/admin/utilisateurs/${utilisateur.id}`, { method: "DELETE" });
        notifier("Le compte utilisateur a été supprimé.");
        await actualiserListeApresModification();
      },
    });
  }

  const nomComplet = `${prenom} ${nom}`.trim();

  return (
    <>
      <section className="admin-vue admin-panneau admin-utilisateurs">
        <div className="admin-panneau-entete">
          <div>
            <h2>Comptes utilisateurs</h2>
            <p>Les comptes peuvent gérer la bibliothèque, mais pas les utilisateurs.</p>
          </div>
          <button type="button" className="admin-bouton admin-bouton-principal" onClick={commencerCreation}>
            Créer un utilisateur
          </button>
        </div>

        {utilisateurs.length ? (
          <div className="admin-utilisateurs-liste">
            {utilisateurs.map((utilisateur) => (
              <article className="admin-utilisateur" key={utilisateur.id}>
                <div className="admin-utilisateur-infos">
                  <strong>{utilisateur.prenom} {utilisateur.nom}</strong>
                  <span>Code : <b>{utilisateur.codeUtilisateur}</b></span>
                  <span>{utilisateur.email}</span>
                  <small className={Number(utilisateur.actif) === 1 ? "actif" : "desactive"}>
                    {Number(utilisateur.actif) === 1 ? "Actif" : "Désactivé"}
                  </small>
                </div>
                <div className="admin-utilisateur-actions">
                  <button type="button" onClick={() => ouvrirEdition(utilisateur)}>Modifier</button>
                  <button type="button" onClick={() => changerActivation(utilisateur)}>
                    {Number(utilisateur.actif) === 1 ? "Désactiver" : "Réactiver"}
                  </button>
                  <button type="button" className="danger" onClick={() => supprimerUtilisateur(utilisateur)}>
                    Supprimer
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="admin-vide">Aucun compte utilisateur pour le moment.</div>
        )}
      </section>

      {etape && (
        <div className="admin-confirmation-fond">
          <section className="admin-dialogue-utilisateur" role="dialog" aria-modal="true">
            {etape === "noms" && (
              <form onSubmit={validerIdentite}>
                <h2>Créer un utilisateur</h2>
                <p>Renseignez son nom et son prénom pour générer son code utilisateur.</p>
                <div className="admin-dialogue-champs">
                  <ChampUtilisateur label="Nom">
                    <input required maxLength={100} value={nom} onChange={(e) => setNom(e.target.value)} />
                  </ChampUtilisateur>
                  <ChampUtilisateur label="Prénom">
                    <input required maxLength={100} value={prenom} onChange={(e) => setPrenom(e.target.value)} />
                  </ChampUtilisateur>
                </div>
                <div className="admin-confirmation-actions">
                  <button type="button" className="admin-bouton admin-bouton-secondaire" onClick={fermerDialogue}>Annuler</button>
                  <button className="admin-bouton admin-bouton-principal" disabled={chargement}>
                    {chargement ? "Génération..." : "Valider"}
                  </button>
                </div>
              </form>
            )}

            {etape === "code" && (
              <>
                <h2>Code utilisateur généré</h2>
                <p>Le code utilisateur de <strong>{nomComplet}</strong> est :</p>
                <div className="admin-code-genere">{code}</div>
                <div className="admin-confirmation-actions">
                  <button type="button" className="admin-bouton admin-bouton-principal" onClick={continuerVersIdentifiants}>OK</button>
                </div>
              </>
            )}

            {etape === "identifiants" && (
              <form onSubmit={creerUtilisateur}>
                <h2>Informations du compte</h2>
                <p>Le mot de passe généré sera affiché après la création pour que vous puissiez le transmettre.</p>
                <div className="admin-dialogue-champs">
                  <ChampUtilisateur label="Code utilisateur">
                    <input value={code} readOnly />
                  </ChampUtilisateur>
                  <ChampUtilisateur label="Adresse e-mail">
                    <input type="email" required maxLength={190} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </ChampUtilisateur>
                  <ChampUtilisateur label="Mot de passe généré">
                    <input value={motDePasse} readOnly autoComplete="new-password" />
                  </ChampUtilisateur>
                </div>
                <button type="button" className="admin-lien-bouton admin-generer-mot-de-passe" onClick={() => setMotDePasse(genererMotDePasse())}>
                  Générer un autre mot de passe
                </button>
                <div className="admin-confirmation-actions">
                  <button type="button" className="admin-bouton admin-bouton-secondaire" onClick={() => setEtape("code")}>Retour</button>
                  <button className="admin-bouton admin-bouton-principal" disabled={chargement}>
                    {chargement ? "Création..." : "Créer le compte"}
                  </button>
                </div>
              </form>
            )}

            {etape === "identifiants-crees" && (
              <>
                <h2>Compte créé</h2>
                <p>Transmettez ces identifiants à l’utilisateur. Le mot de passe ne sera plus affiché après fermeture.</p>
                <p><strong>Code utilisateur :</strong> {code}</p>
                <p><strong>E-mail :</strong> {email}</p>
                <ChampUtilisateur label="Mot de passe temporaire">
                  <input value={motDePasse} readOnly />
                </ChampUtilisateur>
                <p className="admin-aide">L’utilisateur pourra changer ce mot de passe dans Paramètres.</p>
                <div className="admin-confirmation-actions">
                  <button type="button" className="admin-bouton admin-bouton-principal" onClick={fermerDialogue}>OK</button>
                </div>
              </>
            )}

            {etape === "modifier" && (
              <form onSubmit={enregistrerEdition}>
                <h2>Modifier le compte utilisateur</h2>
                <p>Code utilisateur : <strong>{cible?.codeUtilisateur}</strong> (il ne peut pas être modifié).</p>
                <div className="admin-dialogue-champs">
                  <ChampUtilisateur label="Nom">
                    <input required maxLength={100} value={formulaireEdition.nom} onChange={(e) => setFormulaireEdition({ ...formulaireEdition, nom: e.target.value })} />
                  </ChampUtilisateur>
                  <ChampUtilisateur label="Prénom">
                    <input required maxLength={100} value={formulaireEdition.prenom} onChange={(e) => setFormulaireEdition({ ...formulaireEdition, prenom: e.target.value })} />
                  </ChampUtilisateur>
                  <ChampUtilisateur label="Adresse e-mail">
                    <input type="email" required maxLength={190} value={formulaireEdition.email} onChange={(e) => setFormulaireEdition({ ...formulaireEdition, email: e.target.value })} />
                  </ChampUtilisateur>
                </div>
                <div className="admin-confirmation-actions">
                  <button type="button" className="admin-bouton admin-bouton-secondaire" onClick={fermerDialogue}>Annuler</button>
                  <button className="admin-bouton admin-bouton-principal" disabled={chargement}>
                    {chargement ? "Enregistrement..." : "Enregistrer"}
                  </button>
                </div>
              </form>
            )}

          </section>
        </div>
      )}
    </>
  );
}
