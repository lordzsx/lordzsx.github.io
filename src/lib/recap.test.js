import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRecap, recapMood, recapYear } from './recapCore.js';

const at = (d) => Date.parse(d);
const anime = [
  { malId: '1', title: 'A', status: 'مكتمل', type: 'TV', genre: 'Action, Drama', createdAt: '2026-12-10' },
  { malId: '2', title: 'Film', status: 'مكتمل', type: 'Movie', genre: 'Drama', createdAt: '2026-12-10' },
  { malId: '3', title: 'Later', status: 'مشاهدة لاحقاً', type: 'TV', genre: 'Horror', createdAt: '2026-12-10' },
  { malId: '4', title: 'Old list', status: 'مكتمل', type: 'TV', genre: 'Sports', createdAt: '2026-12-29' },
  { malId: '5', title: 'New list', status: 'مكتمل', type: 'TV', genre: 'Drama', createdAt: '2026-12-29' },
];
const manga = [{ malId: 'al:9', title: 'M', status: 'يقرأ حالياً', type: 'Manhwa', genre: 'Action', createdAt: '2025-01-01' }];
const sizes = { 'anime:1': 12, 'anime:2': 1, 'anime:4': 500, 'anime:5': 24, 'manga:al:9': 30 };
const build = (extra) => buildRecap({
  year: 2026, anime, manga, imported: { 'anime:4': '2019-05-01', 'anime:5': '2026-03-01' },
  sizeOf: (s, id) => sizes[`${s}:${id}`] || 0, changedAt: () => at('2026-12-20'), ...extra,
});

test('plans are not counted, and a list from another year is left out', () => {
  const r = build();
  assert.deepEqual([r.works, r.finished, r.episodes, r.movies, r.chapters, r.added], [4, 3, 36, 1, 30, 3]);
  assert.equal(r.hours, Math.round((36 * 24 + 105 + 30 * 7) / 60));
  assert.deepEqual(r.genres[0], { name: 'Drama', count: 3 });
  assert.equal(r.top[0].title, 'New list');
});

test('an imported work watched here this year counts', () => {
  const r = build({ days: { '2026-12-30': ['a:4:501', 'm:al:9:31'], '2025-12-30': ['a:1:1'] } });
  assert.equal(r.works, 5);
  assert.deepEqual([r.days, r.streak], [1, 1]);
});

test('January looks back, and the mood follows the time spent', () => {
  assert.equal(recapYear(new Date(2027, 0, 5)), 2026);
  assert.equal(recapYear(new Date(2026, 11, 30)), 2026);
  assert.deepEqual([{ works: 0 }, { works: 1, readShare: 90 }, { works: 1, readShare: 5 }, { works: 1, readShare: 50 }].map(recapMood), ['empty', 'reader', 'watcher', 'both']);
});
