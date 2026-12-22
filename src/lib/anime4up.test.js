import test from 'node:test';
import assert from 'node:assert/strict';
import { extractVnxStream, resolveAnime4upStream, vnxEpisodeUrls } from './anime4up.js';

test('builds the server-rendered VnxPlayer routes from a MAL id and episode', () => {
  assert.deepEqual(vnxEpisodeUrls('21', 1180), [
    'https://animee4up.com/Anime4up-S2/mal/21/1180/sub/',
    'https://animee4up.com/Anime4up-S2/mal/21/1180/',
    'https://animee4up.com/Anime4up-S1/mal/21/1180/sub/',
  ]);
  assert.deepEqual(vnxEpisodeUrls('mal_21', '1180'), vnxEpisodeUrls(21, 1180));
  assert.deepEqual(vnxEpisodeUrls('mal:21', '1180'), vnxEpisodeUrls(21, 1180));
  assert.deepEqual(vnxEpisodeUrls('', 1), []);
  assert.deepEqual(vnxEpisodeUrls('21', 0), []);
});

test('extracts a tokenized HLS URL from a VnxPlayer page', () => {
  const html = '<script>let streamUrl = "https://cdn2.example.shop/?token=abc";</script>';
  assert.deepEqual(extractVnxStream(html, 'https://animee4up.com/Anime4up-S2/mal/21/1180/sub/'), {
    kind: 'video',
    url: 'https://cdn2.example.shop/?token=abc',
    pageUrl: 'https://animee4up.com/Anime4up-S2/mal/21/1180/sub/',
    type: 'hls',
    source: 'anime4up',
    direct: true,
  });
});

test('extracts escaped MP4 URLs and rejects subtitle/image URLs', () => {
  const html = '{"streamUrl":"https:\\/\\/cdn.example\\/episode.mp4"}';
  assert.equal(extractVnxStream(html, 'page').url, 'https://cdn.example/episode.mp4');
  assert.equal(extractVnxStream(html, 'page').type, 'mp4');
  assert.equal(extractVnxStream('<script>let streamUrl = "https://x.test/sub.vtt";</script>', 'page'), null);
  assert.equal(extractVnxStream('<script>let streamUrl = "javascript:alert(1)";</script>', 'page'), null);
});

test('tries the next mirror when a VnxPlayer page has no stream', async () => {
  const calls = [];
  const media = await resolveAnime4upStream({
    malId: '21',
    episode: 7,
    fetchPage: async (url) => {
      calls.push(url);
      return calls.length === 2 ? '<script>let streamUrl = "https://cdn.example/master.m3u8";</script>' : '<html></html>';
    },
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0], 'https://animee4up.com/Anime4up-S2/mal/21/7/sub/');
  assert.equal(media.url, 'https://cdn.example/master.m3u8');
  assert.equal(media.direct, true);
});

test('does not fetch a mirror for an unusable episode number', async () => {
  let called = false;
  const media = await resolveAnime4upStream({
    malId: '21',
    episode: 0,
    fetchPage: async () => { called = true; return ''; },
  });
  assert.equal(media, null);
  assert.equal(called, false);
});
