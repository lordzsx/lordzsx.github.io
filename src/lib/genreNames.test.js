import test from 'node:test';
import assert from 'node:assert/strict';
import { genreNameIn } from './genres.js';

test('a work page names its genres in the reader language', () => {
  assert.equal(genreNameIn('Action', 'ar'), 'أكشن');
  assert.equal(genreNameIn('Slice of Life', 'ar'), 'شريحة من الحياة');
  assert.equal(genreNameIn('أكشن', 'en'), 'Action');
});

test('an unknown genre stays as it came', () => {
  assert.equal(genreNameIn('Something New', 'ar'), 'Something New');
  assert.equal(genreNameIn(null, 'ar'), '');
});
