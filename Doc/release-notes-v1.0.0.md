# Release v1.0.0 — Todo App CI/CD

Texte à coller dans la release GitHub (point 7.4.1 du cahier des charges).

## Contenu

- code source complet : `backend/` (API Express, CommonJS) et `frontend/` (Vue 3 + TypeScript) ;
- workflows GitHub Actions commentés : `.github/workflows/ci.yml` (intégration et déploiement
  de test) et `.github/workflows/deploy-production.yml` (mise en production manuelle) ;
- documentation : `Doc/documentation-technique.md`, `Doc/documentation-fonctionnelle.md`,
  `Doc/procedure-mise-en-production.md` ;
- rapport CI/CD en PDF : `Doc/rapport-ci-cd.pdf` (source Markdown et schéma draw.io inclus) ;
- tests : Jest + Supertest (backend), Vitest (frontend), Cypress sur Chrome, Firefox et Edge.

## Chaîne CI/CD

`push` ou PR → `install` → `Backend` et `Frontend` en parallèle (audit, lint, tests) → `build`
→ `e2e` (matrix chrome / firefox / edge) → `Deploy test` sur `main` uniquement.

La production part uniquement par *Run workflow*, avec la saisie `DEPLOY` et l'approbation de
l'environnement `production`.

## Environnements

| Environnement | Adresse | Déclencheur |
|---|---|---|
| Test | <https://m324-vm-d.tailefea5d.ts.net:8443> | automatique sur `main` |
| Production | <https://m324-vm-d.tailefea5d.ts.net> | manuel, avec approbation |

## Vérifications

- `npm run test:ci` (backend) : 19 tests, couverture 76,8 % instructions ;
- `npm run test:ci` (frontend) : 29 tests, couverture 98,6 % instructions ;
- 3 navigateurs E2E verts ;
- `npm audit --omit=dev --audit-level=high` propre des deux côtés.
