import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HIATUS_AFTER_DAYS,
  latestReleaseTimestamp,
  resolveWorkStatus,
} from './workStatus.js';

const NOW = Date.UTC(2026, 0, 1);
const DAY = 24 * 60 * 60 * 1000;

test('explicit hiatus wins on every source', () => {
  assert.equal(resolveWorkStatus({ type: 'manga', item: { status: 'On Hiatus' } }).code, 'ON_HIATUS');
  assert.equal(resolveWorkStatus({ type: 'anime', bundle: { status: 'HIATUS' } }).code, 'ON_HIATUS');
  assert.equal(resolveWorkStatus({ type: 'manga', mangaDexStatus: 'hiatus' }).code, 'ON_HIATUS');
});

test('a publishing manga with a long release gap becomes ON_HIATUS', () => {
  const status = resolveWorkStatus({
    type: 'manga',
    item: { status: 'Publishing' },
    lastReleaseAt: NOW - (HIATUS_AFTER_DAYS + 1) * DAY,
    now: NOW,
  });
  assert.equal(status.code, 'ON_HIATUS');
  assert.equal(status.inferred, true);
  assert.equal(status.days, HIATUS_AFTER_DAYS + 1);
});

test('a recent release keeps a publishing manga ONGOING', () => {
  const status = resolveWorkStatus({
    type: 'manga',
    item: { status: 'Publishing' },
    lastReleaseAt: NOW - 30 * DAY,
    now: NOW,
  });
  assert.equal(status.code, 'ONGOING');
  assert.equal(status.inferred, false);
});

test('finished works never become hiatus because of an old date', () => {
  const status = resolveWorkStatus({
    type: 'manga',
    item: { status: 'Finished' },
    lastReleaseAt: NOW - 900 * DAY,
    now: NOW,
  });
  assert.equal(status.code, 'FINISHED');
});

test('anime only uses explicit status, never chapter dates', () => {
  const status = resolveWorkStatus({
    type: 'anime',
    item: { status: 'Currently Airing' },
    lastReleaseAt: NOW - 900 * DAY,
    now: NOW,
  });
  assert.equal(status.code, 'ONGOING');
});

test('maps cancelled, upcoming and unknown statuses', () => {
  assert.equal(resolveWorkStatus({ type: 'manga', item: { status: 'Discontinued' } }).code, 'CANCELLED');
  assert.equal(resolveWorkStatus({ type: 'anime', bundle: { status: 'NOT_YET_RELEASED' } }).code, 'UPCOMING');
  assert.equal(resolveWorkStatus({ type: 'anime' }), null);
});

test('latestReleaseTimestamp ignores future and invalid chapter dates', () => {
  const latest = latestReleaseTimestamp([
    { publishAt: '2025-12-01T00:00:00Z' },
    { publishAt: '2027-01-01T00:00:00Z' },
    { publishAt: 'not-a-date' },
    { publishAt: '2025-12-20T00:00:00Z' },
  ], NOW);
  assert.equal(latest, Date.UTC(2025, 11, 20));
});
