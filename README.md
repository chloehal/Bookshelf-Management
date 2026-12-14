# Ma Bibliothèque

Application web de gestion de bibliothèque personnelle avec challenge de lecture.

## Fonctionnalités

- **Bibliothèque visuelle** : étagère interactive avec tranches colorées et personnalisables
- **Catalogue de livres** : parcourir, ajouter, modifier et supprimer des livres avec filtres et tri
- **Marquer comme lu / noter** : suivre ses lectures et attribuer des notes sur 5 étoiles
- **Wishlist** : gérer une liste de livres souhaités et les marquer comme achetés
- **Challenge de lecture** : se fixer un objectif annuel, suivre sa progression avec roulette et jokers
- **Objectif mensuel** : un livre par semaine compté en pages (à partir du 1er janvier 2027), sélection libre par mois avec paliers hebdomadaires cumulés et suggestions selon les pages restantes
- **Quiz lecture** : quiz en élimination directe entre genres pour trouver quoi lire
- **Emprunts** : noter qui emprunte quel livre, depuis quand, et marquer les retours
- **Statistiques** : tableaux de bord avec jauges, graphiques, records et classements
- **Base de données** : persistance via MySQL (API PHP)

## Stack technique

- **Frontend** : React, shadcn/ui, Tailwind CSS v4, JavaScript
- **Backend** : PHP, MySQL (PDO)
- **Build** : Vite
- **Typographie** : police système sans serif
- **Thème** : shadcn neutral, composants standards, accent orange discret

## Installation locale

```bash
npm install
npm run dev
```

Le serveur de dev proxy les appels `/api` vers `http://127.0.0.1:8000`.
Pour le backend PHP local :

```bash
php -S localhost:8000
```

## Build

```bash
npm run build
```

Les fichiers de production sont générés dans `dist/`.

## Déploiement (Hostinger)

### Prérequis

1. Créer une base de données MySQL dans hPanel
2. Exécuter `schema.sql` dans phpMyAdmin
3. Copier `api/config.example.php` en `api/config.php` et remplir les identifiants

### Déploiement manuel

1. `npm run build`
2. Copier `api/` et `.htaccess` dans `dist/`
3. Uploader le contenu de `dist/` dans `public_html/`
4. Accéder à `/api/seed.php` pour importer les livres initiaux (une seule fois)

### Déploiement automatique (GitHub Actions)

Ajouter ces secrets dans GitHub (Settings > Secrets > Actions) :

| Secret | Description |
|--------|-------------|
| `FTP_HOST` | Serveur FTP Hostinger |
| `FTP_USER` | Utilisateur FTP |
| `FTP_PASSWORD` | Mot de passe FTP |
| `DB_NAME` | Nom de la base de données |
| `DB_USER` | Utilisateur de la base de données |
| `DB_PASSWORD` | Mot de passe de la base de données |

Chaque push sur `main` déclenche le build et le déploiement automatique.

## Structure du projet

```
├── index.html                    # Page principale
├── src/index.css                 # Tailwind + thème de l’application
├── src/                          # Écrans React, composants shadcn et client API
├── vite.config.js                # Configuration Vite
├── schema.sql                    # Structure de la base de données
├── .htaccess                     # Sécurité et HTTPS
├── api/
│   ├── config.example.php        # Template de configuration BDD
│   ├── books.php                 # CRUD livres
│   ├── read.php                  # Toggle lu/non lu
│   ├── rate.php                  # Notes (1-5 étoiles)
│   ├── wishlist.php              # Wishlist (marquer comme acheté)
│   ├── challenge.php             # CRUD challenge
│   ├── loans.php                 # Gestion des emprunts
│   ├── migrate.php               # Migrations de schéma
│   └── seed.php                  # Import initial des livres
└── .github/workflows/
    └── deploy.yml                # Déploiement automatique
```

## Refonte mobile (React + shadcn/ui)

Le frontend utilise désormais React, les composants shadcn/ui et Tailwind CSS.
Les endpoints PHP et le schéma de base de données sont conservés à l’identique.
La navigation utilise des URL avec `#` pour rester compatible avec l’hébergement PHP existant.

