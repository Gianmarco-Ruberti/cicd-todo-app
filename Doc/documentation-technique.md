# Documentation technique CI/CD - Todo App (P_DevOps 324)

| | |
|---|---|
| **Projet** | `cicd-todo-app` - support du cours P_DevOps 324 |
| **Public** | développeur qui reprend le dépôt et doit construire le pipeline |
| **Document lié** | [Documentation fonctionnelle](./documentation-fonctionnelle.md) |
| **Sources** | code, `README-DOCKER.md`, CdC |

> Le livrable du cours est le **pipeline CI/CD**, pas l'application. Celle-ci sert de système à
> tester : elle est décrite ici uniquement dans ce qui influence la CI (démarrage, base de test,
> build, routes de santé). Les workflows sont dans `.github/workflows/` ; ce document décrit le
> pipeline, les prérequis, les pièges et les rapports (Codecov, conflits de PR, triage).

---

## 1. Ce que la CI doit savoir de l'application

| Élément | Valeur utile pour la CI |
|---|---|
| Backend | Express 4, CommonJS, entrée `backend/app.js`, port `3000` |
| Frontend | Vue 3 + Vite 6, build dans `frontend/dist`, preview sur `4173` |
| Base | MySQL via `DB_URL` ; SQLite `:memory:` si `NODE_ENV=test` |
| Auth | JWT RS256, clé privée **absente du dépôt** (`*.key` ignoré) |
| Tests back | Jest + Supertest, `backend/tests/**/*.test.js` |
| Tests front | Vitest (specs `src/shared/**/*.spec.ts`) + Cypress e2e (Chrome, Firefox, Edge), couverture E2E Istanbul dans `frontend/coverage-e2e/` |
| Santé | `GET /api/todo` renvoie 401 sans token = serveur vivant |
| Reset test | `POST /test/reset`, actif seulement si `NODE_ENV=test` |

---

## 2. État du dépôt au départ

| Élément | État | Impact CI |
|---|---|---|
| `.github/workflows/` | absent | rien n'est automatisé |
| `Dockerfile` | absent | l'étape image est à créer de zéro |
| `.nvmrc` | absent | version Node non épinglée |
| `package-lock.json` | présent dans `backend/` et `frontend/` | `npm ci` reproductible |
| Specs Vitest | absentes | `vitest run` échoue « No test files found » |
| Prettier | non conforme | `prettier --check` rouge aujourd'hui |
| `npm run lint` | `--fix` des deux côtés | corrige au lieu de détecter |
| PM2 | `./index.js`, port 80 | déploiement cassé |
| Front statique | `express.static('../dist')` | ne sert pas `frontend/dist` |
| Mongo / Redis | lancés, non branchés | inutiles en CI |
| Cypress | Chrome uniquement, identifiants en dur | matrice 3 navigateurs à faire |

---

## 3. Pipeline cible

schema : [schema du workflow](./schema-workflow-v1.md)

Ordre voulu : échouer en 30 secondes plutôt qu'en 15 minutes. Les contrôles statiques passent
avant les tests, les tests avant le build, le build avant l'e2e, l'e2e avant l'image.

