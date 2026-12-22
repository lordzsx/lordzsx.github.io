import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { extractMedia } from './smartSource.js';

globalThis.DOMParser = new JSDOM('').window.DOMParser;

const EPISODE_PAGE = `<!doctype html><html><body>
  <img src="https://animee4up.com/wp-content/uploads/2026/01/episode-cover.jpg" alt="page 1">
  <img src="https://animee4up.com/wp-content/uploads/2026/01/series-cover.jpg" alt="cover">
</body></html>`;

test('an anime episode page never falls back to manga pages', () => {
  assert.deepEqual(extractMedia(EPISODE_PAGE, 'https://animee4up.com/anime/test/episode-1/', 'anime'), { kind: 'none' });
});

test('manga chapter pages still extract their images', () => {
  const media = extractMedia(EPISODE_PAGE, 'https://example.com/manga/test/chapter-1/', 'manga');
  assert.equal(media.kind, 'pages');
  assert.ok(media.pages.length >= 1);
});
