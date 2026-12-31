import test from 'node:test';
import assert from 'node:assert/strict';
import { at, isChatId, oldAddress } from './chat/base.js';
import { mergeMessages } from './chat/format.js';
import { settled, sortLinks, standing } from './chat/links.js';
import { allReady, inviteLink, leaderOf, newer, place, readInvite, steer } from './chat/partySync.js';
import { toWorks } from './chat/works.js';
import { getLayout } from './pageLayouts.js';
import { parentOf } from './backStack.js';

const ID = '3f2b8c1a-0d4e-4a6b-9c7d-1e2f3a4b5c6d';

test('the old section leads to the new chat pages', () => {
  assert.equal(oldAddress(`/social/chat/${ID}`, '?call=1&answer=1'), `/chat/${ID}?call=1&answer=1`);
  assert.equal(oldAddress('/social/u/sara'), '/chat/u/sara');
  assert.equal(oldAddress('/social/alerts'), '/chat/people');
  assert.equal(oldAddress('/social/feed'), at());
  assert.equal(oldAddress('/social'), at());
});

test('one conversation fills the screen, the lists keep the bars', () => {
  assert.ok(isChatId(ID));
  assert.ok(!isChatId('people'));
  assert.equal(getLayout(`/chat/${ID}`).isFullscreen, true);
  assert.equal(getLayout('/chat').showBottomNavigation, true);
  assert.equal(getLayout('/chat/people').showGlobalHeader, true);
  assert.equal(parentOf(`/chat/${ID}`), '/chat');
});

test('two one-way links read as one state', () => {
  assert.equal(standing({ out: 'accepted', back: 'accepted' }), 'friend');
  assert.equal(standing({ out: 'pending' }), 'asked');
  assert.equal(standing({ back: 'pending' }), 'asks');
  assert.equal(standing(), 'none');
  assert.ok(settled({ out: 'pending', back: 'pending' }));
  assert.ok(!settled({ out: null, back: 'pending' }));
  assert.deepEqual(sortLinks([{ person: 1, out: 'accepted', back: 'accepted' }, { person: 2, back: 'pending' }]), { friends: [1], asked: [], asks: [2] });
});

test('two changes made at once settle the same way everywhere', () => {
  const a = { rev: 4, by: 'a' }; const b = { rev: 4, by: 'b' };
  assert.ok(newer(b, a));
  assert.ok(!newer(a, b));
  assert.ok(newer({ rev: 5, by: 'a' }, b));
  assert.equal(leaderOf(['c', 'a', 'b']), 'a');
});

test('small gaps close quietly, wide ones jump', () => {
  assert.equal(place({ playing: true, rate: 1.5 }, { pos: 10, t: 1000 }, 3000), 13);
  assert.equal(place({ playing: false }, { pos: 10, t: 1000 }, 3000), 10);
  assert.deepEqual(steer({ at: 20, want: 10, playing: true }), { seek: 10, rate: 1 });
  assert.deepEqual(steer({ at: 10.01, want: 10, playing: true }), { seek: null, rate: 1 });
  assert.ok(steer({ at: 10.1, want: 10, playing: true }).rate < 1);
  assert.ok(steer({ at: 9.9, want: 10, playing: true }).rate > 1);
  assert.equal(steer({ at: 10.5, want: 10, playing: false }).seek, 10);
});

test('the start waits only for players it can steer', () => {
  assert.ok(allReady([{ ready: true, key: '1:2' }, { blind: true }], '1:2'));
  assert.ok(!allReady([{ ready: true, key: '1:1' }], '1:2'));
});

test('an invitation is read from its own link and nothing else', () => {
  const link = inviteLink({ chat: ID, work: '21', ep: 5 });
  assert.deepEqual(readInvite(`One Piece\n${link}`), { work: '21', ep: 5, chat: ID, title: 'One Piece' });
  assert.equal(readInvite(link.replace('lordzsx', 'other')), null);
  assert.equal(readInvite('hello'), null);
});

test('search keeps only titles the site can open', () => {
  const [only, ...rest] = toWorks([{ idMal: null, title: { romaji: 'x' } }, { idMal: 5, title: { english: 'Y' }, format: 'MOVIE' }]);
  assert.equal(rest.length, 0);
  assert.deepEqual([only.work, only.title, only.film], ['5', 'Y', true]);
});

test('the saved message replaces the one being sent', () => {
  const now = mergeMessages([{ id: 'a', created_at: '2', local: 'sending' }], [{ id: 'a', created_at: '2' }, { id: 'b', created_at: '1' }]);
  assert.deepEqual(now.map((m) => [m.id, m.local]), [['b', undefined], ['a', undefined]]);
});
