// vite.config.ts
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import istanbul from 'vite-plugin-istanbul'
//import svgLoader from 'vite-svg-loader'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig(({ mode }) => {
  // Le build E2E (`vite build --mode test`) est instrumenté pour la couverture
  // Cypress (issue #13). Vitest utilise aussi le mode test : on l'exclut pour
  // ne pas superposer les compteurs Istanbul à la couverture v8 unitaire.
  const e2eCoverage = mode === 'test' && !process.env.VITEST

  return {
    plugins: [
      vue(),
      vueJsx(),
      //svgLoader(),
      e2eCoverage &&
        istanbul({
          include: ['src/**/*.ts', 'src/**/*.vue'],
          exclude: [
            'src/**/*.spec.ts',
            'src/shared/interfaces/**',
            'src/shared/**/index.ts',
          ],
          extension: ['.ts', '.vue'],
          requireEnv: false,
          forceBuildInstrument: true,
          cypress: true,
        }),
    ],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    build: {
      sourcemap: true,
    },
    css: {
      preprocessorOptions: {
        scss: {
          api: 'modern-compiler',
        },
      },
    },
    server: {
      proxy: {
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: true,
          secure: false,
        },
      },
    },
    // Tests unitaires : jsdom pour localStorage et window, couverture limitée au
    // code partagé (stores, services, helpers, guards) — les vues sont couvertes
    // par les suites Cypress.
    test: {
      environment: 'jsdom',
      include: ['src/**/*.spec.ts'],
      coverage: {
        provider: 'v8',
        reporter: ['text', 'html', 'lcov'],
        include: ['src/shared/**/*.ts'],
        exclude: ['src/shared/**/index.ts', 'src/shared/interfaces/**'],
        // Cliquet anti-régression : une baisse de couverture fait échouer le job.
        thresholds: {
          statements: 80,
          branches: 75,
          functions: 80,
          lines: 80,
        },
      },
    },
  }
})
