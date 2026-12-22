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


test('a Latin transliteration is preferred over a native title when no English name exists', () => {
  const info = getTitleInfo({ type: 'Manhwa', title: '나 혼자만 레벨업', title_romaji: 'Na Honjaman Level Up' });
  assert.equal(info.primary, 'Na Honjaman Level Up');
});


test('an English alternate name beats a native primary title', () => {
  const info = getTitleInfo({ type: 'Manhua', title: '魔皇大管家', title_synonyms: ['Magic Emperor', 'The Devil Butler'] });
  assert.equal(info.primary, 'Magic Emperor');
});
