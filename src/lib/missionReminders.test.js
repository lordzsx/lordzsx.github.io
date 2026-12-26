import test from 'node:test';
import assert from 'node:assert/strict';

import { createMission } from './missions.js';
import {
  actionVerb,
  countLabel,
  dueReminders,
  loadNotified,
  markNotified,
  pendingReminders,
  reminderFor,
  reminderUrl,
  unitWord,
} from './missionReminders.js';

const memoryStorage = () => {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
  };
};

const anime = createMission({ title: 'ون بيس', from: 1, to: 10, watched: [1, 2, 3] });
const manga = createMission({ title: 'بيرسرك', from: 1, to: 5, watched: [1], unit: 'chapter' });

test('words follow the unit and the language', () => {
  assert.equal(unitWord('episode', 'ar'), 'حلقة');
  assert.equal(unitWord('chapter', 'ar'), 'فصل');
  assert.equal(unitWord('chapter', 'en'), 'chapter');
  assert.equal(actionVerb('episode', 'ar'), 'شاهد');
  assert.equal(actionVerb('chapter', 'ar'), 'اقرأ');
  assert.equal(actionVerb('chapter', 'en'), 'Read');
});

test('a watching mission asks for the next episode', () => {
  const reminder = reminderFor(anime, 'ar');
  assert.equal(reminder.body, 'شاهد حلقة 4 من ون بيس');
  assert.equal(reminder.title, 'لديك مهمة');
  assert.equal(reminder.episode, 4);
  assert.equal(reminder.minutes, 7 * 24);
});

test('a reading mission asks for the next chapter', () => {
  assert.equal(reminderFor(manga, 'ar').body, 'اقرأ فصل 2 من بيرسرك');
  assert.equal(reminderFor(manga, 'en').body, 'Read chapter 2 of بيرسرك');
});

test('a finished mission owes nothing', () => {
  const done = createMission({ title: 'خلص', from: 1, to: 3, watched: [1, 2, 3] });
  assert.equal(reminderFor(done), null);
  assert.deepEqual(dueReminders([done]), []);
});

test('the key moves with the episode so the next one is fresh', () => {
  const first = reminderFor(anime, 'ar');
  const later = reminderFor({ ...anime, watched: [1, 2, 3, 4] }, 'ar');
  assert.notEqual(first.key, later.key);
  assert.equal(first.key, `mission:${anime.id}:4`);
});

test('the link goes to the work, or back to the page when there is none', () => {
  assert.equal(reminderUrl({ sourceKey: '21', kind: 'anime' }), '/discover/anime/21');
  assert.equal(reminderUrl({ sourceKey: '5', kind: 'manga' }), '/discover/manga/5');
  assert.equal(reminderUrl({}), '/missions');
});

test('sent reminders are remembered and not repeated', () => {
  const storage = memoryStorage();
  const pending = pendingReminders([anime, manga], 'ar', storage);
  assert.equal(pending.length, 2);
  markNotified(pending.map((r) => r.key), storage);
  assert.deepEqual(pendingReminders([anime, manga], 'ar', storage), []);
  const moved = pendingReminders([{ ...anime, watched: [1, 2, 3, 4] }, manga], 'ar', storage);
  assert.deepEqual(moved.map((r) => r.episode), [5]);
});

test('marking the same reminder twice keeps one entry', () => {
  const storage = memoryStorage();
  markNotified(['a'], storage);
  markNotified(['a', 'b'], storage);
  assert.deepEqual(loadNotified(storage), ['a', 'b']);
});

test('a broken store never throws', () => {
  const storage = memoryStorage();
  storage.setItem('zord_mission_notified_v1', '{oops');
  assert.deepEqual(loadNotified(storage), []);
});

test('counts read the way Arabic actually says them', () => {
  assert.equal(countLabel(1, 'episode', 'ar'), 'حلقة واحدة');
  assert.equal(countLabel(2, 'episode', 'ar'), 'حلقتان');
  assert.equal(countLabel(5, 'episode', 'ar'), '5 حلقات');
  assert.equal(countLabel(93, 'episode', 'ar'), '93 حلقة');
  assert.equal(countLabel(3, 'chapter', 'ar'), '3 فصول');
  assert.equal(countLabel(2, 'chapter', 'ar'), 'فصلان');
  assert.equal(countLabel(1, 'episode', 'en'), '1 episode');
  assert.equal(countLabel(7, 'chapter', 'en'), '7 chapters');
});
