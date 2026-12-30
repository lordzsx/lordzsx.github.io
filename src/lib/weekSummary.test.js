import test from 'node:test';
import assert from 'node:assert/strict';
import { digestWeekStart, missedNews, missedReleases, numberRanges, upcomingEpisodes, weekAlert } from './weekSummary.js';
import { articleKey } from './whatsappFormat.js';

const NOW = Date.parse('2026-12-30T12:00:00Z');
const reading = { malId: 5, title: 'One Piece', status: 'يقرأ حالياً', imageUrl: 'c.jpg' };
const ids = ['manga:5:ch:12', 'manga:5:ch:13', 'manga:5:ch:13', 'manga:5:ch:10', 'manga:6:ch:1', 'anime:5:ep:3'];

test('only followed works, and only what is past the last mark', () => {
  const [work, ...none] = missedReleases('manga', [reading, reading, { ...reading, malId: 6, status: 'مكتمل' }], () => new Set(['9', '10']), ids);
  assert.deepEqual([work.numbers, none], [[12, 13], []]);
  assert.deepEqual(missedReleases('manga', [reading], () => ['13'], ids), []);
});

test('numbers read as ranges', () => {
  assert.equal(numberRanges([3, 4, 5, 8]), '3-5, 8');
  assert.equal(numberRanges([12, 12.5, 13]), '12-13');
});

test('the week starts on Friday evening', () => {
  assert.equal(new Date(digestWeekStart(new Date(2026, 11, 30, 12))).getDate(), 25);
  assert.equal(new Date(digestWeekStart(new Date(2026, 11, 25, 17))).getDate(), 18);
});

test('upcoming covers seven days', () => {
  const at = (days) => ({ malId: 1, status: 'يشاهد حالياً', nextEpisode: 4, nextEpisodeAt: new Date(NOW + days * 86400000).toISOString() });
  assert.equal(upcomingEpisodes([at(2), at(9), at(-1)], NOW).length, 1);
});

test('read news is left out and the alert names what was missed', () => {
  const a = { source_url: 'https://a.test/1', headline: 'خبر كبير', headline_en: 'New season announced: X', category: 'أنمي', source_name: 'X', published_at: new Date(NOW - 1000).toISOString() };
  assert.equal(missedNews([a], {}, new Set([articleKey(a)]), NOW).length, 0);
  const news = missedNews([a], {}, new Set(), NOW);
  const chapters = missedReleases('manga', [reading], () => [], ids);
  const alert = weekAlert({ chapters, episodes: [], news }, 'ar');
  assert.equal(alert.title, 'فاتك هذا الأسبوع 3 فصول');
  assert.equal(alert.body, 'One Piece: الفصول 10, 12-13\nخبر كبير');
  assert.deepEqual([alert.image, alert.path], ['c.jpg', '/week']);
  assert.equal(weekAlert({ chapters: [], episodes: [], news }, 'en').path, `/news/${articleKey(a)}`);
  assert.equal(weekAlert({ chapters: [], episodes: [], news: [] }), null);
});
