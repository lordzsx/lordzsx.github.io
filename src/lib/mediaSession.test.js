import test from 'node:test';
import assert from 'node:assert/strict';
import { coverCandidates, positionOf, sessionText } from './mediaSession.js';

test('covers keep their order, drop empties and repeats, and become absolute', () => {
  assert.deepEqual(
    coverCandidates([null, 'http://img.test/ep.jpg', '', '/p.jpg', 'https://img.test/ep.jpg', 'javascript:alert(1)'], 'https://site.test/a/'),
    ['https://img.test/ep.jpg', 'https://site.test/p.jpg'],
  );
});

test('the episode is the title and the work is under it', () => {
  assert.deepEqual(sessionText({ work: 'Work', episode: 'Episode 3', episodeTitle: 'Rain' }), { title: 'Episode 3 • Rain', artist: 'Work', album: 'My Zord' });
  assert.equal(sessionText({ work: 'Film', episode: 'Episode 1', single: true }).title, 'Film');
});

test('position is only reported when the length is known, and stays inside it', () => {
  assert.equal(positionOf({ duration: NaN, currentTime: 3 }), null);
  assert.equal(positionOf({ duration: Infinity, currentTime: 3 }), null);
  assert.deepEqual(positionOf({ duration: 10, currentTime: 12, playbackRate: 0 }), { duration: 10, position: 10, playbackRate: 1 });
});
