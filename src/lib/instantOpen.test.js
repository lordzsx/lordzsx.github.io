import test from 'node:test';
import assert from 'node:assert/strict';
import { instantKey, getInstantSource, rememberInstantSource } from './media/instantCache.js';

test('instant keys separate media kind, language and target', () => {
  assert.notEqual(
    instantKey({ kind: 'anime', malId: '1', target: 2, preferLang: 'ar' }),
    instantKey({ kind: 'manga', malId: '1', target: 2, preferLang: 'ar' }),
  );
  assert.notEqual(
    instantKey({ kind: 'anime', malId: '1', target: 2, preferLang: 'ar' }),
    instantKey({ kind: 'anime', malId: '1', target: 2, preferLang: 'en' }),
  );
  assert.notEqual(
    instantKey({ kind: 'anime', malId: '1', target: 2 }),
    instantKey({ kind: 'anime', malId: '1', target: 3 }),
  );
});

test('a remembered episode is returned without another lookup', () => {
  const options = { kind: 'anime', malId: 'instant-test', target: 7, preferLang: 'ar' };
  const data = { media: { kind: 'video', url: 'https://cdn.example/ep7.m3u8', type: 'hls' } };
  rememberInstantSource(options, data);
  assert.equal(getInstantSource(options)?.media?.url, data.media.url);
});

test('results without playable media are not cached', () => {
  const options = { kind: 'manga', malId: 'instant-test-empty', target: 1 };
  rememberInstantSource(options, { chapters: [] });
  assert.equal(getInstantSource(options), null);
});
