# todo-app

[![CI](https://github.com/Gianmarco-Ruberti/cicd-todo-app/actions/workflows/ci.yml/badge.svg)](https://github.com/Gianmarco-Ruberti/cicd-todo-app/actions/workflows/ci.yml)
[![Déploiement test](https://img.shields.io/badge/d%C3%A9ploiement-test-2ea44f)](https://m324-vm-d.tailefea5d.ts.net:8443)
[![Couverture backend](https://codecov.io/gh/Gianmarco-Ruberti/cicd-todo-app/branch/main/graph/badge.svg?flag=backend)](https://codecov.io/gh/Gianmarco-Ruberti/cicd-todo-app?flag=backend)
[![Couverture frontend](https://codecov.io/gh/Gianmarco-Ruberti/cicd-todo-app/branch/main/graph/badge.svg?flag=frontend)](https://codecov.io/gh/Gianmarco-Ruberti/cicd-todo-app?flag=frontend)
[![Couverture frontend unitaire](https://codecov.io/gh/Gianmarco-Ruberti/cicd-todo-app/branch/main/graph/badge.svg?flag=frontend-unit)](https://codecov.io/gh/Gianmarco-Ruberti/cicd-todo-app?flag=frontend-unit)
[![Dernière release](https://img.shields.io/github/v/release/Gianmarco-Ruberti/cicd-todo-app)](https://github.com/Gianmarco-Ruberti/cicd-todo-app/releases/latest)

This simple Todo app use in frontend responsive made with Vue3 using TypeScript and 
TailWinCSS for the HTML view.

The backend API is made with Node.js 22+ and Express and MySQL for data storage.

The frontend offer the possibility to switch from *Dark* ot *Light* theme.

To run respectively the backend and the frontend, find for each the instruction in the README files.

- [Backend](./backend/README.md)
- [Frontend](./frontend/README.md)

## Couverture et workflows

Les rapports de couverture sont publiés sur [Codecov](https://codecov.io/gh/Gianmarco-Ruberti/cicd-todo-app) :
`backend` (Jest + Supertest), `frontend-unit` (Vitest) et `frontend` (Cypress E2E, fusionné
sur Chrome, Firefox et Edge). Les workflows GitHub Actions sont dans
[`.github/workflows/`](./.github/workflows) : `ci.yml`, `deploy-production.yml`,
`pr-conflict.yml` (conflits de fusion) et `issue-triage.yml` (triage des issues).

## The interface

### Todos

![Todos](./img/tasks.png)

### Login

![Login](./img/login.png)

### Register

![Register](./img/register.png)

### Profile

![Profile](./img/profile.png)



