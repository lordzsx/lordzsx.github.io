import test from 'node:test';
import assert from 'node:assert/strict';
import { artAround, boxPrint, fillBehind, findTextColumns, findTextRows, letterCells, letterColor, readSteps, readingLanguage, samePrint, toGray, uniqueRows } from './textRegions.js';

const W = 400; const H = 225;
/** A sloping background with blocky "letters" (two strokes each) drawn on it. */
function picture(letters, ink = 245) {
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) rgba.set([90 + x / 8, 80 + x / 8, 70 + x / 8, 255], (y * W + x) * 4);
  for (const [lx, ly] of letters) for (let y = 0; y < 14; y += 1) for (let x = 0; x < 14; x += 1) {
    if (y < 2 || y > 11 || (x > 5 && x < 8)) rgba.set([ink, ink, ink, 255], ((ly + y) * W + lx + x) * 4);
  }
  return rgba;
}
const row = [0, 1, 2, 3, 4].map((i) => [200 + i * 18, 100]);

test('finds a line of letters where it stands, light or dark', () => {
  for (const ink of [245, 5]) {
    const [found, ...rest] = findTextRows(toGray(picture(row, ink), W, H), W, H);
    assert.equal(rest.length, 0);
    assert.ok(Math.abs(found.cover.x0 - 200) <= 2 && Math.abs(found.cover.x1 - 286) <= 2, JSON.stringify(found.cover));
    assert.ok(Math.abs(found.cover.y0 - 100) <= 2 && Math.abs(found.cover.y1 - 114) <= 2);
  }
});

test('finds upright lines and nothing on a plain picture', () => {
  const upright = [0, 1, 2, 3, 4].map((i) => [60, 40 + i * 18]);
  const columns = findTextColumns(toGray(picture(upright), W, H), W, H);
  assert.ok(columns.some((c) => c.vertical && Math.abs(c.cover.x0 - 60) <= 2 && Math.abs(c.cover.y1 - 126) <= 2));
  assert.equal(findTextRows(toGray(picture([]), W, H), W, H).length, 0);
});

test('cuts an upright line into letters', () => {
  const ink = Array.from({ length: 60 }, (_, y) => (y % 20 < 17 && y % 20 !== 8 ? 1 : 0));
  assert.deepEqual(letterCells(ink, 17), [[0, 17], [20, 37], [40, 57]]);
});

test('reads the steps of the text model', () => {
  const letters = ['a', 'b'];
  const step = (i) => { const s = [0, 0, 0, 0]; s[i] = 1; return s; };
  assert.deepEqual(readSteps([1, 1, 0, 1, 3, 2].flatMap(step), 6, 4, letters), { text: 'aa b', sure: 1 });
});

test('keeps foreign writing and drops noise and site marks', () => {
  assert.equal(readingLanguage('若月賢一', 0.95), 'ja');
  assert.equal(readingLanguage('若月', 0.4), '');
  assert.equal(readingLanguage('Kevin Taeil Han', 0.99), 'en');
  assert.equal(readingLanguage('MyZord', 0.99), '');
  assert.equal(readingLanguage('watch on www.site.com', 0.99), '');
});

test('paints the letters out with the picture around them', () => {
  const rgba = picture(row);
  const [patch] = fillBehind(rgba, W, H, [{ x0: 197, y0: 97, x1: 289, y1: 117 }]);
  const mid = (10 * patch.w + 46) * 4;
  assert.ok(Math.abs(patch.data[mid] - (90 + 243 / 8)) < 4, String(patch.data[mid]));
  assert.equal(patch.data[mid + 3], 255);
  assert.ok(patch.data[3] < 255, 'the edge fades');
});

test('knows whether the same lettering is still on screen', () => {
  const box = { x0: 197, y0: 97, x1: 289, y1: 117 };
  const print = (rgba) => boxPrint(toGray(rgba, W, H), W, H, box);
  assert.ok(samePrint(print(picture(row)), print(picture(row, 230))) > 0.95);
  assert.ok(samePrint(print(picture(row)), print(picture([]))) < 0.5);
});

test('tells a plain bubble from artwork', () => {
  assert.equal(artAround(picture([]), W, H, { x0: 197, y0: 97, x1: 289, y1: 117 }).busy, false);
  const art = picture(Array.from({ length: 40 }, (_, i) => [180 + (i % 8) * 15, 90 + Math.floor(i / 8) * 15]));
  assert.equal(artAround(art, W, H, { x0: 187, y0: 97, x1: 289, y1: 137 }).busy, true);
});

test('an outer find gives way to the separate rows inside it', () => {
  const r = (x0, x1, grow = 0) => ({ x0, x1, y0: 50 - grow, y1: 70 + grow, sign: grow ? -1 : 1, n: 9 });
  const kept = uniqueRows([r(10, 50), r(92, 200), r(8, 202, 2)]);
  assert.deepEqual(kept.map((k) => k.x0).sort((a, b) => a - b), [10, 92]);
  assert.deepEqual(kept.find((k) => k.x0 === 92).cover, { x0: 87, y0: 48, x1: 202, y1: 72 });
  assert.deepEqual(uniqueRows([r(10, 30), r(8, 202, 2)]).map((k) => k.x0), [8]);
});

test('takes the colour of the fill, not of the outline', () => {
  const colour = (fill, line) => {
    const rgba = picture([]);
    for (const [lx, ly] of row) for (let y = 0; y < 12; y += 1) for (let x = 0; x < 8; x += 1) {
      const v = x < 2 || x > 5 || y < 2 || y > 9 ? line : fill;
      rgba.set([v, v, v, 255], ((ly + y) * W + lx + x) * 4);
    }
    return letterColor(rgba, toGray(rgba, W, H), W, { x0: 197, y0: 97, x1: 289, y1: 116 })[0];
  };
  assert.ok(colour(250, 5) > 200);
  assert.ok(colour(5, 250) < 60);
  assert.ok(letterColor(picture(row, 5), toGray(picture(row, 5), W, H), W, { x0: 197, y0: 97, x1: 289, y1: 117 })[0] < 60);
});
