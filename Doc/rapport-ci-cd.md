# Rapport - spécificités CI/CD

### Todo App - cours P_DevOps 324 - ETML, 3e année

**Version du document :** 14 décembre 2026

| Élément | Valeur |
|---|---|
| Projet | `cicd-todo-app` - application de gestion de tâches (Vue 3, Express, MySQL) |
| Dépôt | `Gianmarco-Ruberti/cicd-todo-app` (branche `main` protégée) |
| Auteurs | Gianmarco Ruberti, BlackAngelTVdev |
| Livrable | chaîne CI/CD GitHub Actions (`.github/workflows/ci.yml`, `deploy-production.yml`) |
| Environnement de test | <https://m324-vm-d.tailefea5d.ts.net:8443> |
| Environnement de production | <https://m324-vm-d.tailefea5d.ts.net> |
| Sources du présent document | code du dépôt, `Doc/documentation-technique.md`, `Doc/procedure-mise-en-production.md` |

<!-- pagebreak -->

## a. Introduction

Le cours P_DevOps 324 demande de mettre en place un déploiement CI/CD avec GitHub Actions autour
d'une application todo-list fournie. Le livrable n'est pas l'application : c'est la chaîne de
contrôles automatiques qui l'entoure, et la preuve qu'elle fonctionne.

Ce rapport décrit cette chaîne telle qu'elle est en place dans le dépôt :

- ce que fait l'application et comment elle est construite ;
- les actions techniques nécessaires pour la faire tourner (audit, lint, tests, build, exécution) ;
- les étapes des deux workflows, leurs conditions et leurs dépendances ;
- le schéma du workflow, ses résultats de déploiement et ses rapports de couverture ;
- l'usage fait de l'intelligence artificielle dans le projet.

Le principe retenu est simple : **une modification ne part en ligne que si elle a passé tous les
contrôles**. Un job rouge bloque la suite, et un déploiement en production demande toujours une
action humaine.

## b. Description de l'application

### Buts

L'application permet à une personne de créer un compte, de se connecter et de gérer une liste de
tâches personnelle : ajouter, cocher, modifier, supprimer et rechercher une tâche. Chaque
utilisateur ne voit que ses propres tâches. Un profil permet de modifier ses informations ou de
supprimer son compte.

L'interface est responsive (mobile, tablette, ordinateur) et propose un thème clair et un thème
sombre.

### Technologies

| Couche | Technologie | Rôle dans le projet |
|---|---|---|
| Interface | Vue 3, TypeScript, Vite, Pinia, Vue Router, Tailwind CSS 4 | application monopage |
| Composants | Headless UI, Heroicons, Tiptap, vee-validate + Yup | listes, icônes, éditeur, validation |
| API | Node.js 22, Express 4 (CommonJS) | routes REST `/api/auth`, `/api/user`, `/api/todo` |
| Base de données | MySQL (développement et production), SQLite en mémoire (tests) | persistance via Sequelize 6 |
| Authentification | JWT RS256 + bcrypt | jeton Bearer, mot de passe haché |
| Tests | Jest + Supertest (API), Vitest (unitaire), Cypress (bout en bout) | contrôles automatiques |
| Qualité | ESLint 9, Prettier 3 | lint et formatage |
| Exécution | PM2 + nginx sur une VM Ubuntu | service applicatif et serveur web |
| CI/CD | GitHub Actions | automatisation complète |

### Fonctionnement

1. L'utilisateur s'inscrit depuis la page d'inscription ; l'API hache le mot de passe avec bcrypt
   et renvoie un jeton JWT signé en RS256.
2. Le jeton est stocké côté navigateur et ajouté en en-tête `Authorization: Bearer` à chaque appel.
3. Le middleware d'authentification vérifie la signature avec la clé publique, puis la route agit
   sur les tâches de l'utilisateur connecté.
4. Les tâches sont persistées dans MySQL en développement et en production ; en mode test,
   Sequelize bascule sur une base SQLite en mémoire, remise à zéro entre deux tests.

### Architecture

```text
Navigateur
   │  HTTPS
   ▼
nginx (VM Ubuntu)          :80 / :8080 selon l'environnement
   ├── fichiers statiques  frontend/dist (Vue compilé par Vite)
   └── /api                → 127.0.0.1:3000 (production) ou :3001 (test)
                                   │
                                   ▼
                            PM2 → Express
                                   │
                                   ▼
                              MySQL 8
```

Le dépôt est organisé en trois dossiers : `backend/` (API CommonJS), `frontend/` (application Vue
en modules ES) et `Doc/` (documentation). Deux `package-lock.json` séparés garantissent des
installations reproductibles avec `npm ci`.

## c. Actions nécessaires au fonctionnement

### Backend

