import test from 'node:test';
import assert from 'node:assert/strict';
import { isColdStartEntry, startFresh } from './lastRoute.js';

test('only the bare entry point counts as opening the app', () => {
  assert.equal(isColdStartEntry('/', ''), true);
  assert.equal(isColdStartEntry('/index.html', '?utm_source=pwa'), true);
  assert.equal(isColdStartEntry('/discover', ''), false);
  assert.equal(isColdStartEntry('/', '?q=Magic'), false);
  assert.equal(isColdStartEntry('/', '?type=manga&focus=search'), false);
});

test('a fresh start forgets where Home was left and nothing else', () => {
  const store = {
    zord_last_route: '/news',
    'zord_scroll_home:/': '900',
    'zord_scroll_library:/library': '300',
    zord_scroll_positions: JSON.stringify({ '/': 900, '/?v=12': 40, '/library': 300 }),
  };
  const api = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  globalThis.localStorage = new Proxy(store, { get: (o, k) => api[k] || o[k] });
  startFresh();
  delete globalThis.localStorage;
  assert.equal('zord_last_route' in store, false);
  assert.equal('zord_scroll_home:/' in store, false);
  assert.equal(store['zord_scroll_library:/library'], '300');
  assert.deepEqual(JSON.parse(store.zord_scroll_positions), { '/library': 300 });
});
