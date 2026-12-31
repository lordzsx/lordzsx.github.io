import test from 'node:test';
import assert from 'node:assert/strict';
import { splitLayout, splitMode } from './splitView.js';

test('a phone held upright keeps the whole 16:9 picture above the panel', () => {
  assert.deepEqual(splitLayout({ w: 390, h: 844 }), { row: false, dock: 0, picture: 219 });
});

test('the keyboard never leaves the picture more than half of what is visible', () => {
  assert.equal(splitLayout({ w: 390, h: 844 }, 400).picture, 200);
});

test('a phone on its side and a computer split side by side', () => {
  assert.equal(splitLayout({ w: 844, h: 390 }).row, true);
  assert.equal(splitLayout({ w: 844, h: 390 }).dock, 321);
  assert.equal(splitLayout({ w: 1600, h: 900 }).dock, 390);
  assert.ok(splitLayout({ w: 568, h: 320 }).dock <= 284);
});

test('a small player in a page grows to the screen and stays there until the panel closes', () => {
  const small = { w: 376, h: 280 };
  const screen = { w: 1280, h: 800 };
  assert.equal(splitMode('', { open: true, inline: true, box: small }), 'expanded');
  assert.equal(splitMode('expanded', { open: true, inline: true, box: screen }), 'expanded');
  assert.equal(splitMode('expanded', { open: false, inline: true, box: screen }), '');
});

test('a wide player in a page splits in its own place, and a full screen one stays full', () => {
  assert.equal(splitMode('', { open: true, inline: true, box: { w: 1100, h: 620 } }), 'beside');
  assert.equal(splitMode('beside', { open: true, inline: true, box: { w: 700, h: 400 } }), 'expanded');
  assert.equal(splitMode('', { open: true, inline: false, box: { w: 390, h: 844 } }), 'full');
});
