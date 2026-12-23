import test from 'node:test';
import assert from 'node:assert/strict';
import { isMovieItem, movieRuntime, movieStatusKey } from './movieMeta.js';

test('movies are recognised from any provider shape', () => {
  assert.equal(isMovieItem({ type: 'Movie' }), true);
  assert.equal(isMovieItem({ format: 'MOVIE' }), true);
  assert.equal(isMovieItem({ mediaType: 'movies' }), true);
  assert.equal(isMovieItem({ type: 'TV' }), false);
  assert.equal(isMovieItem(null), false);
});

test('runtime is compact in both languages and never loses an unknown value', () => {
  assert.equal(movieRuntime(130, 'ar'), '2 س 10 د');
  assert.equal(movieRuntime(130, 'en'), '2h 10m');
  assert.equal(movieRuntime('1 hr 30 min', 'en'), '1h 30m');
  assert.equal(movieRuntime('90 min', 'ar'), '1 س 30 د');
  assert.equal(movieRuntime('Unknown', 'en'), 'Unknown');
  assert.equal(movieRuntime('', 'en'), '');
});

test('movie statuses map to the shared reading vocabulary', () => {
  assert.equal(movieStatusKey('Finished Airing'), 'animeDetail.status.finished');
  assert.equal(movieStatusKey('Currently Airing'), 'animeDetail.status.ongoing');
  assert.equal(movieStatusKey('Not yet aired'), 'animeDetail.status.upcoming');
  assert.equal(movieStatusKey('On Hiatus'), 'animeDetail.status.hiatus');
  assert.equal(movieStatusKey('Something new'), null);
});
