import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeSubtitle, readSubtitle } from './subtitleText.js';

const TIME = '1\n00:00:01,000 --> 00:00:03,000\n';
const encoder = (name) => {
  const map = new Map();
  for (let b = 128; b < 256; b += 1) map.set(new TextDecoder(name).decode(Uint8Array.of(b)), [b]);
  if (name === 'shift_jis') for (let a = 0x81; a < 0xa0; a += 1) for (let b = 0x40; b < 0xfd; b += 1) {
    const ch = new TextDecoder(name).decode(Uint8Array.of(a, b));
    if (ch.length === 1 && !map.has(ch)) map.set(ch, [a, b]);
  }
  return (text) => Uint8Array.from([...text].flatMap((ch) => (ch.charCodeAt(0) < 128 ? [ch.charCodeAt(0)] : map.get(ch))));
};
const ARABIC = `${TIME}مرحبا، كيف حالك اليوم؟\n`;
const JAPANESE = `${TIME}こんにちは、わたしはナルトです\n`;

test('reads UTF-8 with and without its mark', () => {
  assert.equal(decodeSubtitle(new TextEncoder().encode(ARABIC)), ARABIC);
  assert.equal(decodeSubtitle(new TextEncoder().encode(`\uFEFF${ARABIC}`)), ARABIC);
  assert.equal(decodeSubtitle(new TextEncoder().encode(TIME)), TIME);
});

test('reads old Arabic files saved as Windows-1256', () => {
  assert.equal(decodeSubtitle(encoder('windows-1256')(ARABIC)), ARABIC);
  assert.equal(decodeSubtitle(encoder('windows-1256')(`${TIME}Où étais-tu ?\n`)), `${TIME}Où étais-tu ?\n`);
});

test('reads Japanese Shift-JIS files', () => {
  assert.equal(decodeSubtitle(encoder('shift_jis')(JAPANESE)), JAPANESE);
});

test('reads UTF-16 in both orders, with and without its mark', () => {
  for (const mark of ['\uFEFF', '']) {
    const little = new Uint8Array(Buffer.from(mark + ARABIC, 'utf16le'));
    const big = new Uint8Array(Buffer.from(mark + ARABIC, 'utf16le').swap16());
    assert.equal(decodeSubtitle(little), ARABIC);
    assert.equal(decodeSubtitle(big), ARABIC);
  }
});

test('one damaged byte keeps a long UTF-8 file as UTF-8', () => {
  const bytes = new TextEncoder().encode(`${ARABIC.repeat(5)}x`);
  bytes[bytes.length - 1] = 0xff;
  assert.ok(decodeSubtitle(bytes).startsWith(ARABIC));
});

test('reads a Blob', async () => {
  assert.equal(await readSubtitle(new Blob([encoder('windows-1256')(ARABIC)])), ARABIC);
});
