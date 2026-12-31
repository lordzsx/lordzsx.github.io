import test from 'node:test';
import assert from 'node:assert/strict';
import { episodeKey, episodePayload, followKeys, newestEpisodes } from '../../supabase/functions/push-check/episodes.js';

const media = (id, extra = {}) => ({ id, idMal: id + 100, title: { romaji: 'Sousou no Frieren', english: 'Frieren' }, coverImage: { extraLarge: 'https://x/c.jpg' }, tags: [], ...extra });

test('one alert per work, for its newest episode, and none for hidden works', () => {
  const found = newestEpisodes([
    { episode: 1, media: media(1) }, { episode: 2, media: media(1) },
    { episode: 5, media: media(2, { isAdult: true }) }, { episode: 5, media: media(3, { tags: [{ name: 'Yuri', rank: 80 }] }) },
    { episode: 5, media: media(4, { tags: [{ name: 'Yuri', rank: 20 }] }) }, { episode: 3, media: null },
  ]);
  assert.deepEqual(found.map(episodeKey), ['episode:1:2', 'episode:4:5']);
});

test('a work is recognised by either of its library numbers', () => {
  assert.deepEqual(followKeys({ media: media(1) }), ['anime:follow:101', 'anime:follow:al:1']);
  assert.deepEqual(followKeys({ media: media(1, { idMal: null }) }), ['anime:follow:al:1']);
});

test('the push carries the cover and opens the episode', () => {
  const p = episodePayload({ media: media(1), number: 12 }, 'ar');
  assert.deepEqual([p.title, p.body, p.image, p.tag, p.data.path], ['Frieren', 'صدرت الحلقة 12', 'https://x/c.jpg', 'anime_101_12', '/discover/anime/101?ep=12']);
  assert.equal(episodePayload({ media: media(1, { idMal: null }), number: 1 }, 'en').data.path, '/discover/anime/al/1?ep=1');
});
