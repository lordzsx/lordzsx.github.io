import test from 'node:test';
import assert from 'node:assert/strict';
import { otherSourcesFor } from './sources.js';

test('anime playback uses the requested Anime4up source only', () => {
  assert.deepEqual(otherSourcesFor('anime').map((s) => s.key), ['anime4up']);
});

test('manga reading never enables an unauthorized third-party source', () => {
  assert.deepEqual(otherSourcesFor('manga'), []);
});
