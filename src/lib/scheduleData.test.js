import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBroadcast, ksaTime, airingTimestamp, airingState, durationMinutes } from './scheduleData.js';

const anime = (broadcast = 'Sundays at 23:00 (JST)', duration = '24 min') => ({
  broadcast: { string: broadcast },
  duration,
});

test('parses Jikan broadcast strings', () => {
  assert.deepEqual(parseBroadcast(anime()), { h: 23, m: 0, minutes: 1380 });
  assert.equal(parseBroadcast(anime('Fridays at 01:30 (JST)')).minutes, 90);
  assert.equal(parseBroadcast({}), null);
});

test('converts JST to KSA 12-hour clock', () => {
  assert.equal(ksaTime(anime()), '5:00 م');
  assert.equal(ksaTime(anime(), true), '5:00 PM');
  assert.equal(ksaTime(anime('Sundays at 02:00 (JST)'), true), '8:00 PM');
});

test('handles the KSA previous-day shift for early JST airings', () => {
  const sunday = new Date(2026, 0, 4);
  assert.equal(new Date(airingTimestamp(anime('Sundays at 02:00 (JST)'), sunday)).toISOString(), '2026-01-03T20:00:00.000Z');
});

test('classifies live, upcoming and finished airings', () => {
  const sunday = new Date(2026, 0, 4);
  const start = airingTimestamp(anime(), sunday);
  assert.equal(airingState(anime(), sunday, start - 60_000).kind, 'soon');
  assert.equal(airingState(anime(), sunday, start + 5 * 60_000).kind, 'live');
  assert.equal(airingState(anime(), sunday, start + 25 * 60_000).kind, 'done');
});

test('duration falls back safely', () => {
  assert.equal(durationMinutes(anime('x', '1 hr 20 min')), 80);
  assert.equal(durationMinutes({ duration: '2 hr' }), 120);
  assert.equal(durationMinutes({}), 24);
});
