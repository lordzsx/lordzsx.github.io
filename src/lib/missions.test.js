import test from 'node:test';
import assert from 'node:assert/strict';

import {
  addMission,
  createMission,
  daysNeeded,
  finishDate,
  formatDuration,
  loadMissions,
  minutesLeft,
  missionSpan,
  nextEpisode,
  progressPercent,
  remainingEpisodes,
  removeMission,
  summary,
  toggleEpisode,
  updateMission,
  watchNext,
  watchedIn,
} from './missions.js';

const memoryStorage = () => {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
};

const base = { title: 'ون بيس', from: 5, to: 12 };

test('missionSpan counts both ends', () => {
  assert.equal(missionSpan(base), 8);
  assert.equal(missionSpan({ from: 3, to: 3 }), 1);
});

test('a backwards range collapses to one episode instead of going negative', () => {
  assert.deepEqual([missionSpan({ from: 9, to: 4 }), missionSpan({ from: 0, to: 0 })], [1, 1]);
});

test('watched marks outside the range are ignored', () => {
  const mission = { ...base, watched: [1, 4, 5, 7, 12, 30] };
  assert.equal(watchedIn(mission), 3);
  assert.equal(remainingEpisodes(mission), 5);
  assert.equal(progressPercent(mission), 38);
});

test('a finished mission has nothing left and reads 100%', () => {
  const mission = { ...base, watched: [5, 6, 7, 8, 9, 10, 11, 12] };
  assert.equal(remainingEpisodes(mission), 0);
  assert.equal(progressPercent(mission), 100);
  assert.equal(nextEpisode(mission), null);
  assert.equal(minutesLeft(mission, 24), 0);
});

test('nextEpisode is the first hole in the range', () => {
  assert.equal(nextEpisode({ ...base, watched: [5, 6, 8] }), 7);
  assert.equal(nextEpisode(base), 5);
});

test('minutes and days follow the per-episode length and the daily pace', () => {
  const mission = { ...base, watched: [5, 6] };
  assert.equal(minutesLeft(mission, 24), 144);
  assert.equal(daysNeeded(144, 60), 3);
  assert.equal(daysNeeded(0, 60), 0);
  assert.equal(daysNeeded(61, 60), 2);
  assert.equal(daysNeeded(120, 0), 2);
});

test('finishDate walks forward from today at the given pace', () => {
  const now = new Date('2026-03-10T18:30:00Z');
  const threeDays = finishDate(now, 144, 60);
  assert.equal(threeDays.getTime(), new Date('2026-03-13T00:00:00Z').getTime());
  assert.equal(finishDate(now, 0, 60).getDate(), 10);
});

test('formatDuration speaks both languages', () => {
  assert.equal(formatDuration(195, 'ar'), '3 ساعة و15 دقيقة');
  assert.equal(formatDuration(120, 'ar'), '2 ساعة');
  assert.equal(formatDuration(20, 'ar'), '20 دقيقة');
  assert.equal(formatDuration(195, 'en'), '3h 15m');
  assert.equal(formatDuration(-5, 'en'), '0m');
});

test('createMission validates the title and normalises numbers', () => {
  const mission = createMission({ ...base, minutesPerEpisode: '30', minutesPerDay: '90' });
  assert.equal(mission.from, 5);
  assert.equal(mission.to, 12);
  assert.equal(mission.minutesPerEpisode, 30);
  assert.equal(mission.minutesPerDay, 90);
  assert.ok(mission.id);
  assert.throws(() => createMission({ title: '   ' }), /missing title/);
});

test('toggleEpisode marks, unmarks and ignores out-of-range numbers', () => {
  const once = toggleEpisode(createMission(base), 7);
  assert.deepEqual(once.watched, [7]);
  const twice = toggleEpisode(once, 7);
  assert.deepEqual(twice.watched, []);
  const ignored = toggleEpisode(once, 99);
  assert.deepEqual(ignored.watched, [7]);
});

test('watchNext advances one episode at a time until the end', () => {
  let mission = createMission({ title: 'عمل', from: 1, to: 3 });
  mission = watchNext(mission);
  mission = watchNext(mission);
  assert.equal(nextEpisode(mission), 3);
  mission = watchNext(mission);
  assert.equal(remainingEpisodes(mission), 0);
  assert.equal(watchNext(mission), mission, 'a finished mission stays finished');
});

test('summary adds every mission together', () => {
  const a = createMission({ title: 'أ', from: 1, to: 4, watched: [1, 2] });
  const b = createMission({ title: 'ب', from: 1, to: 2, watched: [1] });
  const totals = summary([a, b], new Date('2026-03-10T00:00:00Z'));
  assert.equal(totals.missions, 2);
  assert.equal(totals.episodes, 6);
  assert.equal(totals.watched, 3);
  assert.equal(totals.percent, 50);
  assert.equal(totals.minutes, 3 * 24);
  assert.equal(totals.days, 2);
});

test('storage round-trips, updates and deletes', () => {
  const storage = memoryStorage();
  const mission = createMission(base);
  addMission(mission, storage);
  assert.equal(loadMissions(storage).length, 1);
  updateMission(mission.id, { watched: [5, 6] }, storage);
  assert.equal(watchedIn(loadMissions(storage)[0]), 2);
  removeMission(mission.id, storage);
  assert.deepEqual(loadMissions(storage), []);
});

test('a corrupted store is treated as empty', () => {
  const storage = memoryStorage();
  storage.setItem('zord_missions_v1', '{not json');
  assert.deepEqual(loadMissions(storage), []);
  storage.setItem('zord_missions_v1', '{"a":1}');
  assert.deepEqual(loadMissions(storage), []);
});

test('the total date follows each mission own pace', () => {
  const fast = createMission({ title: 'سريع', from: 1, to: 10, minutesPerEpisode: 24, minutesPerDay: 120 });
  const slow = createMission({ title: 'بطيء', from: 1, to: 10, minutesPerEpisode: 24, minutesPerDay: 30 });
  const totals = summary([fast, slow], new Date('2026-12-26T12:00:00Z'));
  // 240/120 = 2 days, 240/30 = 8 days, so ten days in all
  assert.equal(totals.days, 10);
  assert.equal(totals.minutes, 480);
  assert.equal(totals.episodes, 20);
});
