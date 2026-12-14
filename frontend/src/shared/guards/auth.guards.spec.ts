import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ user: { isAuthenticated: false as boolean | null } }));

vi.mock('../stores', () => ({ useUser: () => mocks.user }));

import { isAuthenticatedGuard, isNotAuthenticatedGuard } from './auth.guards';

describe('guards', () => {
  beforeEach(() => {
    mocks.user.isAuthenticated = false;
  });

  it('redirige vers /login quand la session est fermée', () => {
    expect(isAuthenticatedGuard()).toBe('/login');
  });

  it('laisse passer une session ouverte', () => {
    mocks.user.isAuthenticated = true;

    expect(isAuthenticatedGuard()).toBeUndefined();
  });

  it('renvoie vers / une session ouverte sur une page publique', () => {
    mocks.user.isAuthenticated = true;

    expect(isNotAuthenticatedGuard()).toBe('/');
  });

  it('laisse passer une session fermée sur une page publique', () => {
    expect(isNotAuthenticatedGuard()).toBeUndefined();
  });
});
