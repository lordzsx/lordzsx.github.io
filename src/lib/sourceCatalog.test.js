import test from 'node:test';
import assert from 'node:assert/strict';
import { SOURCE_CATALOG, SOURCE_CATALOG_STATS, catalogFor } from './sourceCatalog.js';

test('the aggregator catalogue keeps the long tail without enabling it', () => {
  assert.ok(SOURCE_CATALOG.length >= 65);
  assert.ok(catalogFor('anime').length >= 60);
  assert.equal(SOURCE_CATALOG_STATS.activeAdapters, 1);
  const anime4up = SOURCE_CATALOG.find((source) => source.id === 'anime4up');
  assert.equal(anime4up.active, true);
  assert.equal(anime4up.adapter, 'anime4up');
});

test('reference entries never claim to be playable adapters', () => {
  const reference = SOURCE_CATALOG.filter((source) => !source.active);
  assert.ok(reference.length > 0);
  assert.equal(reference.every((source) => source.adapter === null), true);
});
