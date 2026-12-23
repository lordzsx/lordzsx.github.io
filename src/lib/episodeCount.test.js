import test from 'node:test';
import assert from 'node:assert/strict';
import { episodeCountLabel } from './episodeCount.js';

test('airing shows expose released and total together', () => {
  assert.equal(episodeCountLabel(12, 25), '12 / 25');
});

test('finished shows use one number', () => {
  assert.equal(episodeCountLabel(12, 12), '12');
  assert.equal(episodeCountLabel(12, 0), '12');
});

test('missing or invalid counts never render NaN', () => {
  assert.equal(episodeCountLabel(null, undefined), '');
  assert.equal(episodeCountLabel('x', 'y'), '');
});

import { releasedEpisodeCount } from './episodeCount.js';

test('explicit aired counts win', () => {
  assert.equal(releasedEpisodeCount({ episodes: 25, airedEpisodes: 12 }), 12);
});

test('next episode pointer means the previous one aired', () => {
  assert.equal(releasedEpisodeCount({ episodes: 25, nextEpisode: 13 }), 12);
});

test('weekly broadcast start estimates aired episodes', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  assert.equal(releasedEpisodeCount({ episodes: 25, aired: { from: '2026-10-04' }, broadcast: 'Sundays at 00:00 (JST)' }, now), 12);
});

test('never reports more than the announced total', () => {
  assert.equal(releasedEpisodeCount({ episodes: 12, airedEpisodes: 99 }), 12);
});
