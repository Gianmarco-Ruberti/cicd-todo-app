# Schéma du workflow CI/CD — v2

Version simple. Source : CdC §7.3.1 et issues du repo.

```mermaid
flowchart TD
    A["Push / PR (main)"] --> B["Install<br/>+ cache"]
    B --> CBack["Audit Backend"]
    B --> CFront["Audit Frontend"]
    CFront --> DFront["Lint Frontend"]
    CBack --> DBack["Lint Backend"]
    DBack --> EBack["Tests Backend"]

    EBack --> F["Build"]
    DFront --> F

    F --> G["E2E Tests<br/>Chrome / Firefox / Edge"]

    G --> H["Staging deploy"]

```

- Trait plein : étape obligatoire.
- Pointillé : action manuelle.
- La même suite Cypress tourne sur Chrome, Firefox et Edge ; un seul échec suffit à bloquer
  le déploiement. Chaque navigateur envoie sa couverture E2E à Codecov (drapeau `frontend`).
- Les jobs `Backend` et `Frontend` envoient leur couverture à Codecov (drapeaux `backend` et
  `frontend-unit`) ; une panne Codecov ne casse pas la CI.
- La prod n'est jamais déployée automatiquement.
- Workflows annexes : `pr-conflict.yml` (check « Conflits de fusion » sur les PR vers `main`)
  et `issue-triage.yml` (assignation + label `triage` à l'ouverture d'une issue).
