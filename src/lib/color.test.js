import test from 'node:test';
import assert from 'node:assert/strict';
import { accentFromHex, contrast, hexToHsl, hexToHsv, hsvToHex, logoTintMatrix, normalizeHex, readableAccent } from './color.js';

const SAMPLES = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#e8203a', '#123456', '#7f7f7f', '#ff00aa', '#0a3d62'];

test('hex input is normalised and bad input rejected', () => {
  assert.equal(normalizeHex(' #AbC '), '#aabbcc');
  assert.equal(normalizeHex('39FF14'), '#39ff14');
  for (const bad of ['', null, undefined, '#12', 'red', '#12345g', {}]) assert.equal(normalizeHex(bad), null);
});

test('colours survive the trip through the picker', () => {
  for (const hex of SAMPLES) assert.equal(hsvToHex(hexToHsv(hex)), hex);
  assert.deepEqual(hexToHsl('#0000ff'), { h: 240, s: 100, l: 50 });
});

test('every accent stays readable on dark surfaces and under its own text', () => {
  for (const hex of SAMPLES) {
    const accent = accentFromHex(hex);
    assert.ok(contrast(accent.hex, '#1f1f1f') >= 3, hex);
    assert.ok(contrast(accent.hex, accent.fg === '0 0% 0%' ? '#000000' : '#ffffff') >= 4.5, hex);
  }
});

test('a colour that is already readable is not altered', () => {
  for (const hex of ['#39ff14', '#ffffff', '#ff00aa']) assert.equal(readableAccent(hex), hex);
});

test('the logo tint sends red to the accent and keeps black and white', () => {
  const m = logoTintMatrix('57 255 20').split(' ').map(Number);
  const apply = (rgb) => [0, 5, 10].map((o) => Math.round(255 * rgb.reduce((s, c, i) => s + (c / 255) * m[o + i], 0)));
  assert.equal(m.length, 20);
  assert.deepEqual(apply([255, 0, 0]), [57, 255, 20]);
  assert.deepEqual(apply([0, 0, 0]), [0, 0, 0]);
  assert.deepEqual(apply([255, 255, 255]), [255, 255, 255]);
});
