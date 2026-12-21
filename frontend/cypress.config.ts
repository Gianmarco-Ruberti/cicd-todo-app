import { defineConfig } from 'cypress'
import registerCodeCoverageTasks from '@cypress/code-coverage/task'

// Les URLs et identifiants de test sont injectables par variables
// d'environnement (issue #9) : la CI (matrice Chrome / Firefox / Edge) les
// surcharge, le poste de dev garde les valeurs par défaut.
export default defineConfig({
  e2e: {
    baseUrl: process.env.E2E_BASE_URL || 'http://localhost:4173',
    // Cypress >= 13 n'enregistre plus de vidéo par défaut : sans ça, l'artefact
    // `cypress-<navigateur>` ne contiendrait que les captures d'échec.
    video: true,
    setupNodeEvents(on, config) {
      // Collecte la couverture Istanbul de l'application (issue #13) et écrit
      // le rapport dans coverage-e2e/ (voir .nycrc.json).
      registerCodeCoverageTasks(on, config)
      return config
    },
    env: {
      BACKEND_URL: process.env.E2E_BACKEND_URL || 'http://localhost:3000',
      USER_EMAIL: process.env.E2E_USER_EMAIL || 'john@example.com',
      USER_PASSWORD: process.env.E2E_USER_PASSWORD || 'GRY0xa7jRRPfLy9XxC3v',
    },
  },
  // Cypress 15 expose la configuration du plugin via `expose.codeCoverage`.
  expose: {
    codeCoverage: {
      exclude: ['cypress/**/*.*'],
    },
  },
})
