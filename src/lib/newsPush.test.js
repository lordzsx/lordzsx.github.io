import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readdir, readFile } from 'node:fs/promises';
import { articleKey } from './whatsappFormat.js';
import { alertsFor, newsPayload } from '../../supabase/functions/news-push/payload.js';

const NOW = Date.parse('2026-12-30T12:00:00Z');
const story = (id, extra = {}) => ({
  headline: `خبر ${id}`, headline_en: `Story ${id}`, summary: 'ملخص الخبر.', summary_en: 'The summary.', category: 'أنمي', source_name: 'Anime Corner',
  source_url: `https://a.test/${id}`, image_url: 'https://a.test/i.jpg', published_at: new Date(NOW - 3600000).toISOString(), ...extra,
});
const fresh = [story('small', { headline_en: 'Voice actor shares a photo' }), story('big', { headline_en: 'New season announced: Something' }), story('mine', { work: { malId: '7', type: 'anime', title: 'Frieren' } })];
const sent = (mode, works = []) => alertsFor(fresh, { mode, works, titles: [] }, 'ar', NOW).map((x) => x.article.source_url.split('/').pop()).sort();

test('each device gets only the news it chose', () => {
  assert.deepEqual(sent('all'), ['big', 'mine', 'small']);
  assert.deepEqual(sent('important', ['anime:7']), ['big', 'mine']);
  assert.deepEqual(sent('important'), ['big']);
  assert.deepEqual(sent('mine', ['anime:7']), ['mine']);
  assert.deepEqual(sent('off', ['anime:7']), []);
});

test('the push has the article text, picture and address, and fits', () => {
  const [{ alert, article }] = alertsFor([story('big', { headline: `إعلان ${'طويل '.repeat(300)}`, headline_en: 'New season announced: X', summary: 'كلمة '.repeat(900) })], { mode: 'all', works: [], titles: [] }, 'ar', NOW);
  const payload = newsPayload(alert, 'https://a.test/wide.jpg');
  assert.equal(payload.data.path, `/news/${articleKey(article)}`);
  assert.equal(payload.image, 'https://a.test/wide.jpg');
  assert.ok(new TextEncoder().encode(JSON.stringify(payload)).length < 3000);
});

/** firebase-messaging-sw.js with a stored news state and a list of what it showed. */
async function worker(state) {
  const handlers = {}; const shown = []; let open = [];
  const self = {
    clients: { matchAll: async () => [] },
    addEventListener: (type, fn) => { handlers[type] = fn; },
    registration: {
      showNotification: async (title, o) => { shown.push({ title, ...o }); open = [...open.filter((n) => n.tag !== o.tag), { tag: o.tag, close() { open = open.filter((n) => n !== this); } }]; },
      getNotifications: async ({ tag }) => open.filter((n) => n.tag === tag),
    },
    ZordNews: { readNewsState: async () => ({ ...state.value }), writeNewsState: async (next) => { state.value = next; }, quietNow: (q) => !!q?.on },
  };
  vm.runInNewContext(await readFile(new URL('../../firebase-messaging-sw.js', import.meta.url), 'utf8'), { self, fetch, setTimeout });
  const push = (p) => new Promise((done) => { handlers.push({ data: { json: () => p }, waitUntil: (work) => done(work) }); });
  return { push, shown, open: () => open.length };
}
const news = (key) => ({ title: key, body: 'إعلان جديد\nنص', image: 'https://a.test/i.jpg', tag: `news_${key}`, data: { path: `/news/${key}` } });

test('news pushed together all reach the bell, and nothing rings twice', async () => {
  const state = { value: { seen: ['old'] } };
  const sw = await worker(state);
  await Promise.all([sw.push(news('a')), sw.push(news('b'))]);
  assert.deepEqual([...state.value.seen], ['old', 'a', 'b']);
  assert.deepEqual([...state.value.pending].map((n) => [n.title, n.message, n.path]), [['a', 'إعلان جديد', '/news/a'], ['b', 'إعلان جديد', '/news/b']]);
  assert.deepEqual(sw.shown.map((n) => n.silent), [false, false]);
  await sw.push(news('a'));
  assert.equal(sw.shown[2].silent, true);
  assert.equal(sw.open(), 1);
  assert.equal(state.value.pending.length, 2);
});

test('a chat notification opens the chat, whatever address the server wrote', async () => {
  const sw = await worker({ value: {} });
  for (const path of ['/social/chat/abc', '/social/chat/abc?call=1', '/social/alerts', '/social']) await sw.push({ title: 'سارة', body: 'صورة', path });
  assert.deepEqual(sw.shown.map((n) => n.data.path), ['/chat/abc', '/chat/abc?call=1', '/chat/people', '/chat']);
});

test('quiet hours silence news and reminders but not chapters', async () => {
  const sw = await worker({ value: { seen: [], quiet: { on: true } } });
  await sw.push(news('a'));
  await sw.push({ title: 'One Piece', body: 'صدر الفصل 1', tag: 'manga_13_1', data: { path: '/' } });
  await sw.push({ title: 'الحلقة 1 تبدأ بعد 15 دقيقة', body: 'Frieren', tag: 'reminder_1_1', data: { path: '/' } });
  assert.deepEqual(sw.shown.map((n) => n.silent), [true, false, true]);
});

// Vite fills in the settings only where it reads the exact words import.meta.env.
// Any other spelling is empty on the live site, which once switched off every push.
test('settings are read in the one way the build understands', async () => {
  const dir = new URL('../', import.meta.url);
  const files = (await readdir(dir, { recursive: true })).filter((f) => /\.jsx?$/.test(f) && !f.endsWith('.test.js'));
  const bad = [];
  for (const f of files) if (/import\.meta\s*\)|import\.meta\?\./.test(await readFile(new URL(f, dir), 'utf8'))) bad.push(f);
  assert.deepEqual(bad, []);
});
