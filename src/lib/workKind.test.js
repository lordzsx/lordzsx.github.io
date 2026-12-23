import test from 'node:test';
import assert from 'node:assert/strict';

const { normalizeWorkType, typeLabelAr } = await import('./workKind.js');

test('a TV signal always wins over a stale ONA type', () => {
  assert.equal(normalizeWorkType({ type: 'ONA', format: 'TV' }), 'TV');
  assert.equal(normalizeWorkType({ type: 'TV', format: 'ONA' }), 'TV');
});

test('genuine ONA and TV Short formats stay distinct', () => {
  assert.equal(normalizeWorkType({ type: 'ONA' }), 'ONA');
  assert.equal(normalizeWorkType({ type: 'TV', format: 'TV_SHORT' }), 'TV Short');
});

test('legacy Arabic types are normalized to English labels', () => {
  assert.equal(typeLabelAr({ type: 'مسلسل' }), 'TV');
  assert.equal(typeLabelAr({ type: 'أونا' }), 'ONA');
  assert.equal(typeLabelAr({ type: 'فلم' }), 'Movie');
});

test('manga kinds remain English and distinct', () => {
  assert.equal(normalizeWorkType({ type: 'مانهوا' }, 'manga'), 'Manhwa');
  assert.equal(normalizeWorkType({ type: 'مانها' }, 'manga'), 'Manhua');
  assert.equal(normalizeWorkType({ type: 'manga' }, 'manga'), 'Manga');
});

test('Arabic types saved by older versions keep an English label', () => {
  assert.equal(normalizeWorkType({ type: 'خاص' }), 'Special');
  assert.equal(normalizeWorkType({ type: 'مسلسل قصير' }), 'TV Short');
  assert.equal(normalizeWorkType({ type: 'فيلم' }), 'Movie');
});
