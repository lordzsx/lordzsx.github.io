import test from 'node:test';
import assert from 'node:assert/strict';

function store() {
  const m = new Map();
  return {
    get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k),
  };
}
globalThis.localStorage = store();
globalThis.sessionStorage = store();
const { readBootUser, saveBootUser } = await import('./bootUser.js');
const session = (id) => JSON.stringify({ refresh_token: 'r', user: { id } });

test('a saved profile opens the app only with a session for the same account', () => {
  saveBootUser({ id: 'a', email: 'a@x', role: 'admin' });
  assert.equal(readBootUser(), null);
  localStorage.setItem('sb-ref-auth-token', session('b'));
  assert.equal(readBootUser(), null);
  localStorage.setItem('sb-ref-auth-token', session('a'));
  assert.equal(readBootUser().email, 'a@x');
  assert.equal(readBootUser().role, 'user');
});

test('signing out forgets the profile', () => {
  saveBootUser(null);
  assert.equal(readBootUser(), null);
});
