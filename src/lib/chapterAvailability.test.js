import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAPTER_AVAILABILITY,
  buildFullChapterList,
  nearestReadableIndex,
  resolveContinueChapter,
} from './chapterAvailability.js';

test('keeps every numbered chapter and marks the gaps', () => {
  const { list, missing, inApp, official } = buildFullChapterList({
    chapters: [
      { chapter: '1', num: 1, pages: 18 },
      { chapter: '3', num: 3, externalUrl: 'https://example.com/ch/3' },
    ],
    maxChapter: 5,
  });
  assert.deepEqual(list.map((c) => c.num), [1, 2, 3, 4, 5]);
  assert.equal(list[0].availability, CHAPTER_AVAILABILITY.IN_APP);
  assert.equal(list[1].availability, CHAPTER_AVAILABILITY.UNAVAILABLE);
  assert.equal(list[2].availability, CHAPTER_AVAILABILITY.OFFICIAL);
  assert.equal(list[2].officialUrl, 'https://example.com/ch/3');
  assert.equal(missing, 3);
  assert.equal(inApp, 1);
  assert.equal(official, 1);
});

test('one row per number, preferring readable pages over an official link', () => {
  const { list } = buildFullChapterList({
    chapters: [
      { chapter: '12', num: 12, pages: 0, externalUrl: 'https://official/12' },
      { chapter: '12', num: 12, pages: 20, lang: 'ar' },
      { chapter: '12.5', num: 12.5, pages: 4 },
    ],
    maxChapter: 12,
    preferredLang: 'ar',
  });
  assert.equal(list.filter((c) => c.num === 12).length, 1);
  assert.equal(list.find((c) => c.num === 12).availability, CHAPTER_AVAILABILITY.IN_APP);
  assert.equal(list.find((c) => c.num === 12.5).availability, CHAPTER_AVAILABILITY.IN_APP);
});

test('continue opens the saved chapter when it exists', () => {
  const { list } = buildFullChapterList({ chapters: [{ chapter: '1202', num: 1202, externalUrl: 'https://official/1202' }], maxChapter: 1202 });
  const action = resolveContinueChapter({ chapters: list, savedNumber: 1202, savedPage: 7 });
  assert.equal(action.reason, 'saved');
  assert.equal(action.chapter.num, 1202);
  assert.equal(action.page, 7);
});

test('continue never no-ops when the saved chapter disappeared', () => {
  const { list } = buildFullChapterList({
    chapters: [
      { chapter: '1', num: 1, pages: 20 },
      { chapter: '2', num: 2, pages: 20 },
    ],
    maxChapter: 3,
  });
  const action = resolveContinueChapter({ chapters: list, savedNumber: 9 });
  assert.equal(action.reason, 'nearest');
  assert.ok(action.chapter);
  assert.equal(action.chapter.num, 2);
  assert.ok(action.index >= 0);
});

test('an empty series reports no action instead of a dead button', () => {
  const action = resolveContinueChapter({ chapters: [], savedNumber: 5 });
  assert.equal(action.chapter, null);
  assert.equal(action.reason, 'missing');
});

test('nearestReadableIndex keeps a readable chapter', () => {
  const list = [{ num: 1, pages: 20 }, { num: 2, pages: 0, gap: true }];
  assert.equal(nearestReadableIndex(list, 0), 0);
});

test('nearestReadableIndex looks forward first', () => {
  const list = [
    { num: 1, pages: 20 },
    { num: 2, pages: 0, gap: true },
    { num: 3, pages: 0, gap: true },
    { num: 4, pages: 18 },
  ];
  assert.equal(nearestReadableIndex(list, 1), 3);
  assert.equal(nearestReadableIndex(list, 2), 3);
});

test('nearestReadableIndex falls back to an earlier chapter', () => {
  const list = [{ num: 1, pages: 20 }, { num: 2, pages: 0, gap: true }];
  assert.equal(nearestReadableIndex(list, 1), 0);
});

test('nearestReadableIndex returns null when nothing opens', () => {
  assert.equal(nearestReadableIndex([{ num: 1, gap: true }], 0), null);
  assert.equal(nearestReadableIndex([], 0), null);
});

test('nearestReadableIndex accepts an official page', () => {
  assert.equal(nearestReadableIndex([{ num: 1, externalUrl: 'https://x' }], 0), 0);
});
