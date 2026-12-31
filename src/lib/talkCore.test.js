import test from 'node:test';
import assert from 'node:assert/strict';
import { furthest, threadsOf, keepOrder, numberStrip, laterNumber, hideWords } from './talkCore.js';

test('the furthest mark opens everything before it', () => {
  assert.equal(furthest(new Set(['1', '12.5', '3'])), 12.5);
  assert.equal(furthest(new Set(['خاص'])), 0);
  assert.equal(furthest(null), 0);
});

test('replies sit under their comment, and leave with it', () => {
  const out = threadsOf([{ id: 'a' }, { id: 'b', parent_id: 'a' }, { id: 'c', parent_id: 'gone' }]);
  assert.deepEqual(out.map((t) => [t.id, t.replies.map((r) => r.id)]), [['a', ['b']]]);
});

test('first the most liked, then new threads on top without moving the rest', () => {
  const at = (id, likes, minute) => ({ id, likes, created_at: new Date(minute * 60000).toISOString() });
  const first = keepOrder([], [at('a', 0, 1), at('b', 5, 2), at('c', 0, 3)]);
  assert.deepEqual(first, ['b', 'c', 'a']);
  assert.deepEqual(keepOrder(first, [at('a', 9, 1), at('c', 0, 3), at('d', 0, 4)]), ['d', 'c', 'a']);
});

test('the strip never offers an episode that does not exist', () => {
  assert.deepEqual(numberStrip([{ n: 2, count: 3 }], 12, 12, 12), [
    { n: 2, count: 3, locked: false }, { n: 11, count: 0, locked: false }, { n: 12, count: 0, locked: false }]);
  assert.deepEqual(numberStrip([], 1, 0, 0).map((x) => [x.n, x.locked]), [[1, true], [2, true]]);
  assert.deepEqual(numberStrip([], 12.5, 12.5).map((x) => x.n), [12, 12.5, 13]);
});

test('a later episode is noticed, unless it is hidden', () => {
  assert.equal(laterNumber('انتظروا الحلقة ١٥ فيها مفاجأة', 12, 'anime'), 15);
  assert.equal(laterNumber('مثل الحلقة 3', 12, 'anime'), null);
  assert.equal(laterNumber('||الحلقة 15 مفاجأة||', 12, 'anime'), null);
  assert.equal(laterNumber('في الفصل 200', 12, 'manga'), 200);
  assert.equal(laterNumber('عمره 200 سنة', 12, 'manga'), null);
});

test('hiding words keeps the spaces outside and never doubles the marks', () => {
  assert.equal(hideWords('مات البطل هنا', 4, 10), 'مات ||البطل|| هنا');
  assert.equal(hideWords(' كله '), ' ||كله|| ');
  assert.equal(hideWords('أ ||ب|| ج'), '||أ ب ج||');
  assert.equal(hideWords('   '), '   ');
});
