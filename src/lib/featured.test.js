import test from 'node:test';
import assert from 'node:assert/strict';
import { FEATURED_COUNT, featuredItems, nextAiring } from './featured.js';

test('the shelf keeps the trending order and its real ranks', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ mal_id: i + 1, cover: i !== 1 }));
  const list = featuredItems(items, (it) => it.cover);
  assert.equal(list.length, FEATURED_COUNT);
  assert.deepEqual(list.slice(0, 3).map((it) => it.trendingRank), [1, 3, 4]);
  assert.deepEqual(featuredItems(list, (it) => it.cover).map((it) => it.trendingRank), list.map((it) => it.trendingRank));
});

test('the next episode is counted in the largest useful unit and never in the past', () => {
  const now = 1_800_000_000_000;
  const at = (minutes) => ({ nextAiringEpisode: { episode: 8, airingAt: now / 1000 + minutes * 60 } });
  assert.deepEqual(nextAiring(at(30), now), { episode: 8, unit: 'minutes', n: 30 });
  assert.deepEqual(nextAiring(at(300), now), { episode: 8, unit: 'hours', n: 5 });
  assert.deepEqual(nextAiring(at(4320), now), { episode: 8, unit: 'days', n: 3 });
  assert.equal(nextAiring(at(-5), now), null);
  assert.equal(nextAiring({}, now), null);
});
