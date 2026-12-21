import test from 'node:test';
import assert from 'node:assert/strict';
import { getTitleInfo } from './titleSystem.js';

test('Chinese/Korean works show the English name first', () => {
  const info = getTitleInfo({
    type: 'Manhua',
    title: 'Mo Huang Da Guanjia',
    title_english: 'The Devil Butler',
    title_synonyms: ['Magic Emperor'],
  });
  assert.equal(info.primary, 'Magic Emperor');
  assert.ok(info.all.includes('The Devil Butler'));
});

test('a native Korean title is never the primary name', () => {
  const info = getTitleInfo({ type: 'Manhwa', title: '나 혼자만 레벨업', title_english: 'Solo Leveling' });
  assert.equal(info.primary, 'Solo Leveling');
  assert.equal(info.secondary, '나 혼자만 레벨업');
});
