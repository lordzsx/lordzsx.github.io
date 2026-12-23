import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { announcementImage, buildAnnouncementPost, buildNewsPost, newsCardName, newsImage, newsTopic, sendWhatsAppPost } from './whatsappFormat.js';

test('edge function copies match the app file', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  for (const name of ['announce', 'release-notifier']) {
    assert.equal(read(`../../supabase/functions/${name}/whatsappFormat.js`), read('./whatsappFormat.js'), name);
  }
});

test('a news post has the headline, links and tags in order', () => {
  const post = buildNewsPost({
    headline: 'الإعلان عن *اقتباس* أنمي: Frieren', summary: 'ملخص قصير.', category: 'أنمي', source_name: 'AniList',
    trailer: { id: 'abc', site: 'youtube' }, work: { malId: '1', type: 'anime', title: "Frieren: Beyond Journey's End" },
  });
  assert.equal(post, [
    '🚨 *إعلان رسمي*',
    '*الإعلان عن اقتباس أنمي: Frieren*', '',
    'ملخص قصير.', '',
    '🎬 العرض: https://youtu.be/abc',
    '📲 صفحة العمل: https://lordzsx.github.io/discover/anime/1',
    '📌 المصدر: AniList', '',
    '> تابع القناة وفعّل 🔔 ليصلك كل جديد', '',
    '#Frieren_Beyond_Journeys_End #أنمي #MyZord',
  ].join('\n'));
});

test('missing parts leave no empty lines, and long text is cut', () => {
  const post = buildNewsPost({ headline: 'خبر', summary: 'كلمة '.repeat(300), category: 'مانغا' });
  assert.ok(!/\n{3,}/.test(post));
  assert.ok(!/undefined|null/.test(post));
  assert.ok(post.length < 600);
  assert.match(buildNewsPost({ headline: 'خبر', source_name: 'ANN', source_url: 'https://x.y/1' }), /المصدر: ANN\nhttps:\/\/x\.y\/1/);
});

test('icons follow the subject', () => {
  assert.equal(newsTopic('الكشف عن عرض دعائي ثان لأنمي X').icon, '🎬');
  assert.equal(newsTopic('تحديد مواعيد بث الموسم الثاني').icon, '📅');
  assert.equal(newsTopic('أي شيء', 'مانغا').icon, '📖');
  assert.equal(newsTopic('أنمي جديد معلن عنه: X').icon, '🚨');
  assert.equal(newsTopic('أي شيء').icon, '📰');
});

test('announcements list several lines and keep one as text', () => {
  assert.match(buildAnnouncementPost({ kind: 'update', title: 'ت', lines: ['أ', 'ب'] }), /✨ أ\n✨ ب/);
  assert.doesNotMatch(buildAnnouncementPost({ kind: 'update', title: 'ت', lines: ['أ'] }), /✨/);
  assert.match(buildAnnouncementPost({ title: 'ت', spoiler: true }), /تحذير/);
});

test('a refused picture falls back to text, a timeout does not', async () => {
  const original = globalThis.fetch;
  const calls = [];
  const args = { token: 't', channelId: 'c', text: 'x', imageUrl: 'https://a.b/c.jpg' };
  try {
    globalThis.fetch = async (url) => { calls.push(url); return new Response('', { status: url.endsWith('image') ? 400 : 200 }); };
    const refused = await sendWhatsAppPost(args);
    assert.equal(refused.ok, true);
    assert.equal(refused.image, false);
    assert.equal(calls.length, 2);
    calls.length = 0;
    globalThis.fetch = async (url) => { calls.push(url); throw new Error('timeout'); };
    assert.equal((await sendWhatsAppPost(args)).ok, false);
    assert.equal(calls.length, 1);
  } finally { globalThis.fetch = original; }
});

test('every announcement kind has its branded picture', () => {
  for (const kind of ['update', 'news', 'problem', 'fixed']) {
    assert.ok(existsSync(new URL(`../..${announcementImage(kind, '')}`, import.meta.url)), kind);
  }
  assert.equal(announcementImage('unknown', ''), announcementImage('news', ''));
});

test('news uses its card once published, else the article picture', async () => {
  const original = globalThis.fetch;
  const article = { source_url: 'https://a.b/1', image_url: 'https://a.b/1.jpg' };
  try {
    globalThis.fetch = async () => new Response(null, { status: 200 });
    assert.ok((await newsImage(article)).endsWith(await newsCardName(article.source_url)));
    globalThis.fetch = async () => new Response(null, { status: 404 });
    assert.equal(await newsImage(article), article.image_url);
    globalThis.fetch = async () => { throw new Error('offline'); };
    assert.equal(await newsImage(article), article.image_url);
  } finally {
    globalThis.fetch = original;
  }
});
