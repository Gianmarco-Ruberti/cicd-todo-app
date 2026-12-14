import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}));

vi.mock('../helpers', () => ({ fetchWrapper: mocks }));

import { createUser, deleteCurrentUser, fetchCurrentUser, updateCurrentUser } from './user.service';
import { createTodo, deleteTodo, fetchAllTodo, fetchSearchTodo, updateTodo } from './todo.service';
import { login } from './auth.service';

const userForm = { email: 'test@example.com', password: 'secret' };

describe('services', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('appelle les bonnes routes pour l\u2019utilisateur', async () => {
    mocks.post.mockResolvedValue({ id: 1 });
    mocks.get.mockResolvedValue({ id: 1 });
    mocks.patch.mockResolvedValue({ id: 1 });
    mocks.delete.mockResolvedValue({ message: 'ok' });

    await createUser(userForm);
    await fetchCurrentUser();
    await updateCurrentUser({ email: userForm.email } as never);
    await deleteCurrentUser();

    expect(mocks.post).toHaveBeenCalledWith('/api/user', userForm);
    expect(mocks.get).toHaveBeenCalledWith('/api/user');
    expect(mocks.patch).toHaveBeenCalledWith('/api/user', { email: userForm.email });
    expect(mocks.delete).toHaveBeenCalledWith('/api/user');
  });

  it('appelle les bonnes routes pour les tâches', async () => {
    mocks.post.mockResolvedValue({ id: 1 });
    mocks.patch.mockResolvedValue({ id: 1 });
    mocks.delete.mockResolvedValue({ id: 1 });
    mocks.get.mockResolvedValue([]);

    await createTodo({ text: 'courses' });
    await updateTodo('7', { completed: true });
    await deleteTodo('7');
    await fetchAllTodo();
    await fetchSearchTodo('cour');

    expect(mocks.post).toHaveBeenCalledWith('/api/todo', { text: 'courses' });
    expect(mocks.patch).toHaveBeenCalledWith('/api/todo/7', { completed: true });
    expect(mocks.delete).toHaveBeenCalledWith('/api/todo/7');
    expect(mocks.get).toHaveBeenCalledWith('/api/todo');
    expect(mocks.get).toHaveBeenCalledWith('/api/todo/search?q=cour');
  });

  it('appelle la route de connexion', async () => {
    mocks.post.mockResolvedValue({ token: 'jeton' });

    await login(userForm);

    expect(mocks.post).toHaveBeenCalledWith('/api/auth', userForm);
  });

  it('lève une erreur quand la réponse est nulle', async () => {
    mocks.post.mockResolvedValue(null);
    mocks.get.mockResolvedValue(null);
    mocks.patch.mockResolvedValue(null);
    mocks.delete.mockResolvedValue(null);

    await expect(createUser(userForm)).rejects.toThrow('la réponse est nulle');
    await expect(fetchCurrentUser()).rejects.toThrow('la réponse est nulle');
    await expect(updateCurrentUser({ email: userForm.email } as never)).rejects.toThrow(
      'la réponse est nulle'
    );
    await expect(deleteCurrentUser()).rejects.toThrow('la réponse est nulle');
    await expect(createTodo({ text: 'x' })).rejects.toThrow('la réponse est nulle');
    await expect(updateTodo('1', { completed: true })).rejects.toThrow('la réponse est nulle');
    await expect(deleteTodo('1')).rejects.toThrow('la réponse est nulle');
    await expect(fetchAllTodo()).rejects.toThrow('la réponse est nulle');
    await expect(fetchSearchTodo('x')).rejects.toThrow('la réponse est nulle');
    await expect(login(userForm)).rejects.toThrow('Pas de réponse reçue du serveur.');
  });
});
