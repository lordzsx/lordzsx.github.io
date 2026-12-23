import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAnnouncementPost, buildNewsPost, newsIcon, sendWhatsAppPost } from './whatsappFormat.js';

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
    '🚨 *الإعلان عن اقتباس أنمي: Frieren*', '',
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
  assert.equal(newsIcon('الكشف عن عرض دعائي ثان لأنمي X'), '🎬');
  assert.equal(newsIcon('تحديد مواعيد بث الموسم الثاني'), '📅');
  assert.equal(newsIcon('أي شيء', 'مانغا'), '📖');
  assert.equal(newsIcon('أنمي جديد معلن عنه: X'), '🚨');
  assert.equal(newsIcon('أي شيء'), '📰');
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
