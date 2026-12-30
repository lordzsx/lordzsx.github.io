import test from 'node:test';
import assert from 'node:assert/strict';
import { frameName, saveFrame } from './frameShot.js';

test('the file name carries the work, the episode and the second', () => {
  assert.equal(frameName('Naruto: Shippuden', 119, 875.4), 'Naruto Shippuden - 119 - 14m35s.png');
  assert.equal(frameName('', null, 0), 'Zord - 0m00s.png');
});

test('nothing is saved before the video has a picture', async () => {
  assert.equal(await saveFrame(null, 'a.png'), 'notready');
  assert.equal(await saveFrame({ videoWidth: 0, readyState: 0 }, 'a.png'), 'notready');
});
