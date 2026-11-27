const request = require('supertest');

const { initApp, stopApp } = require('../app');

let app;

beforeAll(async () => {
  const out = await initApp({ listen: false });
  app = out.app;
});

afterAll(async () => {
  await stopApp();
});

describe('Fallback de l\'API', () => {
  // Sans build frontend (DIST_DIR absent), toute route inconnue doit répondre
  // un 404 JSON : c'est ce que voient les clients qui se trompent d'URL.
  test('GET /route-inconnue → 404 JSON', async () => {
    const res = await request(app).get('/route-inconnue');

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Introuvable');
  });
});