| Action | Commande | Détail |
|---|---|---|
| Audit des paquets | `npm audit --omit=dev --audit-level=high` | échoue sur une vulnérabilité haute ou critique |
| Lint | `npx eslint . --max-warnings=0` | zéro erreur, zéro avertissement |
| Tests | `npm run test:ci` | Jest + Supertest, SQLite en mémoire, couverture produite |
| Build | aucun | code CommonJS exécuté directement par Node |
| Exécution | `node app.js` en développement, `pm2 startOrReload ecosystem.config.js` en production | variables lues dans `.env` ou `/etc/todo/<env>.env` |

### Frontend

| Action | Commande | Détail |
|---|---|---|
| Audit des paquets | `npm audit --omit=dev --audit-level=high` | dépendances servies au navigateur uniquement |
| Lint | `npx eslint . --max-warnings=0` | règles Vue + TypeScript |
| Vérification de types | `npm run type-check` (`vue-tsc --noEmit`) | pas encore un gate de la CI, voir point j |
| Tests unitaires | `npm run test:ci` (`vitest run --coverage`) | 5 fichiers, 29 tests, seuil 80/75/80/80 sur le code partagé |
| Tests bout en bout | `cypress run --browser <nom>` | trois navigateurs : Chrome, Firefox, Edge |
| Build | `npm run build-only` (`vite build`) | sortie dans `frontend/dist` |
| Exécution | `npm run dev` en développement | fichiers statiques servis par nginx en production |

### Développement et production

| Point | Développement | Production |
|---|---|---|
| Base de données | MySQL local (conteneur Docker) | MySQL de la VM, base `todo_production` |
| Variables d'environnement | `backend/.env` non versionné | `/etc/todo/production.env` sur la VM |
| Clés JWT | paire locale dans `backend/config/keys/` | générée une fois sur la VM, conservée |
| Interface | serveur Vite avec proxy `/api` vers `localhost:3000` | `frontend/dist` copié, servi par nginx |
| Processus | `node --watch app.js` | PM2, nom de processus `todo-production` |
| Journalisation | console | `pm2 logs todo-production` |

## d. Étapes des workflows CI/CD

### `ci.yml` - intégration et déploiement de test

| Ordre | Job | Contenu | Condition | Sortie |
|---|---|---|---|---|
| 1 | `install` | `npm ci` backend + frontend, cache npm, installation du binaire Cypress et mise en cache | à chaque push, PR ou lancement manuel | `node_modules` et `~/.cache/Cypress` en cache |
| 2a | `Backend` | audit, ESLint, Jest avec couverture (SQLite en mémoire) | après `install` | artefact `backend-coverage` |
| 2b | `Frontend` | audit, ESLint | après `install`, en parallèle de `Backend` | - |
| 3 | `build` | `vite build` | après `Backend` et `Frontend` | artefact `frontend-dist` |
| 4 | `e2e` | matrice `chrome`, `firefox`, `edge` ; backend `NODE_ENV=test` et preview sur `:4173` démarrés par `start-server-and-test` | après `build` | artefacts `cypress-<navigateur>` (vidéos et captures) |
| 5 | `deploy` | rsync du bundle et du backend, `npm ci --omit=dev`, `pm2 startOrReload`, vérification HTTP | push sur `main` uniquement, après `build` et les trois `e2e` | environnement de test à jour |

Chaque job réutilise les `node_modules` mis en cache par `install` avec
`actions/cache/restore` et `fail-on-cache-miss: true` : un cache manquant fait échouer le job au
lieu de relancer discrètement une installation complète.

Le job `deploy` publie dans son résumé la version déployée (SHA court), la VM cible et l'adresse
publique. La vérification interroge nginx sur la VM : `/` doit répondre `200` et `/api/todo`
`401` sans jeton (l'API répond et l'authentification protège). En cas d'échec, le run affiche
`pm2 status` et les 30 dernières lignes de `pm2 logs` avant de s'arrêter.

### `deploy-production.yml` - mise en production manuelle

| Ordre | Job | Contenu | Condition |
|---|---|---|---|
| 0 | `guard` | refuse le run si la confirmation saisie n'est pas `DEPLOY` | immédiat |
| 1 | `verify` | checkout du ref demandé, `npm ci`, ESLint backend et frontend, Jest, `vite build` | après `guard` |
| 2 | `deploy` | approbation de l'environnement `production`, rsync, `pm2 startOrReload`, vérification HTTP, contrôle de l'adresse publique | après `verify` |

Le workflow n'a qu'un déclencheur : `workflow_dispatch`. Aucun `push`, aucune planification,
aucun `workflow_run` : même si la CI de `main` est verte, la production ne part pas sans un clic
et une saisie. Les secrets de production (`SSH_KEY_PROD`, `TS_OAUTH_CLIENT_ID_PROD`,
`TS_OAUTH_SECRET_PROD`) sont distincts de ceux du test.

### Conditions et dépendances

