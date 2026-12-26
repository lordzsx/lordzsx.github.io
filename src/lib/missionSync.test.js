import test from 'node:test';
import assert from 'node:assert/strict';

import { createMission, loadMissions, remainingEpisodes, saveMissions, watchedIn } from './missions.js';
import {
  AUTO_STATUSES,
  dismissAuto,
  episodeTotal,
  loadDismissed,
  missionFromItem,
  planAutoMissions,
  watchedFromHistory,
} from './missionSync.js';

const memoryStorage = () => {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
  };
};

const work = (extra = {}) => ({
  id: 'lib_1',
  malId: '21',
  title: 'ون بيس',
  episodes: 100,
  status: 'يشاهد حالياً',
  ...extra,
});

test('the automatic statuses are the two that mean work ahead', () => {
  assert.deepEqual(AUTO_STATUSES, ['يشاهد حالياً', 'مشاهدة لاحقاً']);
});

test('episodeTotal reads the shapes the library uses and refuses nonsense', () => {
  assert.equal(episodeTotal({ episodes: 24 }), 24);
  assert.equal(episodeTotal({ episodes: '12' }), 12);
  assert.equal(episodeTotal({ totalEpisodes: 8 }), 8);
  assert.equal(episodeTotal({ episodes: 0 }), 0);
  assert.equal(episodeTotal({ episodes: null }), 0);
  assert.equal(episodeTotal({}), 0);
});

test('watchedFromHistory takes the furthest episode for that work, capped at the total', () => {
  const history = [
    { malId: '21', episodeNumber: 5 },
    { malId: 'mal_21', episodeNumber: 9 },
    { malId: '99', episodeNumber: 40 },
  ];
  assert.equal(watchedFromHistory(work(), history), 9);
  assert.equal(watchedFromHistory(work({ episodes: 6 }), history), 6);
  assert.equal(watchedFromHistory(work({ malId: '7' }), history), 0);
});

test('one work becomes one mission covering every episode', () => {
  const mission = missionFromItem(work({ episodes: 12 }), 3);
  assert.equal(mission.from, 1);
  assert.equal(mission.to, 12);
  assert.equal(mission.auto, true);
  assert.equal(mission.sourceKey, '21');
  assert.equal(watchedIn(mission), 3);
  assert.equal(remainingEpisodes(mission), 9);
});

test('a work without a title or an episode count is left out', () => {
  assert.equal(missionFromItem(work({ title: '' }), 0), null);
  assert.equal(missionFromItem(work({ episodes: 0 }), 0), null);
});

test('planning adds watching and planned works only', () => {
  const items = [
    work({ malId: '1', title: 'أ', episodes: 12, status: 'يشاهد حالياً' }),
    work({ malId: '2', title: 'ب', episodes: 24, status: 'مشاهدة لاحقاً' }),
    work({ malId: '3', title: 'ج', episodes: 10, status: 'مكتمل' }),
    work({ malId: '4', title: 'د', episodes: 10, status: 'معلّق' }),
  ];
  const out = planAutoMissions({ items, history: [] });
  assert.equal(out.added, 2);
  assert.deepEqual(out.missions.map((m) => m.title).sort(), ['أ', 'ب']);
});

test('a work with no episode count is skipped and counted', () => {
  const out = planAutoMissions({ items: [work({ episodes: 0 })] });
  assert.equal(out.added, 0);
  assert.equal(out.skipped, 1);
});

test('planning twice changes nothing the second time', () => {
  const items = [work()];
  const history = [{ malId: '21', episodeNumber: 4 }];
  const first = planAutoMissions({ items, history });
  const second = planAutoMissions({
    items,
    history,
    missions: first.missions,
  });
  assert.equal(second.added, 0);
  assert.equal(second.missions.length, 1);
  assert.equal(second.missions[0].id, first.missions[0].id);
});

test('the watch history moves progress forward and keeps hand-made marks', () => {
  const items = [work({ episodes: 20 })];
  const first = planAutoMissions({ items, history: [{ malId: '21', episodeNumber: 2 }] });
  const marked = {
    ...first.missions[0],
    watched: [...first.missions[0].watched, 15],
  };
  const next = planAutoMissions({
    items,
    history: [{ malId: '21', episodeNumber: 6 }],
    missions: [marked],
  });
  const mission = next.missions[0];
  assert.equal(next.updated, 1);
  // 1..6 arrived from the history, and the episode 15 marked by hand is kept.
  assert.equal(watchedIn(mission), 7);
});

