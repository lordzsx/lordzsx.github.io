import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { articleKey } from './whatsappFormat.js';
import { libraryMatch, newsAlert, pickNews, quietNow } from './newsAlerts.js';
import { newsAlertsScript } from '../../scripts/news-alerts-script.mjs';
import { newsAgo, pictureRatio, relatedNews } from './news.js';

const NOW = Date.parse('2026-12-30T12:00:00Z');
const story = (id, extra = {}) => ({
  headline: `خبر ${id}`, headline_en: `Story ${id}`, summary: 'هذه جملة أولى طويلة بما يكفي للعرض. وهذه جملة ثانية.', summary_en: 'A first sentence that is long enough to show. A second one.',
  category: 'أنمي', source_name: 'Anime Corner', source_url: `https://a.test/${id}`, image_url: 'https://a.test/i.jpg',
  published_at: new Date(NOW - 3600000).toISOString(), ...extra,
});
const mine = story('mine', { work: { malId: '7', type: 'anime', title: 'Frieren' } });
const big = story('big', { headline_en: 'New season announced: Something' });
const small = story('small', { headline_en: 'Voice actor shares a photo' });
const feed = [small, big, mine];

test('the first run only remembers, later runs ring once by the chosen mode', () => {
  const first = pickNews(feed, {}, NOW);
  assert.deepEqual([first.alerts.length, first.seen.length], [0, 3]);
  const keys = (mode) => pickNews(feed, { seen: [], mode, works: ['anime:7'] }, NOW).alerts.map((x) => x.article.source_url.split('/').pop());
  assert.deepEqual(keys('all').sort(), ['big', 'mine', 'small']);
  assert.deepEqual(keys('important'), ['mine', 'big']);
  assert.deepEqual(keys('mine'), ['mine']);
  assert.deepEqual(keys('off'), []);
  assert.equal(pickNews(feed, { seen: first.seen, mode: 'all' }, NOW).alerts.length, 0);
});

test('old, pictureless and adult news never rings', () => {
  const bad = [story('old', { published_at: '2026-12-01T00:00:00Z' }), story('bare', { image_url: '' }), story('adult', { headline_en: 'New hentai anime announced' })];
  assert.equal(pickNews(bad, { seen: [], mode: 'all' }, NOW).alerts.length, 0);
});

test('an alert carries its own headline, reason and address', () => {
  const alert = newsAlert({ article: mine, mine: 'Frieren' }, { lang: 'ar' });
  assert.equal(alert.title, mine.headline);
  assert.equal(alert.body, 'من قائمتك: Frieren\nهذه جملة أولى طويلة بما يكفي للعرض.');
  assert.equal(alert.data.path, `/news/${articleKey(mine)}`);
  assert.equal(alert.data.actions.work, '/discover/anime/7');
  assert.match(newsAlert({ article: big }, { lang: 'en' }).title, /^New season/);
});

test('library titles match whole names only', () => {
  assert.equal(libraryMatch(story('x', { headline_en: 'Another trailer is out' }), { titles: ['Another'] }), '');
  assert.equal(libraryMatch(story('x', { headline_en: 'Blue Lock film dated' }), { titles: ['Blue Lock'] }), 'Blue Lock');
});

test('quiet hours may pass midnight', () => {
  const at = (h) => new Date(2026, 0, 1, h);
  const quiet = { on: true, start: 23 * 60, end: 7 * 60 };
  assert.deepEqual([22, 23, 3, 7].map((h) => quietNow(quiet, at(h))), [false, true, true, false]);
});

test('the service worker script runs and gives the app its own addresses', async () => {
  const code = await newsAlertsScript(fileURLToPath(new URL('../../', import.meta.url)));
  const self = {};
  vm.runInNewContext(code, { self, crypto, TextEncoder });
  assert.equal(self.ZordNews.articleKey(mine), articleKey(mine));
  assert.equal(typeof self.ZordNews.checkNews, 'function');
});

test('picture shape, age and related stories', () => {
  assert.equal(pictureRatio({ image_w: 900, image_h: 1300 }), 900 / 1300);
  assert.equal(pictureRatio({ image_url: 'https://x.test/thumbnails/crop600x315/a.jpg' }), 600 / 315);
  assert.equal(newsAgo(new Date(NOW - 2 * 3600000).toISOString(), 'ar', NOW), 'قبل ساعتين');
  assert.equal(newsAgo(new Date(NOW - 5 * 3600000).toISOString(), 'en', NOW), '5h ago');
  const other = story('other', { work: mine.work, category: 'مانغا' });
  assert.deepEqual(relatedNews([small, mine, other], mine), [other, small]);
});
