import assert from 'node:assert/strict';
import test from 'node:test';
import { birthday, buildPlan, count, firstSentence, gem, news, quiz, slotOf, today, topFive, versus, edit } from './plan.js';
import { MEMBERS } from './members.js';
import { clipHtml } from './clips.mjs';
import { compose } from './music.mjs';
import * as words from '../../supabase/functions/crew/words.js';

const NOW = Date.parse('2026-12-24T07:20:00Z');
const media = (i) => ({ id: i, idMal: i + 1000, type: 'ANIME', format: 'TV', episodes: 12 + i, popularity: 100000 - i, averageScore: 80 + (i % 5), genres: ['Action', 'Drama'], tags: [], countryOfOrigin: 'JP', title: { english: `Work ${i}` }, coverImage: { extraLarge: `https://s4.anilist.co/${i}.jpg` }, startDate: { year: 2010, month: 12, day: 24 }, endDate: {}, relations: { edges: [] } });
const ask = async (q) => (q.includes('airingSchedules')
  ? { Page: { pageInfo: {}, airingSchedules: [1, 2, 3, 4].map((i) => ({ episode: i, airingAt: NOW / 1000 + i * 600, media: media(i) })) } }
  : { Page: { media: Array.from({ length: 20 }, (_, i) => media(i + 1)) } });
const article = (x) => ({ headline: 'خبر عن أنمي', summary: 'ملخص الخبر. وجملة ثانية.', category: 'أنمي', source_name: 'AniList', source_url: 'https://a/1', image_url: 'https://cdn.example/1.jpg', published_at: '2026-12-24T01:00:00Z', ...x });

