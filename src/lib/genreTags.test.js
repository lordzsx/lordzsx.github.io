import test from 'node:test';
import assert from 'node:assert/strict';
import { GENRES, genreById, genreFits, itemGenreIds, presentGenreIds } from './genres.js';
import { TAG_SECTIONS } from './genreTags.js';
import { nearSeasons, seasonAt } from './filterOptions.js';
import { forSection } from './searchUrl.js';
import { normalizeFilter } from './filterSpec.js';

test('every entry has one id and one name in each language', () => {
  for (const field of ['id', 'en', 'ar']) {
    const seen = GENRES.map((g) => g[field]);
    assert.deepEqual(seen.filter((x, i) => !x || seen.indexOf(x) !== i), [], field);
  }
  assert.ok(Object.values(TAG_SECTIONS).flat().every(([id, , , only]) => id > 1000 && [undefined, 'anime', 'manga'].includes(only)));
});

test('ids already saved in links keep their meaning', () => {
  for (const [id, en] of [[1001, 'Magic'], [1012, 'Time Loop'], [1056, 'Football'], [1065, 'Full Color'], [1068, 'Yandere']]) assert.equal(genreById(id).en, en);
});

test('hidden content is never offered as a tag', () => {
  assert.ok(!GENRES.some((g) => /hentai|erotic|boys' love|girls love|yuri|yaoi|teens' love|incest|nudity/i.test(g.en)));
});

test('a manga-only tag is dropped when the address asks for anime', () => {
  const only = GENRES.find((g) => g.only === 'manga');
  assert.equal(genreFits(only, 'anime'), false);
  const f = normalizeFilter({ genres: [1, only.id] });
  assert.deepEqual(forSection(f, 'anime').genres, [1]);
  assert.deepEqual(forSection(f, 'manga').genres, [1, only.id]);
});

test('a detailed tag also answers for the broader entry', () => {
  const ids = itemGenreIds({ genre: 'Mafia' });
  assert.ok(ids.has(68) && ids.has(GENRES.find((g) => g.en === 'Mafia').id));
  assert.ok(presentGenreIds([{ genre: 'Football' }]).has(77));
});

test('nearby seasons cross the year', () => {
  assert.deepEqual(nearSeasons(new Date(2026, 11, 30)).map((s) => `${s.key} ${s.season} ${s.year}`), ['previous summer 2026', 'current fall 2026', 'next winter 2027']);
  assert.deepEqual(seasonAt(-1, new Date(2026, 0, 1)), { year: '2025', season: 'fall' });
});

test('the manga shortcuts on Discover point at the tags they name', () => {
  assert.equal(genreById(1272).en, 'Long Strip');
  assert.equal(genreById(1273).en, '4-koma');
});