test('a mission that was deleted on purpose does not come back', () => {
  const items = [work({ malId: '21' }), work({ malId: '22', title: 'آخر' })];
  const dismissed = ['21'];
  const out = planAutoMissions({ items, dismissed });
  assert.equal(out.added, 1);
  assert.equal(out.missions[0].sourceKey, '22');
});

test('an automatic mission leaves when its work leaves the library, a manual one stays', () => {
  const auto = missionFromItem(work(), 3);
  const manual = createMission({ title: 'مهمة يدوية', from: 1, to: 4 });
  const out = planAutoMissions({
    items: [work({ malId: '77', title: 'عمل آخر' })],
    missions: [auto, manual],
  });
  assert.equal(out.missions.some((m) => m.sourceKey === '21'), false, 'the old work went');
  assert.equal(out.missions.some((m) => m.title === 'مهمة يدوية'), true, 'the manual one stayed');
  assert.equal(out.missions.some((m) => m.sourceKey === '77'), true, 'the new work arrived');
});

test('the pace the person set on an automatic mission is kept', () => {
  const first = planAutoMissions({ items: [work({ episodes: 12 })], history: [] });
  const slower = { ...first.missions[0], minutesPerDay: 30, minutesPerEpisode: 20 };
  const out = planAutoMissions({
    items: [work({ episodes: 12 })],
    history: [],
    missions: [slower],
  });
  assert.equal(out.missions[0].minutesPerDay, 30);
});

test('dismissing remembers the work across visits', () => {
  const storage = memoryStorage();
  assert.deepEqual(dismissAuto('21', storage), ['21']);
  assert.deepEqual(dismissAuto('21', storage), ['21']);
  assert.deepEqual(dismissAuto('22', storage), ['21', '22']);
  assert.deepEqual(loadDismissed(storage), ['21', '22']);
});

test('a broken dismissed list is treated as empty', () => {
  const storage = memoryStorage();
  storage.setItem('zord_missions_dismissed_v1', 'oops');
  assert.deepEqual(loadDismissed(storage), []);
});

test('a mission that survives a save and load is still automatic', () => {
  const storage = memoryStorage();
  const first = planAutoMissions({ items: [work({ episodes: 12 })], history: [] });
  saveMissions(first.missions, storage);
  const reloaded = loadMissions(storage);
  assert.equal(reloaded[0].auto, true);
  assert.equal(reloaded[0].sourceKey, '21');
  assert.equal(reloaded[0].kind, 'anime');
});

test('opening the page twice never duplicates a mission', () => {
  const storage = memoryStorage();
  const items = [work({ episodes: 12 })];
  const history = [{ malId: '21', episodeNumber: 2 }];

  saveMissions(planAutoMissions({ items, history, missions: loadMissions(storage) }).missions, storage);
  saveMissions(planAutoMissions({ items, history, missions: loadMissions(storage) }).missions, storage);
  saveMissions(planAutoMissions({ items, history, missions: loadMissions(storage) }).missions, storage);

  const saved = loadMissions(storage);
  assert.equal(saved.length, 1);
  assert.equal(watchedIn(saved[0]), 2);
});

test('an empty library keeps the missions instead of wiping them', () => {
  const auto = missionFromItem(work({ episodes: 12 }), 3);
  const out = planAutoMissions({ items: [], missions: [auto] });
  assert.equal(out.missions.length, 1);
  assert.equal(out.missions[0].sourceKey, '21');
});

test('a manga row becomes a chapter mission', () => {
  const out = planAutoMissions({
    items: [{ id: 'm1', title: 'بيرسرك', chapters: 40, status: 'يقرأ حالياً', section: 'manga' }],
  });
  assert.equal(out.added, 1);
  assert.equal(out.missions[0].unit, 'chapter');
  assert.equal(out.missions[0].kind, 'manga');
  assert.equal(out.missions[0].to, 40);
});

test('a manga row that is only planned in the wrong status stays out', () => {
  const out = planAutoMissions({
    items: [{ id: 'm2', title: 'شيء', chapters: 10, status: 'مكتمل', section: 'manga' }],
  });
  assert.equal(out.added, 0);
});
