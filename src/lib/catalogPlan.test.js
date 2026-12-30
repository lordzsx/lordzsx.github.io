import test from 'node:test';
import assert from 'node:assert/strict';
import { aniListArgs, compareBy, genreLock, jikanPlan, providersFor } from './catalogPlan.js';
import { idsFromAniList, GENRES } from './genres.js';
import { activeCount, normalizeFilter } from './filterSpec.js';

const now = new Date(2026, 11, 30);
const one = (type, filter, opts = {}) => {
  const lists = aniListArgs(type, filter, { now, ...opts });
  assert.equal(lists.length, 1, lists.join('\n'));
  return lists[0];
};
const query = (path) => new URLSearchParams(path.split('?')[1]);

test('the filter picks the catalogue that knows the answer', () => {
  assert.deepEqual(providersFor('anime', {}), { anilist: true, jikan: true, conflict: false });
  assert.deepEqual(providersFor('anime', { rating: 'pg13' }), { anilist: false, jikan: true, conflict: false });
  assert.deepEqual(providersFor('anime', { genres: [1001] }), { anilist: true, jikan: false, conflict: false });
  assert.equal(providersFor('anime', { rating: 'g', genres: [1001] }).conflict, true);
  assert.equal(genreLock({ rating: 'g' }).extra, true);
  assert.equal(genreLock({ genres: [1001] }).mal, true);
});

test('AniList receives every facet', () => {
  const args = one('anime', {
    sort: 'rating', types: ['tv', 'special'], status: 'complete', year: '2010', yearTo: '2019', minScore: '8',
    length: 'medium', genres: [1, 62], exclude: [9, 58],
  });
  for (const part of ['type: ANIME', 'isAdult: false', 'genre_in: ["Action"]', 'tag_in: ["Isekai"]', 'genre_not_in: ["Ecchi"]',
    'tag_not_in: ["Gore"]', 'minimumTagRank: 40', 'status: FINISHED', 'averageScore_greater: 79', 'episodes_greater: 13', 'episodes_lesser: 27',
    'startDate_greater: 20099999', 'startDate_lesser: 20199999', 'format_in: [TV, TV_SHORT, SPECIAL]', 'sort: [SCORE_DESC, POPULARITY_DESC]']) {
    assert.ok(args.includes(part), `${part} missing from ${args}`);
  }
  assert.ok(!/null|undefined|NaN/.test(args));
});

test('a season with a year uses the season year', () => {
  const args = one('anime', { season: 'winter', year: '2024' });
  assert.ok(args.includes('season: WINTER') && args.includes('seasonYear: 2024') && !args.includes('startDate'));
});

test('newest never starts from works that are not out', () => {
  assert.ok(one('anime', { sort: 'added_desc' }).includes('startDate_lesser: 20261231'));
  assert.ok(!one('anime', { sort: 'added_desc', status: 'upcoming' }).includes('startDate_lesser'));
});

test('kinds of manga become one list per country, "any of" one per tag', () => {
  assert.equal(aniListArgs('manga', { types: ['manhua'] }, { now }).length, 2);
  assert.ok(one('manga', {}).includes('format_not: NOVEL'));
  const sports = aniListArgs('anime', { genres: [77, 23] }, { now });
  assert.ok(sports.length > 1 && sports.every((args) => /tag_in: \["School","\w+"\]/.test(args)));
});

test('Harem and Reverse Harem are not swapped', () => {
  assert.ok(one('anime', { genres: [35] }).includes('Female Harem'));
  assert.ok(one('anime', { genres: [73] }).includes('"Male Harem"'));
});

test('a search term cannot break the query', () => {
  assert.ok(one('anime', {}, { q: 'a"b\\c' }).includes('search: "a b c"'));
});

test('Jikan starts from the most popular and can express the rating', () => {
  const p = query(jikanPlan('anime', { rating: 'pg13', genres: [1], minScore: '7' }, { blocked: [12] }).paths[0]);
  assert.equal(p.get('order_by'), 'members');
  assert.equal(p.get('sort'), 'desc');
  assert.equal(p.get('rating'), 'pg13');
  assert.equal(p.get('genres'), '1');
  assert.equal(p.get('genres_exclude'), '12');
  assert.equal(p.get('min_score'), '7');
});

test('Jikan reads a year forward from its first day', () => {
  const plan = jikanPlan('anime', { rating: 'g', year: '1999' });
  assert.equal(query(plan.paths[0]).get('start_date'), '1999-01-01');
  assert.equal(query(plan.paths[0]).get('order_by'), 'start_date');
  assert.equal(plan.chronological, true);
  assert.equal(jikanPlan('anime', { rating: 'g', year: '2020', season: 'fall' }).paths[0].startsWith('/seasons/2020/fall?'), true);
  assert.equal(jikanPlan('manga', { status: 'airing' }).paths[0].includes('status=publishing'), true);
  assert.equal(jikanPlan('anime', { types: ['special'] }).paths.length, 2);
});

test('AniList names map onto our ids, weak tags do not', () => {
  const ids = idsFromAniList(['Action', 'Sci-Fi'], [{ name: 'Isekai', rank: 90 }, { name: 'Gore', rank: 20 }, { name: 'Football', rank: 80 }]);
  assert.deepEqual(ids.sort((a, b) => a - b), [1, 24, 62, 77, 1056]);
  assert.equal(new Set(GENRES.map((g) => g.id)).size, GENRES.length);
});

test('merged lists compare by the chosen order', () => {
  assert.ok(compareBy('rating')({ score: 9 }, { score: 8 }) < 0);
  assert.ok(compareBy('added_asc')({ aired: { from: '2001-01-01' } }, { aired: { from: '2002-01-01' } }) < 0);
});

test('damaged or old saved filters become a valid one', () => {
  const v = normalizeFilter({ status: 'publishing', types: 'x', genres: ['1', 12, 999999], exclude: [1, 4], year: '2020', yearTo: '2010', rating: 'zz', sort: null });
  assert.equal(v.status, 'airing');
  assert.deepEqual(v.types, []);
  assert.deepEqual(v.genres, [1]);
  assert.deepEqual(v.exclude, [4]);
  assert.deepEqual([v.year, v.yearTo], ['2010', '2020']);
  assert.equal(v.rating, '');
  assert.equal(activeCount(v), 4);
  assert.equal(activeCount(null), 0);
});
