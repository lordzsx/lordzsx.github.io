import test from 'node:test';
import assert from 'node:assert/strict';
import { airedEpisodes, newChapters, releaseMessage } from './releaseAlerts.js';

const now = Date.parse('2026-12-24T12:00:00Z');
const at = (hours) => new Date(now + hours * 3600000).toISOString();

test('an episode alerts after it airs, not before, and not days later', () => {
  const lib = [{ malId: 1, nextEpisode: 5, nextEpisodeAt: at(-1) }, { malId: 2, nextEpisode: 5, nextEpisodeAt: at(3) }, { malId: 3, nextEpisode: 5, nextEpisodeAt: at(-60) }, { malId: 4 }];
  assert.deepEqual(airedEpisodes(lib, now).map((r) => [r.item.malId, r.number]), [[1, 5]]);
});

test('only the newest unread chapter of each library manga alerts', () => {
  const lib = [{ malId: '10', readUpTo: 7 }, { malId: '11', readUpTo: 90 }, { malId: '12' }, { malId: 'al:5' }];
  const rows = ['manga:al:5:ch:2', 'manga:10:ch:8', 'manga:10:ch:9.5', 'manga:11:ch:88', 'manga:99:ch:1', 'anime:12:ep:3'];
  assert.deepEqual(newChapters(lib, rows).map((r) => [r.item.malId, r.number]), [['10', 9.5], ['al:5', 2]]);
});

test('messages follow the language', () => {
  assert.equal(releaseMessage('anime', 3, 'en'), 'Episode 3 is out');
  assert.equal(releaseMessage('manga', 3), 'الفصل 3 متاح الآن');
});
