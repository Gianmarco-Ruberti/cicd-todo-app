import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

vi.mock('../services', () => ({
  createTodo: vi.fn(),
  updateTodo: vi.fn(),
  deleteTodo: vi.fn(),
  fetchAllTodo: vi.fn(),
  fetchSearchTodo: vi.fn(),
}));

import { useTodo } from './todo.store';
import * as services from '../services';
import type { Todo } from '../interfaces';

const tache = (id: number, date: string, text = `tâche ${id}`): Todo => ({
  id,
  date: new Date(date),
  text,
  completed: false,
});

describe('useTodo', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('ajoute une tâche et trie la liste par date', async () => {
    vi.mocked(services.createTodo).mockResolvedValue({
      id: 2,
      date: '2026-01-05T10:00:00.000Z',
      text: 'récente',
      completed: false,
    } as never);
    const store = useTodo();
    store.allTodo = [tache(1, '2026-01-01T10:00:00.000Z')];

    await store.createTodo({ text: 'récente' });

    expect(store.allTodo?.map((todo) => todo.id)).toEqual([1, 2]);
    expect(store.allTodo?.[1].date).toBeInstanceOf(Date);
    expect(store.loading).toBe(false);
  });

  it('remplace la tâche modifiée et garde les autres', async () => {
    vi.mocked(services.updateTodo).mockResolvedValue({
      id: 1,
      date: '2026-01-01T10:00:00.000Z',
      text: 'modifiée',
      completed: true,
    } as never);
    const store = useTodo();
    store.allTodo = [tache(1, '2026-01-01T10:00:00.000Z'), tache(2, '2026-01-02T10:00:00.000Z')];

    await store.updateTodo('1', { completed: true });

    expect(store.allTodo?.[0].text).toBe('modifiée');
    expect(store.allTodo?.[0].completed).toBe(true);
    expect(store.allTodo?.[1].text).toBe('tâche 2');
  });

  it('supprime la tâche renvoyée par l\u2019API', async () => {
    vi.mocked(services.deleteTodo).mockResolvedValue({
      id: 1,
      date: '2026-01-01T10:00:00.000Z',
      text: 'tâche 1',
      completed: false,
    } as never);
    const store = useTodo();
    store.allTodo = [tache(1, '2026-01-01T10:00:00.000Z'), tache(2, '2026-01-02T10:00:00.000Z')];

    await store.deleteTodo('1');

    expect(store.allTodo?.map((todo) => todo.id)).toEqual([2]);
  });

  it('charge toute la liste et gère loading', async () => {
    vi.mocked(services.fetchAllTodo).mockResolvedValue([tache(1, '2026-01-01T10:00:00.000Z')]);
    const store = useTodo();

    await store.fetchAllTodo();

    expect(store.allTodo).toHaveLength(1);
    expect(store.loading).toBe(false);
  });

  it('remplace une réponse vide de recherche par un tableau vide', async () => {
    vi.mocked(services.fetchSearchTodo).mockResolvedValue(null);
    const store = useTodo();

    await store.fetchSearchTodo('abc');

    expect(store.allTodo).toEqual([]);
    expect(services.fetchSearchTodo).toHaveBeenCalledWith('abc');
    expect(store.loading).toBe(false);
  });

  it('ne touche pas la liste si elle n\u2019est pas chargée', async () => {
    vi.mocked(services.createTodo).mockResolvedValue({
      id: 3,
      date: '2026-01-03T10:00:00.000Z',
      text: 'nouvelle',
      completed: false,
    } as never);
    const store = useTodo();

    await store.createTodo({ text: 'nouvelle' });

    expect(store.allTodo).toBeNull();
  });
});
