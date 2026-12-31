import test from 'node:test';
import assert from 'node:assert/strict';
import { countdownParts, dayCountdown, isWaiting, releaseMoment, shortCountdown, workMoment } from './countdown.js';

const now = new Date(2026, 11, 31, 12, 0, 0).getTime();
const soon = { status: 'Not yet aired' };
const inSec = (s) => ({ ...soon, nextAiringEpisode: { episode: 1, airingAt: now / 1000 + s } });

test('only unreleased works count down', () => {
  assert.equal(releaseMoment({ ...inSec(100), status: 'Currently Airing' }, now), null);
  assert.equal(releaseMoment({ aired: { from: '2027-04-09' } }, now), null);
  assert.equal(releaseMoment(null, now), null);
  assert.equal(releaseMoment({ status: 'قريباً', airingStatus: 'NOT_YET_RELEASED', nextEpisodeAt: new Date(now + 5000).toISOString() }, now).at, now + 5000);
});

test('a missing day is never invented', () => {
  assert.equal(releaseMoment({ ...soon, aired: { from: '2027-04-01' } }, now), null);
  assert.equal(releaseMoment({ ...soon, aired: { from: '2027-04-01' }, startDay: null }, now), null);
  assert.equal(releaseMoment({ ...soon, startDate: { year: 2027, month: 4, day: null } }, now), null);
  assert.equal(releaseMoment({ ...soon, aired: { from: '2027-04-01' }, startDay: 1 }, now).exact, false);
  assert.equal(releaseMoment({ ...soon, aired: { from: '2027-04-09T00:00:00+00:00' } }, now).at, new Date(2027, 3, 9).getTime());
});

test('a date that passed stops counting', () => {
  assert.equal(releaseMoment({ ...soon, aired: { from: '2026-12-20' } }, now), null);
  assert.equal(releaseMoment(inSec(-7200), now), null);
  assert.equal(shortCountdown(releaseMoment(inSec(-60), now), 'ar', now), 'بدأ الآن');
});

test('the card text shortens with the distance', () => {
  const short = (s, lang = 'ar') => shortCountdown(releaseMoment(inSec(s), now), lang, now);
  assert.equal(short(45 * 86400 + 3600), 'بعد 45 ي');
  assert.equal(short(3 * 86400 + 5 * 3600), 'بعد 3 ي 5 س');
  assert.equal(short(3 * 86400 + 5 * 3600, 'en'), 'in 3d 5h');
  assert.equal(short(5 * 3600 + 12 * 60 + 33), '05:12:33');
});

test('with only a day known it counts calendar days', () => {
  const day = (d) => releaseMoment({ ...soon, aired: { from: d }, startDay: 1 }, now);
  assert.equal(dayCountdown(day('2026-12-31'), 'ar', now), 'اليوم');
  assert.equal(shortCountdown(day('2027-01-01'), 'ar', now), 'غداً');
  assert.equal(dayCountdown(day('2027-01-09'), 'ar', now), '9 أيام');
});

test('the parts add up', () => {
  assert.deepEqual(countdownParts({ at: now + 90061000 }, now), { done: false, days: 1, hours: 1, minutes: 1, seconds: 1 });
});

test('the newer AniList record decides on a work page', () => {
  const item = { ...soon, aired: { from: '2027-04-09' } };
  assert.equal(workMoment(item, { status: 'RELEASING' }, now), null);
  assert.equal(workMoment(item, null, now).exact, false);
  assert.equal(workMoment(item, { ...inSec(60), status: 'NOT_YET_RELEASED' }, now).exact, true);
});

test('a film stays closed until its day, then opens even if the source is late', () => {
  const on = (day) => ({ status: 'NOT_YET_RELEASED', startDate: { year: 2026, month: 12, day } });
  assert.equal(isWaiting(null, { ...on(31), nextAiringEpisode: { airingAt: now / 1000 + 60 } }, now), true);
  assert.equal(isWaiting(null, on(31), now), false);
  assert.equal(isWaiting(null, on(null), now), true);
  assert.equal(isWaiting({ ...soon, aired: { from: '2027-04-09' } }, null, now), true);
  assert.equal(isWaiting({ ...soon, aired: { from: '2027-04-09' } }, { status: 'FINISHED' }, now), false);
  assert.equal(isWaiting({ status: 'Finished Airing' }, null, now), false);
});
