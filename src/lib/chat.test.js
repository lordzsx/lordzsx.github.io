import test from 'node:test';
import assert from 'node:assert/strict';
import { at, isChatId, oldAddress } from './chat/base.js';
import { mergeMessages } from './chat/format.js';
import { firstUnread, layoutDays, plainText, richParts, textDir } from './chat/rich.js';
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

const flat = (parts) => parts.map((p) => (p.parts ? `${p.kind}(${flat(p.parts)})` : p.kind === 'text' ? p.text : `${p.kind}<${p.text}>`)).join('');

test('finds links without the sentence\'s own marks', () => {
  assert.equal(flat(richParts('شاهد https://a.com/x?y=1، ثم (https://b.com).')), 'شاهد link<https://a.com/x?y=1>، ثم (link<https://b.com>).');
});

test('reads bold, struck, code and hidden parts, also inside each other', () => {
  assert.equal(flat(richParts('كانت *صادمة* و~عادية~ `a*b*`')), 'كانت bold(صادمة) و~عادية~ code<a*b*>');
  assert.equal(flat(richParts('||مات *البطل*||!')), 'spoiler(مات bold(البطل))!');
  assert.equal(flat(richParts('2*3*4 a || b || c')), '2*3*4 a || b || c');
});

test('never shows a spoiler in a list, also when the text was cut inside it', () => {
  assert.equal(plainText('النهاية ||مات البطل|| *جدا*'), 'النهاية ▒▒▒▒ جدا');
  assert.ok(!plainText(`${'ا'.repeat(95)} ||مات البطل`).includes('مات'));
});

test('knows which way a text runs', () => {
  assert.equal(textDir('Watch مرحبا'), 'ltr');
  assert.equal(textDir('https://a.com مرحبا'), 'rtl');
  assert.equal(textDir('123', 'ltr'), 'ltr');
});

const T = Date.parse('2026-12-30T12:00:00Z');
const m = (id, s, more = {}) => ({ id, sender_id: 'a', kind: 'text', body: id, created_at: new Date(T + s * 1000).toISOString(), ...more });
const pic = (id, s, more = {}) => m(id, s, { kind: 'image', body: null, media: {}, ...more });

test('puts pictures sent together in one block under the first one\'s words', () => {
  const [{ blocks }] = layoutDays([m('1', 0), pic('2', 1, { body: 'رحلة' }), pic('3', 2), pic('4', 3), pic('5', 4, { body: 'أخرى' }), pic('6', 5, { sender_id: 'b' })]);
  assert.deepEqual(blocks.map((b) => b.all.map((x) => x.id).join('')), ['1', '234', '5', '6']);
  assert.deepEqual(blocks.map((b) => b.joined), [false, true, true, false]);
  assert.deepEqual(blocks.map((b) => b.last), [false, false, true, true]);
});

test('starts again on a new day, and leaves deleted and failed pictures alone', () => {
  assert.equal(layoutDays([m('1', 0), m('2', 90000)]).length, 2);
  assert.equal(layoutDays([pic('1', 0), pic('2', 1, { deleted_at: 'x' }), pic('3', 2, { local: 'failed' })])[0].blocks.length, 3);
});

test('finds where the unread ones start', () => {
  const all = [m('1', 0, { sender_id: 'b' }), m('2', 1), m('3', 2, { sender_id: 'b' }), m('4', 3, { sender_id: 'b' })];
  assert.equal(firstUnread(all, 'a', 2), '3');
  assert.equal(firstUnread(all, 'a', 0), null);
});
