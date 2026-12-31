import test from 'node:test';
import assert from 'node:assert/strict';
import { malPictures, mangaDexCovers, orderCovers, primaryCover, readKey } from '../../supabase/functions/covers/covers.js';
import { coverKey, coverSrc } from './coverRules.js';

const MANGA = 'a1c7c817-4e59-43b7-9365-09675a149a6f';
const file = (n) => `${String(n).padStart(8, '0')}-e351-4eab-8ba3-d7d9fb96bf24.jpg`;
const entry = (volume, createdAt, locale = 'ja', n = Number(volume) || 999) => ({
  attributes: { volume, createdAt, locale, fileName: file(n) }, relationships: [{ type: 'manga', id: MANGA }],
});
const al = (url, published_at = null) => ({ url, source: 'anilist', volume: null, published_at, position: 0 });

test('the last volume is the primary cover, even when an old one was uploaded later', () => {
  const rows = [al('A'), ...mangaDexCovers([entry('1', '2026-12-01'), entry('116', '2026-11-23'), entry('115', '2026-06-21')], 'ja')];
  const list = orderCovers(rows, { current: 'A' });
  assert.deepEqual(list.map((r) => r.volume), [116, 115, 1, null]);
});

test('a cover that changed after the last volume becomes the primary one', () => {
  const rows = [al('A'), al('B', '2026-12-30'), ...mangaDexCovers([entry('3', '2026-10-01')], 'ja')];
  assert.equal(primaryCover(rows, { current: 'B', changedAt: '2026-12-30' }).url, 'B');
  assert.equal(primaryCover(rows, { current: 'B', changedAt: '2026-09-01' }).volume, 3);
});

test('an anime keeps its earlier covers behind the current one, then the gallery newest first', () => {
  const gallery = malPictures([1, 2].map((n) => ({ jpg: { large_image_url: `https://cdn.myanimelist.net/images/anime/1/${n}l.jpg` } })));
  const list = orderCovers([...gallery, al('old'), al('new', '2026-12-31')], { current: 'new', changedAt: '2026-12-31' });
  assert.deepEqual(list.map((r) => r.url.split('/').pop()), ['new', 'old', '2l.jpg', '1l.jpg']);
});

test('covers of the original edition only, or every edition when it has none', () => {
  const list = [entry('1', '2026-01-01', 'ja', 1), entry('1', '2026-01-02', 'fr', 2)];
  assert.equal(mangaDexCovers(list, 'ja').length, 1);
  assert.equal(mangaDexCovers(list, 'ko').length, 2);
  assert.equal(mangaDexCovers([{ attributes: { fileName: '../x.jpg' }, relationships: [] }], 'ja').length, 0);
});

test('one key for a work, whatever the page calls it', () => {
  assert.equal(coverKey('manhwa', 'mal:5114'), 'manga:5114');
  assert.equal(coverKey('anime', 'al-123'), 'anime:al:123');
  assert.deepEqual(readKey('manga:al:7'), { type: 'manga', malId: null, alId: 7, mdId: null });
  assert.equal(readKey('manga:md:x'), null);
});

test('MangaDex covers go through the site, others are loaded as they are', () => {
  const url = `https://uploads.mangadex.org/covers/${MANGA}/${file(1)}`;
  assert.equal(coverSrc(url, 'https://s.co'), `https://s.co/functions/v1/covers?file=${MANGA}/${file(1)}&w=512`);
  assert.equal(coverSrc('https://s4.anilist.co/a.jpg', 'https://s.co'), 'https://s4.anilist.co/a.jpg');
});