### Développement

`npm run dev` utilise désormais une API **locale** sur `http://127.0.0.1:8000`.
Configurer `api/config.php` avec une base de développement, puis lancer `php -S 127.0.0.1:8000`.
Pour une autre API de développement, définir `API_PROXY_TARGET` avant de lancer Vite.
Ne pas pointer les tests de mutation vers la production.

### Démonstration sans MySQL

Dans deux terminaux :

```sh
node scripts/demo.mjs
```

```sh
API_PROXY_TARGET=http://127.0.0.1:8018 VITE_DEMO=true npm run dev -- --port 5180
```

L’API de démonstration garde ses changements en mémoire et repart du jeu d’exemple à chaque redémarrage.
La bannière de démonstration est limitée au serveur de développement. Le build utilise `/api/` normalement.

### Vérification

```sh
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

Les tests navigateur interceptent les appels API avec une bibliothèque de test. Ils ne modifient aucune base réelle.
Les fichiers de `public/` (manifeste, icônes et service worker) sont copiés automatiquement dans `dist/`.
Le worker retire le cache obsolète de l’ancienne interface ; la consultation et la modification nécessitent une connexion.
Le déploiement Hostinger reste celui décrit plus haut. Un push sur `main` déclenche toujours la publication.

## Import de livres et migration d’une installation existante

L’ajout manuel reste disponible dans « Tous mes livres », sous l’ajout par ISBN.
Les recherches passent par `api/catalog.php` vers Open Library, la BnF et le Sudoc. Le client lance les trois recherches immédiatement et affiche chaque réponse sans attendre les autres.
PHP doit disposer de cURL et mbstring ; aucune clé API n’est nécessaire.

Avant de mettre le nouveau frontend en service, sauvegarder la base, déposer les
fichiers PHP mis à jour puis exécuter `/api/migrate.php`. Pour appliquer uniquement
les changements Open Library dans phpMyAdmin, exécuter une seule fois
`migrations/2026-10-15-openlibrary.sql` dans l’onglet SQL avant de fusionner la PR. Vérifier que chaque
migration est `OK` ou `SKIP`. Cela ajoute les colonnes ISBN, couverture, éditeur,
date de publication et provenance, ainsi que les contraintes d’unicité des éditions.
Les anciennes fiches restent manuelles jusqu’à leur rapprochement. Pour une
nouvelle base, `schema.sql` contient déjà ces colonnes.

« Ajouter ou compléter mes livres » permet de sélectionner une fiche, rechercher une édition,
puis ouvrir « Réconciliation ». Les valeurs locales existantes sont sélectionnées
par défaut ; une valeur API absente n’efface jamais la fiche. La validation met à
jour uniquement les champs bibliographiques. L’année d’acquisition, les notes,
la lecture, les cadeaux, la wishlist, les couleurs/tailles et les emprunts restent
inchangés. Une fiche liée peut être comparée à nouveau depuis le filtre « Fiches
avec édition liée ». La source et son dernier instantané sont conservés en base.

L’association est explicite : une recherche titre/auteur peut proposer une autre
édition ou une autre langue. Vérifier l’éditeur, la date et la couverture ; l’ISBN
est préférable pour identifier l’exemplaire. Les sujets Open Library peuvent
être en anglais. Ils peuvent être corrigés dans la prévisualisation d’un nouvel
ajout ou conservés tels quels depuis la fiche locale lors de la réconciliation.
Aucune synchronisation automatique n’écrase les choix enregistrés.

## Vérification

```bash
npm test
npm run build
```

Les tests PHP exécutent les requêtes d’import sur une base SQLite en mémoire,
sans accéder à la base configurée dans `api/config.php`. Ils vérifient la
conservation des données personnelles, les conflits, les doublons et la provenance.
La suppression de `FOR UPDATE` dans l’adaptateur SQLite de test signifie que les
verrous/concurrences MySQL doivent encore être vérifiés sur un environnement de test MySQL.

Les parcours navigateur sont dans `tests/import.spec.js` (Playwright). Ils utilisent
une bibliothèque simulée, jamais les données de production. `npm run test:browser`
lance les parcours d’import sur ordinateur et mobile avec le serveur Vite local
fourni par Playwright. `npm run test:e2e` lance aussi les parcours de l’interface mobile.
Installer Chromium avec `npx playwright install chromium` si nécessaire.

Contrôle optionnel de l’API publique en lecture seule : `php tests/catalog-live.php`.
Il vérifie les recherches ISBN, titre/auteur et la liste paginée des autres éditions.

### Progression lors d’un changement de pagination

La réconciliation adapte automatiquement la position des lectures en cours au
pourcentage déjà lu : 120/300 devient 160/400. Si le total précédent est inconnu,
la page est conservée et plafonnée au nouveau total. La conversion utilise la
progression la plus récente au moment de l’enregistrement et se fait dans la même
transaction que la fiche. Un aperçu est affiché sans choix supplémentaire.

Les pages réellement lues et les dates du journal restent inchangées : un changement
d’édition ne crée aucune activité dans la heatmap. Les livres terminés restent lus.
Pour les anciennes fiches, l’application récupère automatiquement la progression
précédemment affichée avant de la convertir ; aucune correction rétroactive ni
migration SQL supplémentaire n’est nécessaire.

## Déploiement Git direct dans Hostinger

La commande reste `npm run build`, avec `dist` comme répertoire de sortie.
Le build prépare désormais **le frontend et l’API PHP** (`dist/api`), ainsi que
`.htaccess`. Le serveur de publication doit exécuter PHP ; un hébergement
strictement statique ne suffit pas pour cette application.

Définir dans l’environnement du build Hostinger `DB_NAME`, `DB_USER` et
`DB_PASSWORD`, ainsi que `DB_HOST` si différent de `localhost`. Utiliser les
identifiants MySQL Hostinger, pas les identifiants de connexion au panneau.
Le build génère `dist/api/config.php` depuis ces variables ; il ne copie jamais
le fichier privé local `api/config.php`. Ces identifiants ne sont pas inclus dans
le JavaScript du navigateur et ne sont pas affichés dans les journaux de build.
Sans ces variables, l’API renvoie un message JSON de configuration manquante.

Le déploiement Git direct Hostinger ne nécessite pas les secrets FTP GitHub :
ceux-ci concernent seulement le workflow GitHub Actions optionnel.

## Recherche ISBN : complément BnF

Si Open Library ne trouve pas l’ISBN ou est indisponible, l’API interroge
le catalogue général de la Bibliothèque nationale de France via SRU, sans clé
ni variable supplémentaire. L’ISBN renvoyé doit correspondre à celui demandé.
La source BnF, sa notice ARK et la date de récupération de la couverture sont
conservées. Les fiches BnF utilisent la même prévisualisation, réconciliation et
conversion automatique de progression que les fiches Open Library.
Aucune migration MySQL supplémentaire n’est nécessaire.

Les couvertures BnF disponibles portent une mention de provenance et de date ;
une image indisponible laisse apparaître la couverture typographique habituelle.
Sources : [API SRU](https://api.bnf.fr/fr/api-sru-catalogue-general) et
[service Couvertures](https://api.bnf.fr/fr/api-service-couvertures-du-catalogue-general).
Les tests hors réseau utilisent une notice simplifiée du cas `9782266311281`
(Lux, Maxime Chattam, Pocket 2025, 665 pages). Contrôle réel en lecture seule :
`php tests/bnf-live.php`.


### Catalogue Sudoc (Abes)

La recherche par ISBN consulte également le Sudoc si Open Library et la BnF ne
trouvent pas de fiche, ou si leur recherche échoue. Le service public ne demande
pas de clé API. Les notices sont retenues uniquement si elles contiennent l’ISBN
recherché. La source Sudoc reste visible et « Comparer à nouveau » recharge sa notice.
L’ajout manuel, les choix champ par champ et la conversion automatique des
progressions de lecture restent disponibles. Aucune nouvelle migration SQL.

Le Sudoc ne fournit pas de couverture dans cet import ; la couverture locale est
conservée lors de la réconciliation. Sa pagination correspond à celle de sa notice
(par exemple 177 pages pour `9791041426027`), qui peut différer des sites marchands.
Tous les ISBN ne sont pas nécessairement présents, même dans trois catalogues.

Documentation : [services Abes](https://abes.fr/api-et-web-services/) et
[notices UNIMARC XML](https://fil.abes.fr/2018/06/13/exposition-des-donnees-sudoc-nouveau-webservice/).
Tests hors réseau : `php tests/sudoc-test.php`. Contrôle réel en lecture seule :
`php tests/sudoc-live.php` (aucune écriture en base).
Si Open Library reconnaît un ISBN mais n’a pas sa couverture, la BnF peut compléter
uniquement l’image, pour ce même ISBN, sans remplacer le titre, l’auteur ou la
pagination de la fiche Open Library. Le crédit BnF reste conservé pour cette image.
Les fiches déjà liées peuvent récupérer la couverture via « Comparer à nouveau »,
puis le choix de la couverture API dans la réconciliation.

### Autres éditions dans les trois catalogues

« Voir les autres éditions » est disponible depuis les résultats Open Library,
BnF et Sudoc. Le bouton recherche dans la liste des éditions de
l’œuvre Open Library et dans les recherches titre/auteur BnF et Sudoc. Si aucun
identifiant d’œuvre Open Library n’est disponible, sa recherche titre/auteur sert
à explorer plusieurs œuvres candidates, avec pagination et préférence de langue française. Il s’agit de correspondances à vérifier :
les traductions et les titres proches peuvent apparaître et aucun catalogue ne
garantit l’exhaustivité de toutes les éditions publiées.

Chaque résultat affiche sa source, son ISBN, son éditeur et sa date si disponibles.
Les notices de plusieurs sources pour un même ISBN normalisé sont regroupées ; chaque notice reste sélectionnable et les conflits de métadonnées sont signalés. « Charger les éditions suivantes » conserve les
résultats déjà affichés, suit séparément chaque catalogue et évite de répéter une
même notice. Les pages SRU respectent `nextRecordPosition` ou le nombre de notices
réellement reçu. Une source indisponible est signalée, les autres restent utilisables
et la pagination permet de réessayer la source en échec.

Tests hors réseau : `php tests/editions-test.php`. Contrôle réel en lecture seule :
`php tests/editions-live.php`.

Goodreads n’est pas intégré : [son API publique ne délivre plus de nouvelles clés](https://www.goodreads.com/topic/show/21788520-api-deprecation).


### Recherche française et parcours de secours

Le formulaire titre/auteur est disponible dès le départ, pour un nouvel ajout comme
pour une fiche existante. Chaque recherche ISBN ou titre/auteur appelle les trois
catalogues via `catalog.php?source=openlibrary|bnf|sudoc`. Les états de réponse sont
affichés séparément ; une panne ne masque pas les autres notices. Les pages suivantes
conservent les résultats et les curseurs indépendants des catalogues.

Le classement privilégie l’ISBN exact demandé, puis la langue française déclarée
pour l’édition, puis les langues inconnues et enfin les autres langues. Le filtre
« Français et langue inconnue » garde les notices non documentées. La langue n’est
jamais déduite du préfixe ISBN ou de l’origine du catalogue. La langue, le format et
la collection sont affichés lorsqu’ils existent, et conservés dans le snapshot JSON
de la source : aucune nouvelle migration SQL n’est nécessaire. Le paramètre
[`lang=fr` d’Open Library](https://openlibrary.org/dev/docs/api/search) favorise le
français sans exclure les autres langues ; les éditions absentes d’une page ne
peuvent pas être classées avant d’avoir été chargées.

En cas d’absence, la recherche peut être élargie sans auteur ni sous-titre, un lien
ouvre la recherche Goodreads, et une fiche manuelle peut être créée dans le même
parcours en conservant l’ISBN et les champs saisis. Cet ajout utilise la même
validation et la même protection contre les doublons ISBN ; il ne crée aucune
provenance de catalogue fictive. Goodreads ne fournit pas de nouvel accès API
officiel dans cette intégration. La couverture des trois catalogues reste limitée,
notamment pour certaines éditions françaises récentes.

La comparaison signale un titre ou auteur sans correspondance significative et
exige une confirmation explicite, également vérifiée par le serveur. Cette alerte
est heuristique, pas une preuve automatique d’identité. Les valeurs locales sont
conservées par défaut, les champs vides ne sont pas préremplis en cas de divergence,
les champs identiques sont repliés et un résumé décrit les changements sélectionnés.
Les conflits de pagination entre notices restent visibles ; le choix du total et
la conversion proportionnelle de progression restent explicites. Les sujets de
catalogue ne remplacent pas automatiquement des genres personnels existants.

Un brouillon de recherche/comparaison est conservé dans `sessionStorage` pour
reprendre après rechargement du même onglet. Le brouillon n’est pas partagé entre
appareils ; son existence dépend du stockage disponible dans le navigateur. Une
confirmation d’identité doit être donnée à nouveau après reprise ; les contrôles
409 continuent de refuser l’écrasement d’une fiche modifiée entre-temps.

Vérifications réelles en lecture seule du 19 octobre 2026 : le titre « Les passeurs
de livres de Daraya » / Delphine Minoui trouve 1 notice Open Library, 6 BnF et 5 Sudoc.
L’ISBN `9791041426027` est trouvé au Sudoc (notice 292390726, français, 177 pages) ;
`9782707358158` reste absent des trois sources lors de ce contrôle et peut être
conservé dans le parcours manuel. Ces cas ne constituent pas une mesure exhaustive
de couverture. Les tests navigateur utilisent une bibliothèque isolée et ne
modifient jamais les données de production.

### Goodreads (accès direct gratuit)

La recherche bibliographique consulte aussi Goodreads, sans compte, token ni
service Apify. L’ISBN est confirmé sur la fiche de l’édition avant d’être proposé
comme correspondance exacte. Une recherche par titre affiche des propositions ;
« Voir les autres éditions » charge les éditions Goodreads, avec leur langue,
leur format, leur ISBN et leur couverture. La fiche complète est relue avant la
comparaison et seules les informations choisies sont enregistrées.

Les requêtes utilisent uniquement les pages publiques `/book/auto_complete`,
`/book/show` et `/work/editions`. Les réponses sont mises en cache pendant 24 h
dans le répertoire temporaire PHP, avec espacement des requêtes et une nouvelle
tentative sur erreur 503. Les indisponibilités sont affichées par catalogue et
n’empêchent pas les autres sources de répondre. Goodreads peut changer ses pages
ou limiter l’accès : aucune exhaustivité n’est garantie. Pas de migration SQL ni
de clé supplémentaire ; le serveur doit autoriser les requêtes HTTPS sortantes
et l’écriture dans son répertoire temporaire.

Validation en lecture seule : `php tests/goodreads-live.php`.

### Éditions de mon compte Goodreads

Dans l’écran d’import, « Mes éditions Goodreads » charge un fichier JSON au
format `bookshelf.goodreads.v1`, préparé à partir de l’export du compte et des
couvertures affichées dans sa bibliothèque. Les livres sont enregistrés dans le
stockage local du navigateur. Le fichier complet, les avis et les notes privées
ne sont jamais envoyés au serveur ; seules les métadonnées de l’édition choisie
sont transmises lors de l’enregistrement habituel.

Les recherches privilégient ces éditions personnelles. Si l’ISBN local ne
correspond pas, une fiche existante peut recevoir des propositions par titre et
auteur, avec un avertissement ; aucun changement n’est appliqué automatiquement.
Les correspondances incertaines peuvent être recherchées sans auteur ou dans les
catalogues publics. « Retirer le fichier » efface le catalogue personnel du
navigateur sans modifier les livres déjà enregistrés. Aucune migration ni clé API
n’est nécessaire. Les fichiers personnels ne doivent pas être ajoutés au dépôt.
