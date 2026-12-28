# SavoirPlus

## Etape 1 : base MySQL et routes publiques

Cette etape fournit le serveur Express, la base MySQL et les routes publiques de lecture.

### Prérequis

- Node.js 20 LTS
- MySQL 8
- Windows PowerShell

### Installation

```powershell
Copy-Item .env.example .env
npm install
npm --prefix server install
```

Editez ensuite `.env`. Générez les secrets localement et copiez les résultats
dans le fichier (ne les partagez pas et ne les ajoutez jamais au dépôt) :

```powershell
node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"
node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

La première valeur sert à `JWT_SECRET` (au moins 64 caractères); la seconde
peut servir à `ADMIN_PASSWORD_INITIAL` (au moins 16 caractères). La troisième
doit être enregistrée dans `TOTP_ENCRYPTION_KEY` et conservée dans un gestionnaire
de secrets ou une sauvegarde protégée : elle chiffre la clé de double
authentification de l’administrateur. Le serveur refuse de démarrer si cette clé
est absente ou invalide. Définissez aussi une adresse personnelle
pour `ADMIN_EMAIL` et un mot de passe MySQL fort.
Le serveur refuse les identifiants initiaux manquants ou les valeurs d’exemple.

### Initialisation de MySQL

Exécutez `server/scripts/schema.sql` avec un compte administrateur MySQL. Pour
une installation déjà créée, exécutez une fois
`server/scripts/migration_mot_de_passe_admin.sql` avant de redémarrer le serveur;
elle force le changement du mot de passe existant à la prochaine connexion.
Avant de mettre à jour une base existante, arrêtez l'API et sauvegardez la base,
puis exécutez
`server/scripts/migration_supprimer_niveaux_matieres.sql` avec un compte MySQL
autorisé à modifier le schéma. Exécutez également
`server/scripts/migration_supprimer_auteur_description.sql` : elle supprime
définitivement les colonnes `auteur` et `description` de `cours`. Les deux
migrations conservent les titres, PDF et statistiques, mais la suppression des
colonnes `auteur` et `description` efface définitivement leurs valeurs.
Exécutez aussi `server/scripts/migration_suggestions.sql` pour créer la table
des suggestions sur une base déjà existante, puis
`server/scripts/migration_etoiles_suggestions.sql` pour activer le marquage par
étoile et la suppression de la boîte. Pour la gestion des comptes utilisateurs,
exécutez ensuite `server/scripts/migration_utilisateurs.sql`; le compte
administrateur déjà présent conserve les droits de gestion des utilisateurs.
Exécutez enfin `server/scripts/migration_totp_admin.sql` pour ajouter les champs
de double authentification sur une base existante. Arrêtez l’API avant les
migrations et redémarrez-la après.

```powershell
npm --prefix server run seed
```

Le script `seed.js` utilise les variables `DB_HOST`, `DB_USER`, `DB_PASSWORD` et `DB_NAME` de `.env`.

### Demarrage

```powershell
npm --prefix server start
```

Puis ouvrez :

- <http://localhost:3000/api/sante>
- <http://localhost:3000/api/catalogue>

### Etape 2 : lecture des PDF

La route publique est :

```text
GET /api/cours/:id/fichier
GET /api/cours/:id/fichier?dl=1
```

Elle prend en charge les requêtes `Range: bytes=debut-fin`, renvoie les PDF en
stream, utilise `Content-Disposition: attachment` pour le téléchargement forcé
et incrémente `nb_telechargements` uniquement lorsque `dl=1` est présent.

### Etape 3 : interface étudiant

Compiler l'interface :

```powershell
npm --prefix client install
npm --prefix client run build
npm --prefix server start
```

L'application complète est disponible sur `http://localhost:3000`.

### Accès à l'administration

Ouvrez `http://localhost:3000/admin`. À la première connexion, utilisez les
identifiants de `.env`; le tableau de bord impose immédiatement le remplacement
du mot de passe initial avant tout accès aux fonctions d’administration. Les
nouveaux mots de passe doivent contenir au moins 16 caractères.

