import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { announcementImage, articleKey, buildAnnouncementPost, buildChapterPost, buildEpisodePost, buildNewsPost, isEnglish, newsCardName, newsImage, newsKey, newsPriority, newsTopic, toDiscord, toTelegram } from './whatsappFormat.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('edge function copies match the app file', () => {
  for (const name of ['announce', 'release-notifier']) {
    assert.equal(read(`../../supabase/functions/${name}/whatsappFormat.js`), read('./whatsappFormat.js'), name);
  }
  assert.equal(read('../../supabase/functions/release-notifier/english.js'), read('../../supabase/functions/announce/english.js'));
});

const frieren = {
  headline_en: 'Anime adaptation announced: *Frieren*', summary_en: 'Frieren is officially getting an anime. Expected: 2027/4. Studio: Madhouse.', category: 'أنمي', source_name: 'AniList',
  source_url: 'https://anilist.co/anime/1', trailer: { id: 'abc', site: 'youtube' }, work: { malId: '1', type: 'anime', title: 'Frieren' },
};

test('a news post is a headline, one line and its links', () => {
  assert.equal(buildNewsPost(frieren), [
    '🚨 *Anime adaptation announced: Frieren*', '',
    'Coming April 2027, made by Madhouse.', '',
    '▶️ https://youtu.be/abc',
    `🔗 https://lordzsx.github.io/news/${articleKey(frieren)}`,
  ].join('\n'));
});

test('missing parts leave no empty lines, and long text is cut', () => {
  const post = buildNewsPost({ headline_en: 'News', summary_en: 'word '.repeat(300), category: 'مانغا' });
  assert.ok(!/\n{3,}|undefined|null/.test(post));
  assert.ok(post.length < 220);
  assert.match(buildNewsPost({ headline_en: 'News', source_url: 'https://x.y/1' }), /🔗 https:\/\/lordzsx\.github\.io\/news\/\w+$/);
});

test('only English articles reach the channels', () => {
  assert.ok(isEnglish(frieren));
  assert.ok(!isEnglish({ headline_en: 'خبر جديد' }));
  assert.ok(!isEnglish({}));
});

test('icons follow the subject', () => {
  const icon = (h, c) => newsTopic(h, c).icon;
  assert.equal(icon('X Anime Reveals New Trailer'), '🎬');
  assert.equal(icon('Determining the broadcast dates for the second season of X'), '📅');
  assert.equal(icon('X Manga Ends With 13th Volume'), '💔');
  assert.equal(icon('Revealing the ending theme of X'), '📰');
  assert.equal(icon('X Season 3 Anime Announced'), '🚨');
  assert.equal(icon('Something', 'مانغا'), '📖');
  assert.equal(icon('Something'), '📰');
});

test('official announcements outrank small news, and repeats share a key', () => {
  assert.equal(newsPriority({ headline_en: 'X Anime Gets 3rd Season' }), 3);
  assert.equal(newsPriority({ headline_en: 'X Premieres January 6' }), 2);
  assert.equal(newsPriority({ headline_en: 'Something', category: 'مانغا' }), 1);
  assert.equal(newsKey(frieren), newsKey({ ...frieren, headline_en: 'Frieren Anime Announced' }));
  assert.equal(newsKey({ ...frieren, headline_en: 'Frieren Reveals New Trailer' }), null);
});

test('announcements list several lines and keep one as text', () => {
  assert.match(buildAnnouncementPost({ kind: 'update', title: 'T', lines: ['a', 'b'] }), /^🚀 \*New update: T\*\n\n• a\n• b/);
  assert.doesNotMatch(buildAnnouncementPost({ kind: 'update', title: 'T', lines: ['a'] }), /•/);
  assert.match(buildAnnouncementPost({ title: 'T', spoiler: true }), /Spoilers/);
});

test('episodes say what is next, and chapters show their title', () => {
  const nextAt = Date.UTC(2026, 11, 31) / 1000;
  assert.match(buildEpisodePost({ title: 'X', episode: 12, total: 24, nextAt, malId: 1 }), /Episode 12 of 24 is out\. Next one: Dec 31\./);
  assert.match(buildEpisodePost({ title: 'X', episode: 24, total: 24, nextAt, malId: 1 }), /it is the last one\.\n/);
  assert.match(buildChapterPost({ title: 'X', chapter: 5, name: 'Dawn', malId: 1 }), /Chapter 5 is out: Dawn\./);
  assert.match(buildChapterPost({ title: 'X', chapter: 5, malId: 1 }), /Chapter 5 is out\.\n/);
});

test('Telegram gets HTML and buttons, Discord an embed', () => {
  const post = buildNewsPost({ ...frieren, headline_en: 'A <b> & C Announced' });
  const tg = toTelegram(post);
  assert.match(tg.html, /<b>A &lt;b&gt; &amp; C Announced<\/b>/);
  assert.doesNotMatch(tg.html, /https/);
  assert.deepEqual(tg.buttons.inline_keyboard[0].map((b) => b.text), ['Watch the trailer', 'Open in My Zord']);
  const embed = toDiscord(post);
  assert.equal(embed.title, '🚨 A <b> & C Announced');
  assert.equal(embed.url, `https://lordzsx.github.io/news/${articleKey(frieren)}`);
  assert.match(embed.description, /\[Watch the trailer\]\(https:\/\/youtu\.be\/abc\)$/);
  assert.match(toDiscord('📅 *X*\n\n*Jan 6*  Sekiro').description, /^\*\*Jan 6\*\* {2}Sekiro$/);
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
