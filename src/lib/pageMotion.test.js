import test from 'node:test';
import assert from 'node:assert/strict';
import { isWorkPage, motionFor, pageFamily } from './pageMotion.js';

test('going deeper turns the page, going back turns it away', () => {
  assert.equal(motionFor('/', '/discover/anime/5', 'PUSH'), 'open');
  assert.equal(motionFor('/discover/anime/5', '/', 'POP', -1), 'back');
  assert.equal(motionFor('/', '/discover/anime/5', 'POP', 1), 'open');
});

test('main pages move along the order of the bar', () => {
  assert.equal(motionFor('/library', '/schedule', 'PUSH'), 'next');
  assert.equal(motionFor('/seasons', '/', 'PUSH'), 'prev');
});

test('filters, tabs and redirects do not animate', () => {
  assert.equal(motionFor('/library', '/library', 'PUSH'), null);
  assert.equal(motionFor('/', '/library', 'REPLACE'), null);
});

test('only pages of one work receive its cover', () => {
  assert.ok(isWorkPage('/discover/anime/5'));
  assert.ok(isWorkPage('/discover/manga/al/5'));
  assert.ok(isWorkPage('/movies/5'));
  assert.ok(!isWorkPage('/movies'));
  assert.ok(!isWorkPage('/discover/section/trending'));
});

test('each kind of page has its own way of arriving', () => {
  const expected = {
    '/discover/anime/5': 'work', '/movies/5': 'work', '/character/9': 'work', '/watch/5/1': 'screen', '/read/5/1': 'book',
    '/chat': 'chat', '/chat/ab': 'chat', '/search': 'search', '/news': 'paper', '/news/x': 'paper', '/week': 'paper',
    '/recap': 'stage', '/settings': 'panel', '/profile': 'panel', '/favorites': 'list', '/discover': 'list', '/discover/section/trending': 'list', '/movies': 'list',
  };
  for (const [path, family] of Object.entries(expected)) assert.equal(pageFamily(path), family, path);
});
