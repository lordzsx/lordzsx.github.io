import test from 'node:test';
import assert from 'node:assert/strict';
import { partOrder } from '../../src/lib/partOrder.js';

const titles = (list) => [...list].sort(partOrder).map((p) => p.title);

test('season 1 stays first when only the sequel has a date', () => {
  assert.deepEqual(titles([{ title: 'X Season 2', releaseDate: '2023-01-11' }, { title: 'X' }]), ['X', 'X Season 2']);
});

test('ordinal and final season titles', () => {
  assert.deepEqual(titles([{ title: 'X Final Season' }, { title: 'X 2nd Season' }, { title: 'X' }]), ['X', 'X 2nd Season', 'X Final Season']);
});
