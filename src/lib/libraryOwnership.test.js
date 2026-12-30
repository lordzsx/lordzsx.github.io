import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAllRows } from './pagedRows.js';
import { collapseSameWork, withTwins } from './sameWork.js';
import { believableTotal } from './cardFacts.js';

test('a library past the server limit is read to the end', async () => {
  const all = Array.from({ length: 2349 }, (_, id) => ({ id }));
  let calls = 0;
  const rows = await readAllRows(async (from, to) => { calls += 1; return all.slice(from, to + 1); });
  assert.equal(rows.length, 2349);
  assert.equal(calls, 3);
});

test('a row pushed onto the next page is counted once, and paging always ends', async () => {
  const pages = [[{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 3 }], []];
  assert.deepEqual((await readAllRows(async () => pages.shift(), 2)).map((r) => r.id), [1, 2, 3]);
  assert.equal((await readAllRows(async () => [{ id: 1 }, { id: 2 }], 2)).length, 2);
});

test('the same work saved twice is one card with the real progress', () => {
  const rows = [
    { id: 'new', malId: '49889', status: 'مشاهدة لاحقاً', franchiseId: 'anime:43523', createdAt: '2026-12-23' },
    { id: 'x', malId: '1', status: 'مكتمل' },
    { id: 'old', malId: 49889, status: 'مكتمل', franchiseId: null, createdAt: '2026-12-05' },
    { id: 'n1', malId: '', title: 'a' }, { id: 'n2', malId: '', title: 'b' },
  ];
  const out = collapseSameWork(rows);
  assert.deepEqual(out.map((r) => r.id), ['old', 'x', 'n1', 'n2']);
  assert.equal(out[0].franchiseId, 'anime:43523');
  assert.equal(out[0].status, 'مكتمل');
  assert.deepEqual(withTwins(rows, ['old']).sort(), ['new', 'old']);
  assert.deepEqual(withTwins(rows, ['n1']), ['n1']);
});

test('between two started rows the newer choice wins', () => {
  const out = collapseSameWork([
    { id: 'a', malId: '5', status: 'مكتمل', createdAt: '2026-12-01' },
    { id: 'b', malId: '5', status: 'معلّق', createdAt: '2026-12-02' },
  ]);
  assert.equal(out[0].id, 'b');
});

test('a total smaller than where you are is not shown', () => {
  assert.equal(believableTotal(1177, 603, undefined), null);
  assert.equal(believableTotal(1177, 603, 1200), 1200);
  assert.equal(believableTotal(13.5, 13), 13);
  assert.equal(believableTotal(7, null, 12), 12);
});

test('personal tables are always asked for by owner', () => {
  const source = readFileSync(new URL('../api/base44Client.js', import.meta.url), 'utf8');
  for (const name of ['UserLibrary', 'UserFavorite', 'WatchHistory', 'UserPreferences']) {
    assert.match(source, new RegExp(`PERSONAL = new Set\\([^)]*'${name}'`));
  }
  assert.match(source, /if \(owner\) q = q\.eq\('user_id', owner\)/);
  assert.equal(source.match(/if \(personal\) q = q\.eq\('user_id'/g).length, 2);
});
