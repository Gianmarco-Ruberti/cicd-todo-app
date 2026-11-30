import { defineConfig } from 'cypress'

// Les URLs et identifiants de test sont injectables par variables
// d'environnement (issue #9) : la CI (matrice Chrome / Firefox / Edge) les
// surcharge, le poste de dev garde les valeurs par défaut.
export default defineConfig({
  e2e: {
    baseUrl: process.env.E2E_BASE_URL || 'http://localhost:4173',
    // Cypress >= 13 n'enregistre plus de vidéo par défaut : sans ça, l'artefact
    // `cypress-<navigateur>` ne contiendrait que les captures d'échec.
    video: true,
    env: {
      BACKEND_URL: process.env.E2E_BACKEND_URL || 'http://localhost:3000',
      USER_EMAIL: process.env.E2E_USER_EMAIL || 'john@example.com',
      USER_PASSWORD: process.env.E2E_USER_PASSWORD || 'GRY0xa7jRRPfLy9XxC3v',
    },
  },
});
