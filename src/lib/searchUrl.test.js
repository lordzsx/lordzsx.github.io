import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverStateFromParams, discoverStateToParams } from './searchUrl.js';

test('round-trips shareable Discover filters', () => {
  const params = discoverStateToParams({
    type: 'manga', q: 'solo leveling', sort: 'score', status: 'publishing',
    format: 'manhwa', year: '2024', season: 'winter', rating: 'safe',
    minScore: '8', genres: [1, 2], exclude: [12],
  });
  const state = discoverStateFromParams(`?${params}`);
  assert.equal(state.type, 'manga');
  assert.equal(state.q, 'solo leveling');
  assert.deepEqual(state.genres, [1, 2]);
  assert.deepEqual(state.exclude, [12]);
});

test('defaults are omitted from the address bar', () => {
  assert.equal(discoverStateToParams({ type: 'anime', sort: 'popularity' }).toString(), '');
});
