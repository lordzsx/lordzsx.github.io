import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesFilter } from './filterMatch.js';

test('manga type filters match separator variants', () => {
  assert.equal(matchesFilter({ type: 'Manga' }, { types: ['manga'] }), true);
  assert.equal(matchesFilter({ type: 'Manhwa' }, { types: ['manhwa'] }), true);
  assert.equal(matchesFilter({ type: 'One-shot' }, { types: ['oneshot'] }), true);
  assert.equal(matchesFilter({ type: 'one_shot' }, { types: ['one-shot'] }), true);
  assert.equal(matchesFilter({ type: 'Light Novel' }, { types: ['lightnovel'] }), true);
  assert.equal(matchesFilter({ type: 'Manhua' }, { types: ['manga'] }), false);
});

test('season filters are case-insensitive', () => {
  assert.equal(matchesFilter({ season: 'WINTER', year: 2024 }, { season: 'winter' }), true);
  assert.equal(matchesFilter({ aired: { from: '2024-07-01T00:00:00Z' } }, { season: 'summer' }), true);
  assert.equal(matchesFilter({ season: 'FALL' }, { season: 'winter' }), false);
});

test('rating chips map MangaDex and AniList ratings', () => {
  assert.equal(matchesFilter({ contentRating: 'safe' }, { rating: 'g' }), true);
  assert.equal(matchesFilter({ contentRating: 'suggestive' }, { rating: 'pg13' }), true);
  assert.equal(matchesFilter({ rating: 'R' }, { rating: 'r17' }), true);
  assert.equal(matchesFilter({ rating: 'R' }, { rating: 'g' }), false);
});
