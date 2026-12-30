import test from 'node:test';
import assert from 'node:assert/strict';
import { freshOnly, dayLabel } from './newsDays.js';

const now = new Date('2026-12-30T12:00:00Z').getTime();

test('drops old stories only beyond the minimum', () => {
  const list = [{ published_at: '2026-12-29' }, { published_at: '2026-01-01' }];
  assert.equal(freshOnly(list, now, 30, 1).length, 1);
  assert.equal(freshOnly(list, now, 30, 5).length, 2);
});

test('labels days', () => {
  assert.equal(dayLabel('2026-12-30T10:00:00Z', 'en', now), 'Today');
  assert.equal(dayLabel('2026-10-01T10:00:00Z', 'en', now), 'Earlier');
});
