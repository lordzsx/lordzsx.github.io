import test from 'node:test';
import assert from 'node:assert/strict';
import { safeMiniScreenUrl, miniScreenOrigin } from './miniScreen.js';

// node:test has no window; give it the minimum URL needs for relative values.
globalThis.window = { location: { href: 'https://zord.example/app', origin: 'https://zord.example' } };

test('accepts external http(s) URLs only', () => {
  assert.equal(safeMiniScreenUrl('https://example.com/watch/1'), 'https://example.com/watch/1');
  assert.equal(safeMiniScreenUrl('http://example.com/a'), 'http://example.com/a');
  assert.equal(safeMiniScreenUrl('javascript:alert(1)'), null);
  assert.equal(safeMiniScreenUrl('data:text/html,hi'), null);
  assert.equal(safeMiniScreenUrl('/local-page'), null);
});

test('extracts the iframe origin for message checks', () => {
  assert.equal(miniScreenOrigin('https://example.com/a/b'), 'https://example.com');
  assert.equal(miniScreenOrigin('not a url'), '');
});
