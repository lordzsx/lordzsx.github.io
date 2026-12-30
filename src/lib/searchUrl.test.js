import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverStateFromParams, discoverStateToParams } from './searchUrl.js';
import { EMPTY_FILTER, normalizeFilter } from './filterSpec.js';

test('a Discover link brings back exactly the same filter', () => {
  const filter = normalizeFilter({
    sort: 'rating', types: ['manhwa', 'manga'], status: 'airing', year: '2018', yearTo: '2024',
    minScore: '8', length: 'long', genres: [1, 1001], exclude: [9], hideMine: true,
  });
  const params = discoverStateToParams({ type: 'manga', q: 'solo leveling', filter });
  assert.deepEqual(discoverStateFromParams(`?${params}`), { type: 'manga', q: 'solo leveling', filter });
});

test('the usual order and empty choices stay out of the address bar', () => {
  assert.equal(discoverStateToParams({ filter: { ...EMPTY_FILTER, sort: 'popularity' } }).toString(), '');
  assert.equal(discoverStateToParams({ q: 'naruto', filter: { ...EMPTY_FILTER, sort: 'relevance' } }).toString(), 'q=naruto');
  assert.match(discoverStateToParams({ q: 'naruto', filter: { ...EMPTY_FILTER, sort: 'popularity' } }).toString(), /sort=popularity/);
});

test('older links still work', () => {
  const old = discoverStateFromParams('?type=manga&status=publishing&genreId=62&format=manhwa');
  assert.equal(old.filter.status, 'airing');
  assert.deepEqual(old.filter.genres, [62]);
  assert.deepEqual(old.filter.types, ['manhwa']);
});

test('a section never receives the other one\'s choices', () => {
  const manga = discoverStateFromParams('?type=manga&season=winter&rating=pg13&format=tv,manga');
  assert.equal(manga.filter.season, '');
  assert.equal(manga.filter.rating, '');
  assert.deepEqual(manga.filter.types, ['manga']);
});
