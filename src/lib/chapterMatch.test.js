import test from 'node:test';
import assert from 'node:assert/strict';
import { fillGaps, hasGaps, pickMangaDexMatch } from './chapterMatch.js';

const entry = (id, title, links = {}, altTitles = []) => ({ id, attributes: { title: { en: title }, altTitles, links } });

test('the linked entry wins over a closer title', () => {
  const list = [entry('a', 'Berserk of Gluttony', { mal: '9' }), entry('b', 'Kenpuu Denki', { mal: '2' })];
  assert.equal(pickMangaDexMatch(list, { malId: 2, titles: ['Berserk'] }).id, 'b');
});

test('a title that only contains the name is another work', () => {
  const list = [entry('a', 'Vagabond (Hong Kong Colored Version)'), entry('b', 'Solo Leveling: Ragnarok')];
  assert.equal(pickMangaDexMatch(list, { malId: 656, titles: ['Vagabond', 'Solo Leveling'] }), null);
});

test('the same title is accepted only when it is not linked to another id', () => {
  assert.equal(pickMangaDexMatch([entry('a', 'Legend', { mal: '5' })], { malId: 6, titles: ['Legend'] }), null);
  assert.equal(pickMangaDexMatch([entry('a', 'X', {}, [{ 'ja-ro': 'LEGEND!' }])], { malId: 6, titles: ['Legend'] }).id, 'a');
});

const ch = (num, lang, pages = 10, externalUrl = null) => ({ num, lang, pages, externalUrl });

test('gaps are whole chapters without pages', () => {
  assert.equal(hasGaps([ch(1, 'en'), ch(2, 'en')], 2), false);
  assert.equal(hasGaps([ch(1, 'en'), ch(2, 'en', 0, 'https://x')], 2), true);
  assert.equal(hasGaps([ch(1, 'en')], 3), true);
  assert.equal(hasGaps([], 0), true);
});

test('other languages fill only what cannot be opened', () => {
  const out = fillGaps([ch(1, 'en'), ch(2, 'en', 0, 'https://x')], [ch(1, 'fr'), ch(2, 'fr'), ch(2, 'es'), ch(3, 'fr', 0)], ['es', 'fr']);
  assert.deepEqual(out.map((c) => `${c.num}${c.lang}`), ['1en', '2en', '2es']);
});
