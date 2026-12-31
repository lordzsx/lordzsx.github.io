import test from 'node:test';
import assert from 'node:assert/strict';
import { fromPlain, toPlain } from './chat/wire.js';

test('the plain voice comes back close to what was said', () => {
  const said = Float32Array.from({ length: 960 }, (_, i) => 0.4 * Math.sin(i * 2 * Math.PI * 300 / 48000));
  const sent = toPlain(said);
  assert.equal(sent.length, 320); // one byte for three samples
  const heard = fromPlain(sent);
  assert.equal(heard.length, 960);
  let off = 0; for (let i = 6; i < 950; i += 1) off = Math.max(off, Math.abs(heard[i + 1] - said[i]));
  assert.ok(off < 0.03, String(off));
  assert.ok(fromPlain(toPlain(new Float32Array(960))).every((x) => Math.abs(x) < 0.001));
});