| # | Job | Commande (cwd) | Preuve / gate |
|---|---|---|---|
| 1 | Install | `npm ci` (`backend/`, `frontend/`) | cache npm, lockfile respecté |
| 2 | Lint | `npx eslint .` (`backend/`, `frontend/`) | 0 erreur |
| 3 | Typecheck | `npm run type-check` (`frontend/`) | 0 erreur TS |
| 4 | Tests back | `npm run test:ci` (`backend/`) | artefact `backend-coverage` (lcov + cobertura) + seuil 75/50/60/75 + upload Codecov drapeau `backend` |
| 5 | Tests front | `npm run test:ci` (`frontend/`) | artefact `frontend-coverage` + seuil 80/75/80/80 + upload Codecov drapeau `frontend-unit` |
| 6 | Build | `npm run build` (`frontend/`) | `frontend/dist/` |
| 7 | E2E | matrice `[chrome, firefox, edge]` : `e2e:servers` (backend `start:e2e` + preview) puis `cypress run --browser <navigateur>` | 3 suites vertes, artefact `cypress-<navigateur>` (vidéos + captures d'échec), artefact `e2e-coverage-<navigateur>` + upload Codecov drapeau `frontend` (fusionné sur les 3 navigateurs) |
| 8 | Image | `docker build` + push GHCR | tag SHA court + `latest` |
| 9 | Deploy | SSH + PM2/conteneur, **main seulement** | `/api/todo` répond |

### Pourquoi ces choix (à reprendre dans le rapport)

- **Lint et typecheck avant les tests** : quelques secondes contre plusieurs minutes.
- **Tests backend sans service** : `NODE_ENV=test` bascule sur SQLite mémoire ; aucun conteneur
  MySQL à démarrer, exécution rapide et déterministe. C'est l'argument technique le plus fort.
- **Couverture en artefact et sous seuil** : `jest --coverage` produit `backend/coverage/`
  (`lcov.info`, `cobertura-coverage.xml`, HTML), publié en artefact `backend-coverage` même si les
  tests échouent. `coverageThreshold` (75 % statements/lines, 50 % branches, 60 % fonctions, soit
  le niveau actuel : mesuré 76,8 % statements, 78,2 % lignes, 50 % branches, 61,7 % fonctions)
  fait échouer le job dès que la couverture régresse. Preuve chiffrée
  exploitable pour le rapport (CdC §7.4.3.g).
- **E2E séparés** : lents et fragiles ; à réserver aux PR et à `main`, ou en nightly.
- **Matrice 3 navigateurs** : la même suite rejoue sur Chrome, Firefox et Edge. Un bug propre
  à un moteur est attrapé avant la mise en ligne, sans dupliquer les tests ; coût : trois jobs
  parallèles, `fail-fast: false` pour connaître les trois résultats.
- **Build avant e2e** : on teste le bundle de production, pas le serveur de dev.
- **Image taguée par SHA** : déploiement reproductible, rollback immédiat.

### Mesures avant / après (issue #11)

Comparaison à périmètre de jobs comparable, même dépôt, même type de runner (`ubuntu-latest`).
Durées relevées dans les timestamps des runs et des jobs GitHub Actions, arrondies à la seconde.

| Run | Contenu du run | `Install` | Total |
|---|---|---|---|
| [#16](https://github.com/Gianmarco-Ruberti/cicd-todo-app/actions/runs/45964271449) | install -> Back/Front -> build -> deploy, **sans cache `node_modules` réutilisable** | 91 s | **183 s** |
| [#17](https://github.com/Gianmarco-Ruberti/cicd-todo-app/actions/runs/45985834419) | idem, cache toujours froid | 98 s | 172 s |
| [#21](https://github.com/Gianmarco-Ruberti/cicd-todo-app/actions/runs/46416399020) | idem, **cache `node_modules` restauré** | **32 s** | **102 s** |
| [#25](https://github.com/Gianmarco-Ruberti/cicd-todo-app/actions/runs/46421482256) | idem + **E2E sur trois navigateurs** | 40 s | 202 s |

Détail étape par étape, #16 (avant) contre #21 (après) :

| Étape | #16 | #21 | Écart |
|---|---|---|---|
| `Install` (`npm ci` x 2 + cache) | 91 s | 32 s | -59 s |
| `Backend` (audit, lint, jest, couverture) | 18 s | 21 s | +3 s |
| `Frontend` (audit, lint) | 22 s | 16 s | -6 s |
| `Build` (vite) | 25 s | 18 s | -7 s |
| `Déploiement test` | 32 s | 21 s | -11 s |
| **Total** | **183 s** | **102 s** | **-81 s (-44 %)** |

Ce que les chiffres montrent :

- **Le cache `node_modules` est le gain principal** : 59 s des 81 s économisées. `Install` passe de
  la moitié du run à un tiers. Preuve dans les logs : `Cache restored from key:
  node-modules-Linux-0c8ca80c...`, puis `fail-on-cache-miss: true` sur les jobs suivants - un cache
  manquant fait échouer le job au lieu de relancer `npm ci` en silence.
- **Les jobs `Backend` et `Frontend` tournent réellement en parallèle** : 21 s + 16 s de travail
  exécuté en ~21 s de mur (enchaînés, le run prendrait ~37 s de plus). Les deux démarrent après
  `Install` et ne dépendent pas l'un de l'autre.
- **`Build` et `Déploiement` ne refont pas le travail** : le bundle est construit une seule fois
  (25 s au #16, 18 s au #21) puis repris par le déploiement via l'artefact `frontend-dist` (21 s au
  #21, sans rebuild front).
- **Le coût de l'E2E est mesuré, pas caché** : #25 prend 202 s, soit +100 s par rapport à #21, alors
  que `Install` reste à 40 s. Les trois navigateurs tournent en parallèle (Chrome 70 s, Firefox
  85 s, Edge 88 s : 243 s de travail en un run de 202 s). C'est le prix de la couverture
  multi-moteurs, pas une régression du cache.

Ce que la mesure ne prouve pas :

- La variance des runners GitHub se compte en secondes : #25 restaure le même cache que #21 et
  affiche pourtant 40 s au lieu de 32 s, sans changement de clé.
- Le gain du cache du binaire Cypress (`~/.cache/Cypress`, ~200 Mo, téléchargé une fois pour le run
  au lieu d'une fois par job E2E) n'a pas été isolé par une mesure dédiée : il n'apparaît pas dans
  les totaux ci-dessus.
- Aucun cache de navigateurs **Playwright** n'est prévu, et ce n'est pas un oubli : les E2E sont en
  **Cypress**, et Chrome, Firefox et Edge sont déjà installés dans l'image `ubuntu-latest` (rien à
  télécharger, donc rien à cacher). L'équivalent utile - le binaire Cypress - est en cache. Une
  migration vers Playwright imposerait un cache `~/.cache/ms-playwright` indexé sur le lockfile.

---

## 3bis. Couverture Codecov et workflows optionnels (issues #13 à #17)

### Rapports de couverture

| Drapeau Codecov | Source | Fichier | Seuil |
|---|---|---|---|
| `backend` | Jest + Supertest (job `Backend`) | `backend/coverage/lcov.info` | 75 % projet (cliquet Jest 75/50/60/75) |
| `frontend-unit` | Vitest (job `Frontend`) | `frontend/coverage/lcov.info` | 80 % projet (cliquet Vitest 80/75/80/80) |
| `frontend` | Cypress E2E (job `e2e`, 3 navigateurs) | `frontend/coverage-e2e/lcov.info` | Évolution (`target: auto`) |

- **Collecte E2E** : `vite-plugin-istanbul` n'instrumente que le build `--mode test` (hors Vitest),
  avec `forceBuildInstrument: true` ; `@cypress/code-coverage` collecte `window.__coverage__` et
  génère le rapport dans `frontend/coverage-e2e/` selon `.nycrc.json` (`all: true`, sources `src/`).
  Le build de production n'est jamais instrumenté.
- **Upload** : `codecov/codecov-action@v7` dans les jobs `Backend`, `Frontend` et `e2e`, token dans
  le secret `CODECOV_TOKEN`, `fail_ci_if_error: false` et `handle_no_reports_found: true` : une
  panne Codecov ne casse pas la CI. Chaque navigateur envoie son rapport sous le même drapeau
  `frontend` ; Codecov fusionne les uploads d'un même commit.
- **Configuration** : `codecov.yml` à la racine (validé par l'API Codecov) fixe les seuils par
  drapeau et rattache les chemins relatifs des lcov (`controllers/…` → `backend/controllers/…`,
  `src/…` → `frontend/src/…`) à l'arborescence du dépôt.
- **Badges README** : CI, déploiement test, `backend`, `frontend`, `frontend-unit` et dernière
  release. Ils reflètent `main` et nécessitent l'application GitHub Codecov + le secret
  `CODECOV_TOKEN` pour se mettre à jour.

### Workflows annexes

| Workflow | Déclencheur | Effet |
|---|---|---|
| `pr-conflict.yml` | `pull_request` vers `main` (`opened`, `synchronize`, `reopened`) | Check « Conflits de fusion » : `git fetch` de `main` et de `refs/pull/<n>/head`, puis `git merge-tree --write-tree --messages`. Code 0 = vert ; code 1 = rouge avec fichiers en conflit dans le résumé du run. Aucun secret. |
| `issue-triage.yml` | `issues: [opened]` | Assigne l'issue à `vars.TRIAGE_ASSIGNEE` (défaut `BlackAngelTVdev`) et pose le label `triage` (créé s'il manque). Déclencheur `opened` seul : pas de boucle sur `assigned`/`labeled`. Permission `issues: write`. |

À faire côté GitHub (non versionnable) : ajouter le check « Conflits de fusion » aux checks
requis de la protection de `main`, créer le secret `CODECOV_TOKEN` et l'application Codecov.

---

## 4. Sécurité de la chaîne

| Risque | Mesure |
|---|---|
| Secret dans le YAML ou les logs | GitHub Secrets, masquage, jamais d'`echo` |
| Token trop permissif | `permissions` minimales par workflow |
| Action compromise | épingler les actions (tag majeur, SHA en prod) |
| Identifiants de test | variables d'environnement, comptes jetables |
| Dépendances vulnérables | Dependabot + `npm audit` en information |
| Déploiement non maîtrisé | environment protégé + approbation |
| Artefacts sensibles | rétention courte, pas de `.env` ni `*.key` |

La clé privée JWT ne doit jamais être committée ni affichée : la régénérer à chaque job est plus
simple et suffisant pour des tests.

---

## 5. Collaboration et qualité

- Branches `feat/`, `fix/`, `ci/`, `docs/`, `chore/` -> PR vers `main`.
- Conventional Commits : `type(scope): message à l'impératif`.
- `main` protégée : checks requis (lint, typecheck, tests, build), CI rouge = merge bloqué.
- Un workflow = un fichier clair (`ci.yml`, `cd.yml`), `concurrency` activé.
- Definition of Done : code local, lint, typecheck, tests concernés, CI verte, doc à jour.

Interdits : `|| true`, `--passWithNoTests`, test supprimé pour passer, `push --force` sur `main`,
`--no-verify`, merge avec CI rouge.

---

## 6. Équivalents locaux des commandes CI

| CI | Local |
|---|---|
| `npm i` | `npm install` |
| `npx eslint .` | `npm run lint` (attention : `--fix`) |
| `npm run type-check` | idem |
| `npm run test:ci` | `npm run test:dev` (watch) |
| `npx vitest run` | `npm run test:unit` (watch) |
| `npm run build` | idem |
| `npm run e2e:run` | idem, avec backend `start:e2e` lancé ; rapport de couverture E2E dans `frontend/coverage-e2e/` |
| `npx start-server-and-test e2e:servers 'tcp:localhost:3000\|http://localhost:4173' "npx cypress run --browser firefox --e2e"` | idem avec un navigateur précis, servers gérés |