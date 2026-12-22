import test from 'node:test';
import assert from 'node:assert/strict';
import { cardRelease } from './cardRelease.js';

test('uses the latest chapter before the total', () => {
  assert.deepEqual(cardRelease({ type: 'Manhwa', latestChapter: '951', chapters: 1000 }, 'manga'), {
    kind: 'manga', number: '951', isTotal: false,
  });
});

test('falls back to the total chapter count', () => {
  assert.deepEqual(cardRelease({ type: 'Manga', chapters: 120 }, 'manga'), {
    kind: 'manga', number: 120, isTotal: true,
  });
});

test('reads episode counts for anime cards', () => {
  assert.deepEqual(cardRelease({ episodes: 24 }, 'anime'), {
    kind: 'anime', number: 24, isTotal: true,
  });
  assert.deepEqual(cardRelease({ latestEpisode: 12, episodes: 24 }, 'anime'), {
    kind: 'anime', number: 12, isTotal: false,
  });
});

test('returns null when a card has no count', () => {
  assert.equal(cardRelease({ title: 'No count' }, 'anime'), null);
  assert.equal(cardRelease(null, 'manga'), null);
});
