import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { extractMedia, findChapters, findNextPage } from './smartSource.js';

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


test('a generic first-episode card is upgraded by its numbered aria-label twin', () => {
  const html = `<!doctype html><html><body>
    <a href="https://animee4up.com/episode/show-%d8%a7%d9%84%d8%ad%d9%84%d9%82%d8%a9-1/" class="anime-first-ep">مشاهدة وتحميل الآن</a>
    <a href="https://animee4up.com/episode/show-%d8%a7%d9%84%d8%ad%d9%84%d9%82%d8%a9-1/" class="overlay" aria-label="Show الحلقة 1"></a>
    <a href="https://animee4up.com/episode/show-%d8%a7%d9%84%d8%ad%d9%84%d9%82%d8%a9-2/">الحلقة 2</a>
  </body></html>`;
  const chapters = findChapters(html, 'https://animee4up.com/anime/show/', 'anime');
  assert.equal(chapters.find((chapter) => chapter.number === 1)?.label, 'حلقة 1');
});

test('episode pagination drops the ep_order sort that skips episodes', () => {
  const html = `<a href="https://animee4up.com/anime/show/page/2/?ep_order=asc">2</a>`;
  assert.equal(findNextPage(html, 'https://animee4up.com/anime/show/'), 'https://animee4up.com/anime/show/page/2/');
});
