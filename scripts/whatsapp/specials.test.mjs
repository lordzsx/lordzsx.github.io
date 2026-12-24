import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpecials, riyadhDay } from './specials.js';

const at = (day) => Date.parse(`${day}T06:00:00Z`);
const work = (id, more = {}) => ({
  id, idMal: id, type: 'ANIME', format: 'TV', status: 'FINISHED', episodes: 12, chapters: null, popularity: 200000, averageScore: 85, genres: ['Action'], tags: [],
  title: { english: `Work ${id}` }, coverImage: { extraLarge: 'https://x/y.jpg' }, startDate: { year: 2027, month: 1, day: id }, endDate: { year: 2026, month: 12, day: 23 }, relations: { edges: [] }, ...more,
});
const feed = (pick) => async (query) => ({ Page: { media: pick(query) || [] } });
const slugs = async (ask, day) => (await buildSpecials(ask, at(day), () => {})).map((p) => p.slug);

test('the day follows Riyadh, not UTC', () => {
  assert.equal(riyadhDay(Date.parse('2026-12-23T21:30:00Z')).key, '2026-12-24');
});

test('season calendar and next year movies appear in time only', async () => {
  const ask = feed((q) => (q.includes('seasonYear:2027') || q.includes('format:MOVIE') ? Array.from({ length: 12 }, (_, i) => work(i + 1)) : []));
  assert.deepEqual(await slugs(ask, '2026-12-24'), ['season-2027-winter', 'movies-2027']);
  assert.deepEqual(await slugs(ask, '2026-11-24'), []);
});

test('a finished manga gets a goodbye, a finished season a wrap', async () => {
  const manga = work(1, { type: 'MANGA', chapters: 271, episodes: null, startDate: { year: 2018, month: 3 }, title: { english: 'Jujutsu Kaisen' } });
  const posts = await buildSpecials(feed((q) => (q.includes('status:FINISHED, format:MANGA') ? [manga] : q.includes('format_in:[TV,ONA], endDate') ? [work(2), work(3, { title: { english: 'X Final Season' } })] : [])), at('2026-12-24'), () => {});
  const text = (id) => posts.find((p) => p.slug === `end-${id}`).text;
  assert.match(text(1), /Goodbye, Jujutsu Kaisen\*\n\nAfter 8 years and 271 chapters, the manga has/);
  assert.match(text(2), /That's a wrap: Work 2/);
  assert.match(text(3), /Goodbye, X Final Season/);
});

test('works the site hides are left out', async () => {
  const hidden = [work(1, { tags: [{ name: 'Yuri', rank: 90 }] }), work(2, { genres: ['Ecchi'] }), work(3, { title: { english: 'Something R18' } })];
  assert.deepEqual(await slugs(feed((q) => (q.includes('endDate') ? hidden : [])), '2026-12-24'), []);
});

test('one failing question does not stop the others', async () => {
  const ask = async (q) => { if (q.includes('airingSchedules')) throw new Error('down'); return { Page: { media: q.includes('status:FINISHED, format_in:[TV,ONA], endDate') ? [work(2)] : [] } }; };
  assert.deepEqual(await slugs(ask, '2026-12-24'), ['end-2']);
});
