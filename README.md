# Prix des métaux chez Nadal (Narbonne)

Petit site qui affiche :

1. des **estimations** du prix de rachat des métaux chez Nadal, calculées chaque jour à partir des cours mondiaux (LME) ;
2. les **vrais prix** que vous notez vous-même après un appel ou un passage chez Nadal, synchronisés entre votre téléphone et votre PC.

Le site est gratuit à héberger (GitHub Pages), se met à jour tout seul du lundi au vendredi vers 19 h, et peut s'installer sur le téléphone comme une application.

---

## Sommaire

1. [Ce qu'il y a dans le dossier](#1-ce-quil-y-a-dans-le-dossier)
2. [Lancer le site sur votre PC (Windows 11)](#2-lancer-le-site-sur-votre-pc-windows-11)
3. [Mettre le site en ligne avec GitHub Pages](#3-mettre-le-site-en-ligne-avec-github-pages)
4. [Activer la mise à jour automatique des cours](#4-activer-la-mise-à-jour-automatique-des-cours)
5. [Synchroniser vos relevés avec Supabase](#5-synchroniser-vos-relevés-avec-supabase)
6. [Modifier les coefficients](#6-modifier-les-coefficients)
7. [Lancer la mise à jour des cours à la main](#7-lancer-la-mise-à-jour-des-cours-à-la-main)
8. [Installer le site sur votre téléphone](#8-installer-le-site-sur-votre-téléphone)
9. [En cas de problème](#9-en-cas-de-problème)

---

## 1. Ce qu'il y a dans le dossier

| Fichier ou dossier | À quoi il sert |
|---|---|
| `index.html` | La page du site. |
| `css/style.css` | L'apparence (couleurs, tailles, mode sombre). |
| `js/app.js` | Calcule les estimations et affiche les cartes. |
| `js/graphique.js` | Les graphiques du cuivre et de l'aluminium. |
| `js/releves.js` | Vos relevés : formulaire, historique, synchronisation, export/import. |
| `js/config.js` | **À remplir** : adresse et clé publique de Supabase (étape 5). |
| `js/format.js` | Les formats français (9,09 €/kg, 12/12/2026). |
| `js/vendor/` | Les deux bibliothèques utilisées (Chart.js et Supabase), déjà incluses. |
| `coefficients.json` | **Les coefficients** de chaque matière (étape 6). |
| `data/cours.json` | L'historique des cours, rempli automatiquement. |
| `scripts/maj-cours.mjs` | Le programme qui va chercher les cours sur westmetall.com. |
| `scripts/serveur-local.mjs` | Un petit serveur pour tester le site sur votre PC. |
| `supabase/schema.sql` | Le code à copier-coller dans Supabase (étape 5). |
| `.github/workflows/maj-cours.yml` | La tâche automatique de mise à jour des cours. |
| `manifest.webmanifest`, `sw.js`, `icons/` | Ce qui rend le site installable sur un téléphone. |

---

## 2. Lancer le site sur votre PC (Windows 11)

Vous n'en avez besoin que pour tester des modifications avant de les mettre en ligne.

### 2.1 Installer Node.js (une seule fois)

1. Allez sur <https://nodejs.org/fr>.
2. Cliquez sur le gros bouton **« LTS »** pour télécharger l'installateur Windows.
3. Lancez le fichier téléchargé et cliquez sur **Suivant** jusqu'au bout (gardez les choix proposés).

### 2.2 Télécharger le site

1. Sur la page GitHub de votre dépôt `site-nadal`, cliquez sur le bouton vert **« Code »**, puis **« Download ZIP »**.
2. Dans l'Explorateur de fichiers, faites un clic droit sur le ZIP > **« Extraire tout… »**.

### 2.3 Démarrer le site

1. Ouvrez le dossier extrait `site-nadal-main` dans l'Explorateur de fichiers.
2. Cliquez dans la barre d'adresse en haut de la fenêtre, tapez `powershell` puis appuyez sur **Entrée** : une fenêtre bleue ou noire s'ouvre, déjà placée dans le bon dossier.
3. Tapez cette commande puis **Entrée** :

   ```powershell
   node scripts/serveur-local.mjs
   ```

4. Ouvrez votre navigateur à l'adresse **<http://localhost:8080>**.
5. Pour arrêter, revenez dans la fenêtre PowerShell et appuyez sur **Ctrl + C**.

> Ouvrir directement `index.html` par un double-clic ne fonctionne pas : le navigateur interdit alors la lecture des fichiers de données. Passez toujours par cette petite commande.

---

## 3. Mettre le site en ligne avec GitHub Pages

Le dépôt `site-nadal` doit être **public** (c'est le cas si vous l'avez créé en cochant « Public »).

1. Sur la page du dépôt, cliquez sur **Settings** (l'onglet avec une roue dentée).
2. Dans le menu de gauche, cliquez sur **Pages**.
3. Sous **« Build and deployment »** :
   - **Source** : choisissez **« Deploy from a branch »** ;
   - **Branch** : choisissez **`main`** et le dossier **`/ (root)`**, puis cliquez sur **Save**.
4. Attendez 1 à 2 minutes puis rechargez la page : l'adresse de votre site s'affiche en haut, de la forme
   **`https://leuffy11120-prog.github.io/site-nadal/`**.

À chaque modification envoyée sur GitHub, le site se met à jour tout seul en 1 à 2 minutes.

---

## 4. Activer la mise à jour automatique des cours

La tâche automatique se trouve dans `.github/workflows/maj-cours.yml`. Elle tourne du lundi au vendredi vers 19 h (heure de Paris), va chercher les cours sur westmetall.com et enregistre `data/cours.json` s'il a changé.

1. Sur la page du dépôt, cliquez sur l'onglet **Actions**.
2. Si GitHub affiche un bouton du genre **« I understand my workflows, go ahead and enable them »**, cliquez dessus.
3. Vérifiez que **« Mise à jour des cours »** apparaît dans la liste de gauche.
4. Vérifiez que la tâche a le droit d'enregistrer : **Settings** > **Actions** > **General** > tout en bas, **« Workflow permissions »** : choisissez **« Read and write permissions »** puis **Save**.

**Bon à savoir**

- GitHub peut lancer la tâche avec quelques minutes (parfois une heure) de retard : c'est normal.
- Si westmetall est en panne ou a changé sa page, la tâche s'arrête **sans rien modifier** : les anciens cours sont conservés. Vous recevrez un e-mail de GitHub et la tâche apparaîtra avec une croix rouge ; cliquez dessus pour lire le message d'erreur (en français).
- GitHub met en pause les tâches automatiques d'un dépôt resté 60 jours sans aucune activité. Comme la tâche enregistre les cours chaque jour, cela ne devrait pas arriver ; sinon, le bouton pour la réactiver apparaît dans l'onglet **Actions**.

---

## 5. Synchroniser vos relevés avec Supabase

Sans cette étape, le site fonctionne mais vos relevés restent seulement sur l'appareil où vous les avez notés. Avec Supabase (gratuit), ils sont synchronisés entre votre téléphone et votre PC, et personne d'autre ne peut les voir.

### 5.1 Créer le projet

1. Allez sur <https://supabase.com> et cliquez sur **« Start your project »**. Créez un compte (par exemple avec GitHub).
2. Cliquez sur **« New project »** :
   - **Name** : `site-nadal` ;
   - **Database Password** : cliquez sur **« Generate a password »** (vous n'en aurez pas besoin ensuite, mais gardez-le dans un coin) ;
   - **Region** : choisissez une région en Europe (par exemple *Paris* ou *Frankfurt*) ;
   - le plan **Free** suffit.
3. Cliquez sur **« Create new project »** et attendez environ 2 minutes.

### 5.2 Créer la table et les règles de sécurité

1. Dans le menu de gauche, cliquez sur **SQL Editor**, puis **« New query »**.
2. Ouvrez le fichier [`supabase/schema.sql`](supabase/schema.sql) de ce dépôt, copiez **tout** son contenu, et collez-le dans l'éditeur.
3. Cliquez sur **Run** (en bas à droite). Le résultat doit afficher une ligne `releves` avec `rowsecurity = true`.

Ce que fait ce code :

- il crée la table **`releves`** (id, date, matière, prix, date de création) avec une colonne `user_id` qui relie chaque relevé à votre compte ;
- il active la **sécurité ligne par ligne (RLS)** : une personne connectée ne voit, n'ajoute, ne modifie et ne supprime **que ses propres** relevés ;
- les visiteurs non connectés n'ont **aucun accès** à la table : ils voient seulement les estimations.

### 5.3 Activer la connexion par lien magique

1. Menu de gauche : **Authentication** > **Sign In / Providers** (selon la version : **Providers**). Vérifiez que **Email** est activé. Le lien magique (« Magic link ») fonctionne avec ce réglage, sans mot de passe.
2. Menu **Authentication** > **URL Configuration** :
   - **Site URL** : l'adresse de votre site, par exemple `https://leuffy11120-prog.github.io/site-nadal/` ;
   - **Redirect URLs** : cliquez sur **Add URL** et ajoutez la même adresse, puis `http://localhost:8080/` pour les tests sur votre PC.
   - Cliquez sur **Save**.

### 5.4 Coller l'adresse et la clé dans le site

1. Dans Supabase : **Project Settings** (roue dentée) > **API** (ou **Data API** / **API Keys** selon la version).
2. Copiez :
   - **Project URL** (de la forme `https://xxxxxxxx.supabase.co`) ;
   - la clé **`anon` `public`** (une longue suite de caractères qui commence souvent par `eyJ`).
   - ⚠️ **Ne copiez jamais la clé `service_role` (ou « secret »)** : elle donne tous les droits sur votre base. Elle ne doit jamais apparaître dans le site ni dans le dépôt.
3. Sur GitHub, ouvrez le fichier **`js/config.js`**, cliquez sur le crayon ✏️ (« Edit this file ») et collez les deux valeurs entre les apostrophes :

   ```js
   window.CONFIG_NADAL = {
     supabaseUrl: 'https://xxxxxxxx.supabase.co',
     supabaseAnonKey: 'eyJhbGciOi...',
   };
   ```

4. Cliquez sur **« Commit changes… »** puis à nouveau sur **« Commit changes »**.

> La clé `anon` peut être publique : sans connexion, les règles de sécurité de l'étape 5.2 ne lui donnent accès à rien.

### 5.5 Se connecter et fermer les inscriptions

1. Ouvrez votre site, descendez à **« Mes prix relevés chez Nadal »**, tapez votre e-mail et cliquez sur **« Recevoir le lien de connexion »**.
2. Ouvrez l'e-mail reçu **sur le même appareil** et cliquez sur le lien : vous revenez sur le site, connectée.
3. Faites la même chose sur votre téléphone et sur votre PC (une fois sur chaque appareil, la connexion est ensuite mémorisée).
4. **Une fois connectée sur vos appareils**, fermez les inscriptions pour que personne d'autre ne puisse créer de compte : **Authentication** > **Sign In / Providers** (ou **Settings**) > désactivez **« Allow new users to sign up »** > **Save**. Vous pourrez toujours vous reconnecter avec votre adresse.

> Même sans cette dernière étape, un inconnu qui créerait un compte ne verrait que ses propres relevés (vide), jamais les vôtres.

### 5.6 Hors ligne

Si vous notez un relevé sans connexion internet, le site affiche **« Enregistré sur cet appareil, sera synchronisé »**. Le relevé est gardé dans le navigateur et envoyé tout seul dès que la connexion revient. Pensez à rouvrir le site une fois revenue en zone couverte.

### 5.7 Sauvegarde

En bas de la section des relevés : **Exporter en CSV** (pour Excel) ou **Exporter en JSON** (sauvegarde complète). **Importer un fichier JSON** recharge une sauvegarde ; les relevés déjà présents ne sont pas ajoutés deux fois.

---

## 6. Modifier les coefficients

Tout se trouve dans **`coefficients.json`**. Sur GitHub : ouvrez le fichier, cliquez sur le crayon ✏️, modifiez, puis **« Commit changes »**.

```json
{ "id": "cuivre-denude", "nom": "Cuivre dénudé (millberry)", "base": "cuivre", "coef": 0.82 },
{ "id": "inox", "nom": "Inox 18/8", "prixFixe": 0.81 },
```

- **`coef`** : estimation = cours LME en €/kg × coef. Pour passer le cuivre dénudé à 85 %, remplacez `0.82` par `0.85`.
- **`prixFixe`** : prix en €/kg pour les matières sans cours LME (inox, ferraille).
- ⚠️ Dans ce fichier, utilisez un **point** décimal (`0.85`), pas de virgule, et gardez les guillemets et les virgules entre les lignes.
- Ne changez pas les **`id`** : vos relevés y sont rattachés. Vous pouvez changer les **`nom`** librement.
- `base` peut valoir `cuivre`, `aluminium`, `plomb`, `zinc`, `nickel` ou `etain`.

---

## 7. Lancer la mise à jour des cours à la main

### Depuis GitHub (le plus simple)

1. Onglet **Actions** > **« Mise à jour des cours »** (à gauche).
2. Bouton **« Run workflow »** à droite.
3. Laissez la case vide pour récupérer les 14 derniers jours, ou indiquez une date de départ au format `AAAA-MM-JJ` (par exemple `2026-11-02`) pour reconstituer l'historique.
4. Cliquez sur le bouton vert **« Run workflow »**. Après une minute, une coche verte indique que c'est fini.

### Depuis votre PC

Dans PowerShell, dans le dossier du site (voir 2.3) :

```powershell
node scripts/maj-cours.mjs
node scripts/maj-cours.mjs --depuis 2026-11-02
node scripts/maj-cours.mjs --essai
```

`--essai` affiche ce qui serait ajouté sans rien écrire. Le script n'ajoute jamais de doublon et ne modifie jamais les lignes existantes.

---

## 8. Installer le site sur votre téléphone

- **Android (Chrome)** : ouvrez le site, menu **⋮** > **« Ajouter à l'écran d'accueil »** (ou **« Installer l'application »**).
- **iPhone (Safari)** : ouvrez le site, bouton **Partager** > **« Sur l'écran d'accueil »**.

---

## 9. En cas de problème

| Problème | Solution |
|---|---|
| « Impossible de charger les cours » en local | Lancez le site avec `node scripts/serveur-local.mjs`, pas par double-clic. |
| La tâche « Mise à jour des cours » est rouge | Cliquez dessus pour lire le message. Si westmetall a changé sa page, les anciennes données sont intactes ; le script devra être adapté. |
| Le lien magique ramène sur une page d'erreur | Vérifiez l'étape 5.3 (Site URL et Redirect URLs). |
| Je ne reçois pas l'e-mail | Regardez dans les indésirables. L'offre gratuite de Supabase limite le nombre d'e-mails par heure : patientez un peu. |
| Le site affiche une ancienne version | Rechargez la page deux fois (le site garde une copie pour fonctionner hors ligne). |

---

## Accessibilité

Le site vise le niveau **WCAG 2.2 AA** : texte de 18 px minimum, contrastes vérifiés en mode clair et sombre, information jamais donnée par la seule couleur (flèche + mot), navigation complète au clavier, zones cliquables d'au moins 44 × 44 px, résumé texte et tableau de données pour les graphiques, annonces vocales des confirmations.

Contrôle automatique effectué avec axe-core 4.14 et Lighthouse (score accessibilité : 100/100 sur mobile et ordinateur). Ces outils ne détectent qu'une partie des problèmes : un essai avec un vrai lecteur d'écran (NVDA sous Windows, TalkBack sur Android) reste conseillé.

## Sources et licences

- Cours : London Metal Exchange, publiés par [westmetall.com](https://www.westmetall.com/en/markdaten.php). Les estimations ne sont pas des prix garantis.
- [Chart.js](https://www.chartjs.org/) (licence MIT) et [supabase-js](https://github.com/supabase/supabase-js) (licence MIT), copiés dans `js/vendor/`.
