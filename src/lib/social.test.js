import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { errorText, linkParts, onlyEmoji, postParts, workKey } from './social/format.js';
import { toWorks } from './social/works.js';
import { shareWorkWith, onShareWork } from './social/share.js';
import { pageKeyFor } from './routeMatch.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('server refusals are named in both languages, raw text never shows', () => {
  assert.match(errorText(new Error('group_full')), /50/);
  assert.match(errorText(new Error('duplicate key value violates'), 'en'), /taken/);
  assert.doesNotMatch(errorText(new Error('PGRST999 weird'), 'en'), /PGRST/);
});

test('only web addresses become links', () => {
  assert.deepEqual(linkParts('see https://a.co/x now'), [{ text: 'see ' }, { href: 'https://a.co/x' }, { text: ' now' }]);
  assert.deepEqual(linkParts('javascript:alert(1)'), [{ text: 'javascript:alert(1)' }]);
});

test('work pages share by the device until a member sheet is there', () => {
  const seen = [];
  const work = { type: 'anime', id: '1', title: 'x' };
  const outside = () => seen.push('out');
  shareWorkWith(work, outside);
  const off = onShareWork((ask) => seen.push(ask.work));
  shareWorkWith(work, outside);
  off();
  shareWorkWith(work, outside);
  assert.deepEqual(seen, ['out', work, 'out']);
});

test('Zord Chat is another site: My Zord only points to it', () => {
  assert.equal(pageKeyFor('/social/chat/x'), 'Social');
  const { url } = JSON.parse(read('./social/brand.json'));
  assert.notEqual(new URL(url).host, 'lordzsx.github.io');
  assert.ok(read('../../index.source.html').includes(url), 'old /zordchat links must reach the new address');
});

test('tags are read the way the database reads them', () => {
  const tags = (t) => postParts(t).filter((p) => p.tag).map((p) => p.tag);
  assert.deepEqual(tags('#ون_بيس رائع #OnePiece و #123 https://x.co/a#frag a#no'), ['ون_بيس', 'onepiece']);
  const text = 'قل #أنمي، ثم #進撃!';
  assert.equal(postParts(text).map((p) => p.text).join(''), text);
  assert.match(read('../../supabase/migrations/20261224170000_social_topics.sql'), /\{2,40\}/);
});

test('titles found by name use the ids of our own pages', () => {
  const list = toWorks([{ id: 5, idMal: 21, type: 'ANIME', title: { romaji: 'One Piece' }, coverImage: { large: 'c' } }, { id: 9, idMal: null, type: 'MANGA', title: { english: 'X' } }]);
  assert.deepEqual(list.map(workKey), ['anime::21', 'manga:al:9']);
  assert.equal(workKey({ type: 'movie', id: '7' }), 'anime::7');
});

test('only emoji are shown large', () => {
  assert.ok(onlyEmoji('🔥❤️')); assert.ok(!onlyEmoji('🔥 a')); assert.ok(!onlyEmoji('12')); assert.ok(!onlyEmoji(''));
});
