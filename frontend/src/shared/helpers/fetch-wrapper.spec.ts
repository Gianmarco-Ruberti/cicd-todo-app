import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { fetchWrapper } from './fetch-wrapper';
import { useUser } from '../stores';
import type { User } from '../interfaces';

const fetchMock = vi.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

// Réponse minimale au format attendu par handleResponse.
function jsonResponse(payload: unknown, status = 200, statusText = 'OK') {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    text: async () => (payload === undefined ? '' : JSON.stringify(payload)),
  };
}

const user: User = {
  name: 'Test',
  email: 'test@example.com',
  password: 'secret',
  address: '',
  zip: '',
  location: '',
};

let store: ReturnType<typeof useUser>;

describe('fetchWrapper', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    fetchMock.mockReset();
    store = useUser();
    store.currentUser = null;
    store.token = '';
  });

  it('ajoute le jeton Bearer sur une URL /api quand un jeton existe', async () => {
    store.token = 'jeton-123';
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));

    await fetchWrapper.get('/api/todo');

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/todo');
    expect(options.method).toBe('GET');
    expect(options.headers.Authorization).toBe('Bearer jeton-123');
  });

  it("n'ajoute pas de jeton hors /api et sans jeton", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));

    await fetchWrapper.get('/api/todo');
    await fetchWrapper.get('/public');

    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('');
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('');
  });

  it('sérialise le corps en JSON avec le bon Content-Type', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: 1 }));

    await fetchWrapper.post('/api/todo', { text: 'courses' });

    const options = fetchMock.mock.calls[0][1];
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(options.body).toBe(JSON.stringify({ text: 'courses' }));
  });

  it('déconnecte et rejette le message sur une réponse 401', async () => {
    store.currentUser = user;
    store.token = 'jeton-123';
    const logout = vi.spyOn(store, 'logout').mockImplementation(() => {});
    fetchMock.mockResolvedValue(jsonResponse({ message: 'Jeton invalide' }, 401, 'Unauthorized'));

    await expect(fetchWrapper.get('/api/user')).rejects.toBe('Jeton invalide');
    expect(logout).toHaveBeenCalled();
  });

  it('rejette le statusText quand la réponse ne contient pas de message', async () => {
    fetchMock.mockResolvedValue(jsonResponse(undefined, 500, 'Internal Server Error'));

    await expect(fetchWrapper.get('/api/todo')).rejects.toBe('Internal Server Error');
  });
});