Le tableau de bord SavoirPlus permet de créer, modifier, publier/masquer et supprimer les
cours, remplacer leurs PDF (50 Mo maximum), consulter les statistiques et
changer le mot de passe. L’administrateur principal peut aussi créer et gérer
des comptes utilisateurs; ceux-ci se connectent avec leur code à six caractères
ou leur adresse e-mail et disposent des autres fonctions d’administration, sans accès à l’onglet
Utilisateurs. Les mots de passe générés font 24 caractères et peuvent être
changés par l’utilisateur depuis Paramètres. Les suggestions des étudiants sont actualisées
automatiquement dans l’administration toutes les cinq secondes. Les routes de
gestion exigent un jeton JWT de deux heures. À sa prochaine connexion après la
migration, l’administrateur doit configurer une application TOTP (par exemple
Google Authenticator, Microsoft Authenticator ou Authy); les connexions suivantes
exigent le mot de passe puis un code temporaire à six chiffres. Les codes sont
à usage unique, avec cinq tentatives autorisées par adresse IP en 15 minutes.
La clé TOTP est chiffrée dans MySQL avec `TOTP_ENCRYPTION_KEY`; ne perdez pas
cette clé et protégez-en une sauvegarde. Si le téléphone est perdu, l’administrateur
de la base peut désactiver la configuration avec :

```sql
UPDATE admins
SET totp_secret = NULL, totp_pending_secret = NULL, totp_active = 0, totp_last_counter = NULL
WHERE role = 'administrateur';
```

Il faudra ensuite refaire la configuration à la prochaine connexion. La connexion
par mot de passe est limitée à cinq tentatives par adresse IP sur 15 minutes.
L’envoi public de suggestions est
limité à 30 messages par adresse IP sur 15 minutes.
Le compte MySQL utilisé par l’application doit disposer des droits `SELECT`,
`INSERT`, `UPDATE` et `DELETE` sur `suggestions`, des droits `SELECT`, `INSERT`,
`UPDATE` et `DELETE` sur `admins`, ainsi que des droits `SELECT` et `INSERT` sur
`codes_utilisateurs`.
Les PDF sont stockés hors du dossier public.

### Déploiement sécurisé (gratuit)

Le serveur écoute uniquement sur `127.0.0.1` par défaut. Pour un site public,
placez-le derrière un reverse proxy HTTPS tel que Caddy, qui obtient et renouvelle
gratuitement les certificats Let's Encrypt. Faites pointer le DNS du domaine vers
le serveur, autorisez seulement les ports TCP 80/443 depuis Internet et gardez
les ports 3000 et 3306 privés. Exemple de configuration Caddy :

```text
bibliotheque.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

Dans MySQL, n'accordez au compte applicatif que les droits nécessaires sur la
base `biblio`; n'utilisez pas `root` pour l'application et ne rendez pas MySQL
accessible depuis Internet. Conservez des sauvegardes de la base et des PDF dans
un emplacement privé et testez périodiquement leur restauration.

Pendant le développement du frontend, lancer séparément Vite :

```powershell
npm --prefix client run dev
```

### Etape 4 : PWA et utilisation hors ligne

L'application doit être ouverte en HTTPS (ou sur `localhost`) pour que le
service worker et le stockage hors ligne soient autorisés par le navigateur.
La première visite connectée met en cache l'application et le catalogue. Les PDF
ne sont jamais mis en cache automatiquement.

Les PDF enregistrés sur
l'appareil avant le retrait de cette option restent accessibles dans **Mes
cours** et peuvent être supprimés depuis cette page. Le catalogue est conservé
dans IndexedDB.

Sur Android, utilisez **Installer l’application** lorsqu'il apparaît. Sur
iPhone, ouvrez le site dans Safari, touchez **Partager**, puis **Sur l’écran
d’accueil**. Pour tester hors ligne, chargez d'abord le site et le catalogue,
activez ensuite le mode avion et vérifiez leur disponibilité.

