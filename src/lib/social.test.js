import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { errorText, linkParts } from './social/format.js';
import { shareWorkWith, onShareWork } from './social/share.js';
import { pageKeyFor } from './routeMatch.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('server refusals are named in both languages, raw text never shows', () => {
  assert.match(errorText(new Error('group_full')), /50/);
  assert.match(errorText(new Error('duplicate key value violates'), 'en'), /taken/);
  assert.doesNotMatch(errorText(new Error('PGRST999 weird'), 'en'), /PGRST/);
});

test('only web addresses become links', () => {
  assert.deepEqual(linkParts('see https://a.co/x now'), [{ text: 'see ' }, { href: 'https://a.co/x' }, { text: ' now' }]);
  assert.deepEqual(linkParts('javascript:alert(1)'), [{ text: 'javascript:alert(1)' }]);
});

test('work pages share by the device until a member sheet is there', () => {
  const seen = [];
  const work = { type: 'anime', id: '1', title: 'x' };
  const outside = () => seen.push('out');
  shareWorkWith(work, outside);
  const off = onShareWork((ask) => seen.push(ask.work));
  shareWorkWith(work, outside);
  off();
  shareWorkWith(work, outside);
  assert.deepEqual(seen, ['out', work, 'out']);
});

test('the section and the network’s own site stay apart', () => {
  assert.equal(pageKeyFor('/social/chat/x'), 'Social');
  const { slug } = JSON.parse(read('../social-app/brand.json'));
  assert.ok(read('../../sw.js').includes(`\\/${slug}(`), 'My Zord’s worker must leave the other site alone');
  assert.match(read('../../social.source.html'), /data-social-app/);
});
