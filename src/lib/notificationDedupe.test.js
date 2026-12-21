import test from 'node:test';
import assert from 'node:assert/strict';
import { dedupeNotifications } from './notificationDedupe.js';

const n = (id, type, malId, number, createdAt = '2026-01-01T00:00:00.000Z') => ({
  id, type, malId, number, createdAt,
});

test('keeps only the newest chapter/episode alert for each work', () => {
  const out = dedupeNotifications([
    n('old', 'anime', '1', 1, '2026-01-01T00:00:00.000Z'),
    n('new', 'anime', '1', 3, '2026-01-03T00:00:00.000Z'),
    n('mid', 'anime', '1', 2, '2026-01-02T00:00:00.000Z'),
  ]);
  assert.deepEqual(out.map((x) => x.id), ['new']);
});

test('keeps anime and manga alerts for the same mal id separate', () => {
  const out = dedupeNotifications([
    n('a', 'anime', '7', 5),
    n('m', 'manga', '7', 5),
  ]);
  assert.equal(out.length, 2);
});

test('keeps non-release notifications and ignores late older alerts', () => {
  const out = dedupeNotifications([
    n('latest', 'anime', '2', 10, '2026-01-10T00:00:00.000Z'),
    n('late', 'anime', '2', 9, '2026-01-11T00:00:00.000Z'),
    { id: 'news', type: 'news', message: 'hello', createdAt: '2026-01-09T00:00:00.000Z' },
  ]);
  assert.deepEqual(out.map((x) => x.id), ['latest', 'news']);
});
