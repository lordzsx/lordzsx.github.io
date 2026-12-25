import test from 'node:test';
import assert from 'node:assert/strict';
import { extractVnxServers, extractVnxStream, resolveAnime4upStream, vnxEpisodeUrls } from './anime4up.js';

test('builds the server-rendered VnxPlayer routes from a MAL id and episode', () => {
  assert.deepEqual(vnxEpisodeUrls('21', 1180), [
    'https://animee4up.com/Anime4up-S2/mal/21/1180/sub/',
    'https://animee4up.com/Anime4up-S2/mal/21/1180/',
    'https://animee4up.com/Anime4up-S4/mal/21/1180/sub/',
    'https://animee4up.com/Anime4up-S1/mal/21/1180/sub/',
    'https://anime4up.com/Anime4up-S2/mal/21/1180/sub/',
    'https://anime4up.com/Anime4up-S2/mal/21/1180/',
    'https://anime4up.com/Anime4up-S4/mal/21/1180/sub/',
    'https://anime4up.com/Anime4up-S1/mal/21/1180/sub/',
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

test('parses direct and non-direct viewing servers from a VnxPlayer page', () => {
  const html = `<script>
    const currentServerKey = "megaplay-sub";
    const serverChoices = [
      {"key":"zoko-sub","provider":"zoko","language":"sub","label":"سيرفر المشاهدة الأول ( 1 )","providerText":"Anime4up-S1","watch_url":"https://w1.anime4up.rest/Anime4up-S1/mal/21/7/sub/"},
      {"key":"megaplay-sub","provider":"megaplay","language":"sub","label":"سيرفر المشاهدة الثاني ( 2 )","providerText":"Anime4up-S2","watch_url":"https://w1.anime4up.rest/Anime4up-S2/mal/21/7/sub/"}
    ];
  </script>`;
  const parsed = extractVnxServers(html);
  assert.equal(parsed.currentKey, 'megaplay-sub');
  assert.equal(parsed.servers.length, 2);
  assert.equal(parsed.servers[0].provider, 'zoko');
  assert.equal(parsed.servers[1].watchUrl, 'https://w1.anime4up.rest/Anime4up-S2/mal/21/7/sub/');
});

test('returns every directly playable server for the player switcher', async () => {
  const page = `<script>
    let streamUrl = "https://cdn.example/current.m3u8";
    const currentServerKey = "megaplay-sub";
    const serverChoices = [
      {"key":"megaplay-sub","provider":"megaplay","label":"سيرفر المشاهدة الثاني ( 2 )","providerText":"Anime4up-S2","watch_url":"https://w1.anime4up.rest/Anime4up-S2/mal/21/7/sub/"},
      {"key":"novuscloud-sub","provider":"novuscloud","label":"سيرفر المشاهدة الأول ( 1 )","providerText":"Anime4up-S4","watch_url":"https://w1.anime4up.rest/Anime4up-S4/mal/21/7/sub/"}
    ];
  </script>`;
  const media = await resolveAnime4upStream({
    malId: 21,
    episode: 7,
    fetchPage: async (url) => (
      url.includes('Anime4up-S4')
        ? '<script>let streamUrl = "https://cdn.example/backup.m3u8";</script>'
        : page
    ),
  });
  assert.equal(media.url, 'https://cdn.example/current.m3u8');
  assert.equal(media.currentServerKey, 'megaplay-sub');
  assert.equal(media.servers.length, 2);
  assert.equal(media.servers[0].shortLabel, 'سيرفر 2');
  assert.equal(media.servers[1].url, 'https://cdn.example/backup.m3u8');
  assert.equal(media.servers[1].shortLabel, 'سيرفر 4');
});

test('extracts Arabic subtitle tracks from the VnxPlayer page', async () => {
  const html = `<script>
    const tracks = [{"file":"https://animee4up.com/vnx-subtitle/abc.vtt","fallbacks":["https://animee4up.com/sub/fb.vtt"],"label":"العربية","srclang":"ar","kind":"captions","default":true}];
  </script>`;
  const { extractVnxTracks } = await import('./anime4up.js');
  const tracks = extractVnxTracks(html);
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].file, 'https://animee4up.com/vnx-subtitle/abc.vtt');
  assert.equal(tracks[0].lang, 'ar');
  assert.equal(tracks[0].label, 'العربية');
  assert.equal(tracks[0].default, true);
});

test('vnxEpisodeUrls falls back to the old domain', () => {
  const urls = vnxEpisodeUrls(64340, 12);
  assert.ok(urls.some((u) => u.startsWith('https://animee4up.com/')));
  assert.ok(urls.some((u) => u.startsWith('https://anime4up.com/')));
  assert.ok(urls.every((u) => u.includes('/64340/12/')));
});