test('each shift plans two clips and a discussion, all by known members', async () => {
  for (const slot of ['morning', 'afternoon', 'evening']) {
    const ideas = await buildPlan({ ask, now: NOW, slot, articles: [article()] });
    assert.equal(ideas.filter((x) => x.kind === 'reel').length, 2, slot);
    assert.equal(ideas.filter((x) => x.kind === 'post').length, 1, slot);
    for (const x of ideas) { assert.ok(MEMBERS[x.member]); assert.match(x.slug, /^[\w-]{3,80}$/); assert.ok(x.body.length <= 260); }
  }
  assert.equal(slotOf(NOW), 'morning');
});
test('what already went out is not planned again', async () => {
  const first = await buildPlan({ ask, now: NOW, slot: 'afternoon', articles: [article()] });
  const again = await buildPlan({ ask, now: NOW, slot: 'afternoon', articles: [article()], seen: async (s) => s.filter((x) => first.some((f) => f.slug === x)), warn() {} });
  assert.ok(!again.some((x) => first.some((f) => f.slug === x.slug)));
});
test('news: adult works, novels and old items stay out, and foreign photos are not shown', () => {
  const list = [article(), article({ source_url: 'https://a/2', summary_en: 'an ecchi manga' }), article({ source_url: 'https://a/3', headline: 'رواية جديدة' }), article({ source_url: 'https://a/4', published_at: '2026-12-01T00:00:00Z' })];
  const got = news(list, NOW);
  assert.equal(got.length, 1);
  assert.equal(got[0].clip.shots[0].image, null);
});
test('a quiz never tells its answer', async () => {
  const [x] = await quiz(ask, { y: 2026, m: 12, d: 24 }, () => 0.3);
  assert.ok(!JSON.stringify([x.body, x.facts, x.tags]).includes(x.clip.shots[0].answer));
  assert.equal(x.work, undefined);
});
test('text helpers', () => {
  assert.equal(count(3, ['a', 'b', 'سنوات', 'سنة']), '3 سنوات');
  assert.equal(count(11, ['a', 'b', 'سنوات', 'سنة']), '11 سنة');
  assert.equal(firstSentence('جملة أولى. جملة ثانية.'), 'جملة أولى.');
  assert.ok(firstSentence('كلمة '.repeat(80)).length <= 151);
});
test('every clip says it is AI and escapes what it is given', async () => {
  const x = '<b onload=1>';
  const image = 'data:,';
  const clip = { mood: 'calm', ask: x, shots: [{ image, top: x, big: x, text: x, sub: x, dur: 2 }, { images: [image, image], names: [x, x], top: x, dur: 2 }, { mosaic: image, top: x, lines: [x], answer: x, dur: 5 }, { text: x, sub: x, dur: 2 }] };
  const { html, seconds, cuts } = clipHtml(clip, 'nabd', 's');
  assert.ok(!html.includes(x)); assert.ok(html.includes('ذكاء اصطناعي')); assert.equal(seconds, 12.8); assert.equal(cuts.length, 5);
});
test('every planned reel can be drawn', async () => {
  const day = { y: 2026, m: 12, d: 24, week: 4, key: '2026-12-24', start: NOW };
  for (const build of [today, birthday, gem, topFive, versus]) {
    for (const idea of await build(ask, day, () => 0.3, NOW)) assert.ok(clipHtml(idea.clip, idea.member, idea.slug).seconds < 30, idea.slug);
  }
  for (const idea of news([article()], NOW)) assert.ok(clipHtml(idea.clip, idea.member, idea.slug).html);
});
test('music is the same for one seed, and as long as the clip', () => {
  const a = compose('drive', 2, [0.5], 'x');
  assert.ok(a.equals(compose('drive', 2, [0.5], 'x')));
  assert.ok(!a.equals(compose('drive', 2, [0.5], 'y')));
  assert.equal(a.length, 44 + 2 * 44100 * 2);
});
test('captions: a bad answer falls back to the plain one', () => {
  const ideas = [{ slug: 'a', key: 'nabd', body: 'الأصل' }, { slug: 'b', key: 'majlis', body: 'سؤال', talk: true }];
  const bad = words.applyCaptions(ideas, [{ n: 0, body: 'زوروا https://x.com', reply_key: 'laghz', reply: 'رد' }, { n: 1, body: 'سؤال جديد؟', reply_key: 'laghz', reply: 'زاوية أخرى' }]);
  assert.equal(bad[0].body, 'الأصل'); assert.deepEqual(bad[0].comments, []);
  assert.equal(bad[1].body, 'سؤال جديد؟'); assert.deepEqual(bad[1].comments, [{ key: 'laghz', body: 'زاوية أخرى' }]);
  assert.deepEqual(words.applyCaptions(ideas, null).map((x) => x.body), ['الأصل', 'سؤال']);
});
test('an account never claims to be a person', () => {
  for (const s of ['شاهدته ثلاث مرات', 'أنا إنسان مثلك', 'من ذكريات طفولتي']) assert.equal(words.clean(s, 200), '', s);
  assert.ok(words.clean('هل شاهدته من قبل؟', 200));
  assert.equal(words.clean('hello', 200), '');
});
test('members and their descriptions match', () => assert.deepEqual(Object.keys(words.MEMBERS), Object.keys(MEMBERS)));
test('a private message always gets an answer, in the member\'s language', () => {
  const waiting = [{ chat: 'c', msg: 'm' }, { chat: 'd', msg: 'n' }];
  assert.deepEqual(words.applyChats(waiting, [{ n: 0, body: 'I am an AI account.' }]), [{ chat: 'c', msg: 'm', body: 'I am an AI account.' }, { chat: 'd', msg: 'n', body: words.BUSY }]);
  assert.equal(words.applyChats(waiting, null)[0].body, words.BUSY);
});
test('an edit cuts on the beat and keeps the label in its header', async () => {
  const chars = { Media: { bannerImage: null, characters: { nodes: [1, 2].map((i) => ({ name: { full: `Hero ${i}` }, image: { large: 'data:,' } })) } } };
  const [x] = await edit(async (q) => (q.includes('characters') ? chars : ask(q)), { y: 2026, m: 12, d: 24 }, () => 0.3);
  const { html, seconds, mood } = clipHtml(x.clip, x.member, x.slug);
  assert.equal(mood, 'phonk'); assert.ok(seconds > 10 && seconds < 16); assert.ok(html.includes('ذكاء اصطناعي')); assert.ok(!html.includes('class="sign"'));
});
