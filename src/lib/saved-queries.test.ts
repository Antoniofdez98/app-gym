import assert from 'node:assert/strict';
import { test } from 'node:test';

import { QueryClient } from '@tanstack/react-query';

import { forgetQueries, isSaved, restoreQueries, saveQueries } from './saved-queries.ts';

const DAY = 24 * 60 * 60_000;
const user = 'u-ana';
const account = { profiles: [{ id: 'p-ana' }], isPlatformAdmin: false };
const week = [{ id: 'clase-1', class_name: 'Barre', occupied: 3 }];

function memory() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

/** Una app con la cuenta y la pantalla de inicio ya cargadas. */
function loaded() {
  const queryClient = new QueryClient();
  queryClient.setQueryData(['account', user], account);
  queryClient.setQueryData(['sessions', 'g-1', 'week', '2026-12-28'], week);
  queryClient.setQueryData(['sessions', 'g-1', 'mine', '2026-11-29'], []);
  queryClient.setQueryData(['memberships', 'p-ana'], [{ id: 'm-1', plan_name: 'Mensual' }]);
  return queryClient;
}

test('se guarda lo de la pantalla de inicio y nada de otras personas', () => {
  const own = new Set(['p-ana']);
  assert.equal(isSaved(['account', user], own), true);
  assert.equal(isSaved(['gym-logo', 'g-1', '2026-12-01'], own), true);
  assert.equal(isSaved(['announcements', 'g-1', '2026-12-29'], own), true);
  assert.equal(isSaved(['sessions', 'g-1', 'week', '2026-12-28'], own), true);
  assert.equal(isSaved(['sessions', 'g-1', 'mine', '2026-11-29'], own), true);
  assert.equal(isSaved(['memberships', 'p-ana'], own), true);
  // Las tarifas de otro socio, quién va a una clase, las fichas, las fotos y las marcas personales.
  assert.equal(isSaved(['memberships', 'p-luis'], own), false);
  assert.equal(isSaved(['sessions', 'attendees', 'clase-1'], own), false);
  assert.equal(isSaved(['sessions', 'roster', 'clase-1'], own), false);
  assert.equal(isSaved(['sessions', 'g-1', 'one', 'clase-1'], own), false);
  assert.equal(isSaved(['members', 'g-1', 'active', ''], own), false);
  assert.equal(isSaved(['photo', 'f-1'], own), false);
  assert.equal(isSaved(['personal_records', 'p-ana'], own), false);
});

test('lo guardado vuelve al abrir la app, y se vuelve a pedir aunque sea de hace un segundo', () => {
  const store = memory();
  const before = loaded();
  before.setQueryData(['memberships', 'p-luis'], [{ id: 'm-2' }]);
  before.setQueryData(['sessions', 'attendees', 'clase-1'], [{ name: 'Luis' }]);
  assert.equal(saveQueries(before, store, '1.0.0 (abc1234)'), true);
  assert.doesNotMatch([...store.items.values()].join(), /Luis|m-2/);

  const after = new QueryClient();
  restoreQueries(after, store, '1.0.0 (abc1234)', user);
  assert.deepEqual(after.getQueryData(['account', user]), account);
  assert.deepEqual(after.getQueryData(['sessions', 'g-1', 'week', '2026-12-28']), week);
  assert.equal(after.getQueryData(['memberships', 'p-luis']), undefined);
  const query = after.getQueryCache().find({ queryKey: ['sessions', 'g-1', 'week', '2026-12-28'] })!;
  assert.equal(query.state.dataUpdatedAt, before.getQueryState(['sessions', 'g-1', 'week', '2026-12-28'])!.dataUpdatedAt);
  // Recién guardado seguiría valiendo los segundos que vale cualquier dato: quien recarga no vería lo que ha cambiado.
  assert.equal(query.isStaleByTime(60_000), true);
});

test('no vale para otra persona ni para otra versión de la app', () => {
  for (const [build, who] of [['1.0.0 (abc1234)', 'u-luis'], ['1.0.0 (def5678)', user]]) {
    const store = memory();
    saveQueries(loaded(), store, '1.0.0 (abc1234)');
    const after = new QueryClient();
    restoreQueries(after, store, build, who);
    assert.equal(after.getQueryCache().getAll().length, 0);
    assert.equal(store.items.size, 0);
  }
});

test('lo que ya se ha pedido manda sobre lo guardado, y lo de hace más de una semana no vuelve', () => {
  const store = memory();
  saveQueries(loaded(), store, 'v');
  const fresh = new QueryClient();
  fresh.setQueryData(['sessions', 'g-1', 'week', '2026-12-28'], []);
  restoreQueries(fresh, store, 'v', user);
  assert.deepEqual(fresh.getQueryData(['sessions', 'g-1', 'week', '2026-12-28']), []);
  assert.deepEqual(fresh.getQueryData(['account', user]), account);

  const late = new QueryClient();
  restoreQueries(late, store, 'v', user, Date.now() + 8 * DAY);
  assert.equal(late.getQueryCache().getAll().length, 0);
});

test('solo se escribe cuando algo ha cambiado', () => {
  const store = memory();
  const queryClient = loaded();
  const last = new Map<string, unknown>();
  assert.equal(saveQueries(queryClient, store, 'v', last), true);
  assert.equal(saveQueries(queryClient, store, 'v', last), false);
  // Una consulta repetida que trae lo mismo no cuenta.
  queryClient.setQueryData(['sessions', 'g-1', 'week', '2026-12-28'], structuredClone(week));
  assert.equal(saveQueries(queryClient, store, 'v', last), false);
  queryClient.setQueryData(['sessions', 'g-1', 'week', '2026-12-28'], [{ ...week[0], occupied: 4 }]);
  assert.equal(saveQueries(queryClient, store, 'v', last), true);
  assert.match([...store.items.values()].join(), /"occupied":4/);
});

test('sin cuenta no se guarda nada, y al cerrar sesión se borra', () => {
  const store = memory();
  const queryClient = new QueryClient();
  queryClient.setQueryData(['sessions', 'g-1', 'week', '2026-12-28'], week);
  assert.equal(saveQueries(queryClient, store, 'v'), false);
  assert.equal(store.items.size, 0);

  saveQueries(loaded(), store, 'v');
  assert.equal(store.items.size, 1);
  forgetQueries(store);
  assert.equal(store.items.size, 0);
});

test('si lo guardado está roto o no deja escribir, la app sigue', () => {
  const store = memory();
  store.items.set('saved-queries', '{"build":"v","user":');
  const queryClient = new QueryClient();
  restoreQueries(queryClient, store, 'v', user);
  assert.equal(queryClient.getQueryCache().getAll().length, 0);

  const full = { ...memory(), setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.equal(saveQueries(loaded(), full, 'v'), false);
});
