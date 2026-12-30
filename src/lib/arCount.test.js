import test from 'node:test';
import assert from 'node:assert/strict';
import { countOf } from './arCount.js';

test('Arabic counts agree with their number', () => {
  assert.deepEqual([1, 2, 3, 11, 100, 102, 103, 1200].map((n) => countOf(n, 'work')), ['عمل واحد', 'عملان', '3 أعمال', '11 عملاً', '100 عمل', '102 عمل', '103 أعمال', '1,200 عمل']);
  assert.equal(countOf(2, 'hour', 'ar', true), 'ساعتين');
  assert.deepEqual([countOf(1, 'day', 'en'), countOf(0, 'day', 'en')], ['1 day', '0 days']);
});
