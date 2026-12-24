import test from 'node:test';
import assert from 'node:assert/strict';
import { bookPercent, decodeText, isHeading, paragraphsOf, placeAtPercent, resolvePath, splitChapters, textDirection } from './novels/text.js';

test('headings are chapter names, not sentences that start like one', () => {
  for (const line of ['Chapter 12: The Gate', 'الفصل الأول', 'الفصل 12', 'Prologue', '第十二章 夜', '## Chapter 3 ##', 'مقدمة']) assert.ok(isHeading(line), line);
  for (const line of ['Chapter and verse were quoted.', 'Part of him wanted to leave.', 'فصل من حياته انتهى', '', 'مقدمةالكتاب']) assert.ok(!isHeading(line), line);
});

test('a text splits at its headings and skips a table of contents', () => {
  const text = 'Chapter 1\nChapter 2\n\nChapter 1\nHello there.\n\nChapter 2\nBye now.\n';
  const parts = splitChapters(text);
  assert.deepEqual(parts.map((p) => p.title), ['Chapter 1', 'Chapter 2']);
  assert.deepEqual(parts[1].paragraphs, ['Bye now.']);
});

test('a text without headings is cut into even parts and loses nothing', () => {
  const line = 'x'.repeat(1000);
  const parts = splitChapters(Array(50).fill(line).join('\n\n'));
  assert.ok(parts.length > 1);
  assert.equal(parts.flatMap((p) => p.paragraphs).length, 50);
});

test('fixed-width lines are joined, one-line paragraphs are kept', () => {
  const wrapped = [...Array(4).fill('a'.repeat(70)), '', ...Array(4).fill('b'.repeat(70))];
  assert.equal(paragraphsOf(wrapped).length, 2);
  assert.equal(paragraphsOf(['one', 'two', 'three']).length, 3);
});

test('old Arabic files are decoded', () => {
  // «سلام عليكم» in windows-1256
  const bytes = new Uint8Array([0xD3, 0xE1, 0xC7, 0xE3, 0x20, 0xDA, 0xE1, 0xED, 0xDF, 0xE3]);
  assert.equal(decodeText(bytes.buffer), 'سلام عليكم');
  assert.equal(decodeText(new TextEncoder().encode('\uFEFFمرحبا').buffer), 'مرحبا');
  assert.equal(textDirection('هذه رواية طويلة Overlord'), 'rtl');
});

test('links inside a book resolve against their own file', () => {
  assert.deepEqual(resolvePath('OEBPS/text/a.xhtml', '../img/b%20c.png#x'), { path: 'OEBPS/img/b c.png', anchor: 'x' });
  assert.deepEqual(resolvePath('OEBPS/a.xhtml', '#n1'), { path: 'OEBPS/a.xhtml', anchor: 'n1' });
});

test('percentages and places are inverse', () => {
  const sizes = [100, 300, 600];
  assert.equal(bookPercent(sizes, 1, 0.5), 25);
  assert.deepEqual(placeAtPercent(sizes, 25), { chapter: 1, ratio: 0.5 });
  assert.equal(bookPercent(sizes, 2, 1), 100);
  assert.deepEqual(placeAtPercent(sizes, 100), { chapter: 2, ratio: 1 });
});
