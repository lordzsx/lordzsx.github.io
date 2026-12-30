import test from 'node:test';
import assert from 'node:assert/strict';
import { findLibraryEntry, libraryKey } from './libraryKey.js';

test('a work has one key however a list spells its id', () => {
  for (const id of [5114, '5114', 'mal:5114', 'mal_5114']) assert.equal(libraryKey('anime', id), 'anime:5114');
  assert.equal(libraryKey('manhwa', 'mal:7'), 'manga:7');
  assert.equal(libraryKey('manga', 'al:7'), 'manga:al:7');
  assert.equal(libraryKey('anime', null), '');
});

test('a card finds its library entry by any id it carries', () => {
  const index = new Map([['anime:5114', 'a'], ['manga:al:9', 'b'], ['manga:md:x', 'c'], ['manga:2', 'd']]);
  assert.equal(findLibraryEntry(index, 'anime', 'mal:5114'), 'a');
  assert.equal(findLibraryEntry(index, 'manga', 'mal:3', { aniListId: 9 }), 'b');
  assert.equal(findLibraryEntry(index, 'manga', 3, { mangaDexId: 'x' }), 'c');
  assert.equal(findLibraryEntry(index, 'manga', 'md:y', { mal_id: 2 }), 'd');
});

test('anime and manga that share a number are not mixed up', () => {
  const index = new Map([['anime:1', 'a']]);
  assert.equal(findLibraryEntry(index, 'manga', 1, { mal_id: 1 }), null);
  assert.equal(findLibraryEntry(index, 'anime', null, {}), null);
});
