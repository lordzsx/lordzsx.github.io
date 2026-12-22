import test from 'node:test';
import assert from 'node:assert/strict';
import { EPISODE_AVAILABILITY, buildEpisodeAvailability } from './episodeAvailability.js';

test('lists every episode and never leaves a blank row', () => {
  const { list, unavailable } = buildEpisodeAvailability({ total: 4 });
  assert.deepEqual(list.map((e) => e.n), [1, 2, 3, 4]);
  assert.equal(unavailable, 4);
  assert.ok(list.every((e) => e.state === EPISODE_AVAILABILITY.UNAVAILABLE));
});

test('licensed YouTube episodes play in-app', () => {
  const { byNumber } = buildEpisodeAvailability({
    total: 2,
    officialEpisodes: [{ n: 1, videoId: 'abc', title: 'Episode 1' }],
  });
  assert.equal(byNumber.get(1).state, EPISODE_AVAILABILITY.IN_APP);
  assert.equal(byNumber.get(1).videoId, 'abc');
  assert.equal(byNumber.get(2).state, EPISODE_AVAILABILITY.UNAVAILABLE);
});

test('official platform links are offered for every episode as a safe fallback', () => {
  const { byNumber, official } = buildEpisodeAvailability({
    total: 3,
    platformEpisodes: { 1: { url: 'https://crunchyroll.com/watch/1', site: 'Crunchyroll' } },
    platformLinks: [{ url: 'https://crunchyroll.com/series/x', site: 'Crunchyroll' }],
  });
  assert.equal(official, 3);
  assert.equal(byNumber.get(1).officialUrl, 'https://crunchyroll.com/watch/1');
  assert.equal(byNumber.get(2).officialUrl, 'https://crunchyroll.com/series/x');
  assert.equal(byNumber.get(2).officialLabel, 'Crunchyroll');
});

test('an in-app source wins over a platform link', () => {
  const { byNumber } = buildEpisodeAvailability({
    total: 1,
    officialEpisodes: [{ n: 1, videoId: 'abc' }],
    platformEpisodes: { 1: { url: 'https://crunchyroll.com/watch/1' } },
  });
  assert.equal(byNumber.get(1).state, EPISODE_AVAILABILITY.IN_APP);
  assert.equal(byNumber.get(1).officialUrl, null);
});

test('in-app fallback marks episodes without an official page as playable attempts', () => {
  const { byNumber, unavailable } = buildEpisodeAvailability({
    total: 2,
    platformEpisodes: { 1: { url: 'https://crunchyroll.com/watch/1' } },
    inAppFallback: true,
  });
  assert.equal(byNumber.get(1).state, EPISODE_AVAILABILITY.OFFICIAL);
  assert.equal(byNumber.get(2).state, EPISODE_AVAILABILITY.IN_APP);
  assert.equal(unavailable, 0);
});
