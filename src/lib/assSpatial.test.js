import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAssSpatial, activeSpatialSigns } from './assSpatial.js';

const SAMPLE = `[Script Info]
PlayResX: 1920
PlayResY: 1080

[V4+ Styles]
Format: Name, Fontname, Fontsize, Alignment
Style: Sign,Arial,72,7

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:04.00,Sign,,0,0,0,,{\\pos(300,200)\\an7}ステータス
Dialogue: 0,0:00:02.00,0:00:05.00,Sign,,0,0,0,,{\\move(1800,900,1700,800)\\an3}HP 120
Dialogue: 0,0:00:01.00,0:00:04.00,Sign,,0,0,0,,普通の会話
Dialogue: 0,0:00:01.00,0:00:04.00,Sign,,0,0,0,,{\\pos(500,500)\\p1}m 0 0 l 10 10
`;

test('parses positioned ASS signs into percentage boxes', () => {
  const signs = parseAssSpatial(SAMPLE);
  assert.equal(signs.length, 2);
  assert.equal(signs[0].original, 'ステータス');
  assert.ok(signs[0].box.x >= 0 && signs[0].box.x <= 100);
  assert.ok(signs[1].box.y >= 0 && signs[1].box.y <= 100);
});

test('ignores unpositioned dialogue and drawing commands', () => {
  const signs = parseAssSpatial(SAMPLE);
  assert.ok(!signs.some((sign) => sign.original === '普通の会話'));
  assert.ok(!signs.some((sign) => sign.original.startsWith('m ')));
});

test('returns only signs active at the requested time', () => {
  const signs = parseAssSpatial(SAMPLE);
  assert.equal(activeSpatialSigns(signs, 1.5).length, 1);
  assert.equal(activeSpatialSigns(signs, 4.5).length, 1);
  assert.equal(activeSpatialSigns(signs, 9).length, 0);
});