- `install` est le seul point d'entrée : tout le reste en dépend.
- `Backend` et `Frontend` n'ont aucune dépendance entre eux : ils tournent en parallèle.
- `build` exige les deux ; `e2e` exige `build` ; `deploy` exige `build` et les trois `e2e`.
- Un seul échec, y compris sur un seul navigateur, laisse le run rouge et empêche le déploiement.
- `concurrency` annule les runs obsolètes d'une PR, mais jamais un run en cours sur `main`.
- `permissions: contents: read` : le jeton du workflow ne peut rien écrire dans le dépôt.

## e. Schéma initial du workflow

Le schéma ci-dessous décrit les deux couloirs : la chaîne automatique (push ou PR) et la mise en
production manuelle.

![Schéma du workflow CI/CD](./img/rapport/diagramme-workflow.png)

*Figure 1 - schéma du workflow complet, conditions et dépendances. Source éditable :
`Doc/diagramme-workflow.drawio` ; image produite par `Doc/tools/build-diagram.mjs`.*

Le fichier `.drawio` et l'image sortent du même modèle : les positions, les couleurs et les
flèches sont décrites une seule fois dans le script, puis exportées en trois formats (draw.io,
SVG, PNG). Le schéma ne peut donc pas diverger du document.

## f. Rapport de déploiement

### Environnement de test

| Élément | Valeur |
|---|---|
| Déclencheur | `push` sur `main`, après tous les contrôles |
| Dossier sur la VM | `/var/www/todo/staging` |
| nginx | `:8080` → backend `:3001` |
| Base MySQL | `todo_staging` |
| Processus PM2 | `todo-staging` |
| Adresse publique | <https://m324-vm-d.tailefea5d.ts.net:8443> |
| Vérification automatique | `/` = `200`, `/api/todo` = `401`, puis contrôle de l'adresse publique |

### Environnement de production

| Élément | Valeur |
|---|---|
| Déclencheur | bouton *Run workflow*, saisie `DEPLOY`, approbation de l'environnement |
| Dossier sur la VM | `/var/www/todo/production` |
| nginx | `:80` → backend `:3000` |
| Base MySQL | `todo_production` |
| Processus PM2 | `todo-production` |
| Adresse publique | <https://m324-vm-d.tailefea5d.ts.net> |
| Vérification automatique | `/` = `200`, `/api/todo` = `401`, puis contrôle de l'adresse publique |

### Retour arrière

Le workflow de production accepte n'importe quel ref (tag, branche ou SHA). Rejouer *Run
workflow* avec le tag de la version précédente suffit à revenir en arrière. La copie se fait avec
`rsync --delete` : les fichiers de la version fautive disparaissent. Les fichiers
`/etc/todo/*.env` et les clés JWT restent sur la VM, hors dépôt, et ne sont jamais écrasés.

### Statut

| Contrôle | État |
|---|---|
| CI sur `main` (audit, lint, tests, build, E2E) | verte sur les derniers runs mesurés |
| Environnement de test | déployé automatiquement à chaque push vert sur `main` |
| Environnement de production | prêt ; déclenchement manuel, protégé par confirmation et approbation |
| Secrets | dans GitHub Secrets, jamais dans le YAML ni dans les logs |

Les mesures de durée relevées dans l'onglet Actions : 183 s au run n° 16 (sans cache
`node_modules`), 102 s au run n° 21 (cache restauré, soit -44 %), 202 s au run n° 25 avec les
trois navigateurs E2E. Le cache représente 59 s des 81 s gagnées. Le détail étape par étape
figure dans `Doc/documentation-technique.md`.

**Conclusion :** la chaîne est complète du commit jusqu'au serveur. Le test se déploie seul quand
tout est vert ; la production exige une décision humaine et peut être annulée en rejouant un tag.
Aucune version non testée ne peut partir.

## g. Rapport de couverture

### Backend

Jest produit un rapport de couverture publié en artefact `backend-coverage` (lcov, cobertura,
HTML) à chaque run, même quand les tests échouent.

| Mesure | Valeur | Seuil exigé |
|---|---|---|
| Instructions | 76,8 % | 75 % |
| Lignes | 78,2 % | 75 % |
| Branches | 50,0 % | 50 % |
| Fonctions | 61,7 % | 60 % |

Ces seuils sont dans `coverageThreshold` (package.json du backend). Si la couverture baisse, le job
échoue : c'est un cliquet anti-régression, pas un simple indicateur.

![Rapport de couverture backend](./img/rapport/coverage-backend.png)

*Figure 2 - rapport de couverture backend (capture du résumé Jest ou du HTML de
`backend/coverage/`, artefact `backend-coverage` du dernier run).*

### Frontend

