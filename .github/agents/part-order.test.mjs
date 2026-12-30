import test from 'node:test';
import assert from 'node:assert/strict';
import { partOrder } from '../../src/lib/partOrder.js';

const titles = (list) => [...list].sort(partOrder).map((p) => p.title);

test('season 1 stays first when only the sequel has a date', () => {
  assert.deepEqual(titles([{ title: 'X Season 2', releaseDate: '2023-01-11' }, { title: 'X' }]), ['X', 'X Season 2']);
});

test('ordinal and final season titles', () => {
  assert.deepEqual(titles([{ title: 'X Final Season' }, { title: 'X 2nd Season' }, { title: 'X' }]), ['X', 'X 2nd Season', 'X Final Season']);
});

test('a season without a franchise id joins its series', async () => {
  const { mergeSeasonGroups } = await import('../../src/lib/partOrder.js');
  const out = mergeSeasonGroups([[{ title: 'Black Clover Final Season' }], [{ title: 'Black Clover 2nd Season' }], [{ title: 'Black Summoner' }]]);
  assert.deepEqual(out.map((g) => g.length), [2, 1]);
});

test('Kaguya-sama never shares a series card with Oshi no Ko', async () => {
  const { seriesFamily } = await import('../../src/lib/partOrder.js');
  assert.notEqual(seriesFamily('Kaguya-sama: Love is War'), seriesFamily('[Oshi no Ko]'));
});

test('copies collapse to one and any stored name is searchable', async () => {
  const { uniqueParts, matchesAnyName } = await import('../../src/lib/partOrder.js');
  assert.equal(uniqueParts([{ section: 'manga', title: 'A B', type: 'Manga' }, { section: 'manga', title: 'a-b', type: 'Manhwa' }]).length, 1);
  assert.equal(matchesAnyName({ title: 'Kimetsu no Yaiba', title_english: 'Demon Slayer' }, 'demon'), true);
});
