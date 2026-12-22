import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeLabelMaps, normalizeCustomLabel, MAX_LABEL_LENGTH } from './customLabelsCore.js';

test('custom labels override only their own number', () => {
  const auto = new Map([
    ['0', { key: 'prologue', ar: 'مقدمة', en: 'Prologue' }],
    ['12', { key: 'partFinale', ar: 'نهاية الجزء', en: 'Part finale' }],
  ]);
  const custom = new Map([['5', { key: 'custom', ar: 'توقف', en: 'Hiatus' }]]);
  const merged = mergeLabelMaps(auto, custom);
  assert.equal(merged.get('0').key, 'prologue');
  assert.equal(merged.get('5').en, 'Hiatus');
  assert.equal(merged.get('12').key, 'partFinale');
});

test('custom label text is single-line and capped', () => {
  assert.equal(normalizeCustomLabel('  Season\n 3   finale  '), 'Season 3 finale');
  assert.equal(normalizeCustomLabel('x'.repeat(MAX_LABEL_LENGTH + 20)).length, MAX_LABEL_LENGTH);
  assert.equal(normalizeCustomLabel('   '), '');
});