Vitest couvre le code partagé du frontend : stores Pinia, services d'appel à l'API, helper
`fetchWrapper` et guards de routeur. Cinq fichiers de spec, 29 tests. La couverture sort en HTML,
lcov et texte ; les seuils de `vite.config.ts` (80 % instructions, lignes et fonctions ; 75 %
branches) font échouer le job `Frontend` si elle baisse.

| Mesure | Valeur | Seuil exigé |
|---|---|---|
| Instructions | 98,6 % | 80 % |
| Branches | 88,9 % | 75 % |
| Fonctions | 100 % | 80 % |
| Lignes | 99,3 % | 80 % |

![Rapport de couverture frontend](./img/rapport/coverage-frontend.png)

*Figure 3 - rapport de couverture frontend, capture du HTML de `frontend/coverage/` produit par
`npm run test:ci` (artefact `frontend-coverage`).*

**Limite assumée :** le point 7.4.3.g du cahier des charges attend une couverture backend **et**
frontend. Les deux chiffres sont maintenant fournis. Côté frontend, la mesure porte sur le code
partagé (`src/shared/`) ; les vues `.vue` restent couvertes par les trois suites Cypress, pas par
Vitest. La couverture numérique ne remplace donc pas les tests bout en bout, elle les complète.

## h. Capture du schéma GitHub Actions

![Graphe des jobs du workflow CI](./img/rapport/actions-jobs.png)

*Figure 4 - capture à insérer : graphe des jobs affiché par GitHub Actions sur un run vert de
`main` (install → Backend et Frontend → Build → E2E x3 → Déploiement test).*

Cette capture doit montrer la parallélisation réelle : deux branches après `install`, puis la
convergence vers `Build`. C'est la preuve visuelle de l'optimisation demandée au point 7.3.1.d.

## i. Usage de l'intelligence artificielle

L'IA a servi d'assistant, jamais de substitut à la compréhension.

**Ce qui a été fait avec l'IA :**

- rédaction et relecture des workflows YAML (structure des jobs, `needs`, cache, matrice) ;
- recherche d'erreurs dans les logs de CI et proposition de corrections ;
- rédaction initiale des documents du dossier `Doc/` ;
- génération de ce rapport et du schéma, à partir des scripts du dépôt.

**Ce qui n'a pas été délégué :**

- les décisions d'architecture (deux environnements, PM2 plutôt que conteneurs, seuils de
  couverture) ;
- la configuration de la VM, des secrets et de la protection de `main` ;
- la validation de chaque modification : lint, tests, build et lecture du diff.

**Règles appliquées :**

- aucun secret, aucune clé privée et aucun fichier `.env` transmis à un outil en ligne ;
- chaque proposition de l'IA est lue, testée localement, puis committée avec un message qui
  explique le pourquoi ;
- une correction suggérée par l'IA qui ne passe pas les contrôles n'est pas conservée.

Le code reste explicable ligne par ligne par les deux membres du groupe, comme l'exige le point 8
du cahier des charges.

## j. Conclusion

Le pipeline couvre les exigences du cahier des charges :

- déploiement automatique sur l'environnement de test à chaque push sur `main` (point 7.3.1.a) ;
- déploiement en production uniquement manuel, avec confirmation et approbation (point 7.3.1.b) ;
- audit des dépendances, lint et tests côté backend et frontend, E2E sur trois navigateurs
  (point 7.3.1.c) ;
- jobs parallèles, cache npm et cache du binaire Cypress, gains mesurés (point 7.3.1.d) ;
- deux environnements isolés sur un serveur dédié (point 7.3.1.e) ;
- rapports de couverture Codecov pour le backend, les tests unitaires frontend et les E2E
  frontend (points 7.3.1.f.i et f.ii), avec seuils par drapeau dans `codecov.yml` ;
- badges de statut, de couverture et de release dans le README (point 7.3.1.f.iii) ;
- check « Conflits de fusion » sur les PR vers `main` (point 7.3.1.f.iv) et workflow de triage
  automatique des nouvelles issues (point 7.3.1.f.v) ;
- workflows commentés et architecture documentée (point 7.4.1 en partie).

**Points restants, par ordre de priorité :**

1. Publier la release GitHub avec tag de version et notes (point 7.4.1).
2. Insérer la capture du graphe GitHub Actions (figure 4) depuis un run réel.
3. Côté GitHub : créer le secret `CODECOV_TOKEN`, installer l'application Codecov, ajouter le check
   « Conflits de fusion » aux checks requis de `main` et, si besoin, définir la variable
   `TRIAGE_ASSIGNEE`.

Ce qui a été appris : une CI utile est courte et bloquante. Tester sans base externe, paralléliser
les jobs et mettre en cache ce qui coûte cher transforme une attente de trois minutes en une
attente de cent secondes. Le vrai bénéfice n'est pas la vitesse : c'est qu'une erreur est signalée
au moment du commit, par une machine, et non trois semaines plus tard par un utilisateur.
