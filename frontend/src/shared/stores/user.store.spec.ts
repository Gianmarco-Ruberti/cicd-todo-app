import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { User } from '../interfaces';

const mocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('@/router', () => ({ default: { push: mocks.push } }));
vi.mock('../services', () => ({
  login: vi.fn(),
  createUser: vi.fn(),
  fetchCurrentUser: vi.fn(),
  updateCurrentUser: vi.fn(),
  deleteCurrentUser: vi.fn(),
}));

import { useUser } from './user.store';
import * as services from '../services';

const user: User = {
  id: 1,
  name: 'Test',
  email: 'test@example.com',
  password: 'secret',
  address: 'Rue 1',
  zip: '1000',
  location: 'Lausanne',
};

describe('useUser', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('relit le jeton depuis le localStorage au démarrage', () => {
    localStorage.setItem('token', 'jeton-stocke');
    setActivePinia(createPinia());

    const store = useUser();

    expect(store.token).toBe('jeton-stocke');
    expect(store.currentUser).toBeNull();
  });

  it('enregistre utilisateur, jeton et redirige après le login', async () => {
    vi.mocked(services.login).mockResolvedValue({ user, token: 'jeton-123' } as never);
    const store = useUser();
    store.returnUrl = '/profil';

    await store.login({ email: user.email, password: user.password });

    expect(store.currentUser).toEqual(user);
    expect(store.token).toBe('jeton-123');
    expect(localStorage.getItem('token')).toBe('jeton-123');
    expect(mocks.push).toHaveBeenCalledWith('/profil');
  });

  it('redirige vers / quand aucune URL de retour n\u2019est mémorisée', async () => {
    vi.mocked(services.login).mockResolvedValue({ user, token: 'jeton-123' } as never);
    const store = useUser();

    await store.login({ email: user.email, password: user.password });

    expect(mocks.push).toHaveBeenCalledWith('/');
  });

  it('calcule isAuthenticated selon l\u2019utilisateur et le jeton', () => {
    const store = useUser();
    expect(store.isAuthenticated).toBe(false);

    store.currentUser = user;
    store.token = 'jeton-123';
    expect(store.isAuthenticated).toBe(true);
  });

  it('vide l\u2019état et le localStorage au logout', () => {
    const store = useUser();
    store.currentUser = user;
    store.token = 'jeton-123';
    localStorage.setItem('token', 'jeton-123');

    store.logout();

    expect(store.currentUser).toBeNull();
    expect(store.token).toBe('');
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('accepte la réponse plate de GET /api/user', async () => {
    vi.mocked(services.fetchCurrentUser).mockResolvedValue(user);
    const store = useUser();

    await store.fetchUser();

    expect(store.currentUser).toEqual(user);
  });

  it('accepte la réponse plate et l\u2019enveloppe { user } sur la mise à jour', async () => {
    const store = useUser();
    store.currentUser = { ...user, name: 'Avant' };
    vi.mocked(services.updateCurrentUser).mockResolvedValue(user as never);

    await store.updateUser(user);
    expect(store.currentUser).toEqual(user);

    vi.mocked(services.updateCurrentUser).mockResolvedValue({ user: { ...user, name: 'Après' } } as never);
    await store.updateUser(user);
    expect(store.currentUser?.name).toBe('Après');
  });

  it('ne met pas à jour le profil sans utilisateur connecté', async () => {
    const store = useUser();

    await store.updateUser(user);

    expect(services.updateCurrentUser).not.toHaveBeenCalled();
  });

  it('ne crée un compte que si personne n\u2019est connecté', async () => {
    const store = useUser();
    vi.mocked(services.createUser).mockResolvedValue({ user } as never);

    await store.createUser({ email: user.email, password: user.password });
    expect(services.createUser).toHaveBeenCalledTimes(1);

    store.currentUser = user;
    await store.createUser({ email: user.email, password: user.password });
    expect(services.createUser).toHaveBeenCalledTimes(1);
  });

  it('vide la session et redirige vers /login après suppression du compte', async () => {
    vi.mocked(services.deleteCurrentUser).mockResolvedValue({ message: 'ok' } as never);
    const store = useUser();
    store.currentUser = user;
    store.token = 'jeton-123';
    localStorage.setItem('token', 'jeton-123');

    await store.deleteUser();

    expect(store.currentUser).toBeNull();
    expect(store.token).toBe('');
    expect(localStorage.getItem('token')).toBeNull();
    expect(mocks.push).toHaveBeenCalledWith({ path: '/login' });
  });
});
