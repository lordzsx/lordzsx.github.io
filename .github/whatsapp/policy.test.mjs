import test from 'node:test';
import assert from 'node:assert/strict';
import { choosePosts, cleanPhone, isManager, publicStatus, runnerClaimsOk } from '../../supabase/functions/whatsapp/policy.js';

const now = Date.parse('2026-12-24T12:00:00Z');
const ago = (min) => new Date(now - min * 60_000).toISOString();
const news = (id, min, priority = 1, more = {}) => ({ id, kind: 'news', created_at: ago(min), priority, attempts: 0, ...more });
const ids = (list) => list.map((p) => p.id);

test('one news post at a time: the most important, then the newest', () => {
  assert.deepEqual(ids(choosePosts([news('a', 10), news('b', 50, 3), news('c', 20, 3)], [], now)), ['c']);
});

test('news waits an hour between posts and stops at ten a day', () => {
  assert.deepEqual(choosePosts([news('a', 10)], [ago(30)], now), []);
  assert.deepEqual(ids(choosePosts([news('a', 10)], [ago(61)], now)), ['a']);
  assert.deepEqual(choosePosts([news('a', 10)], Array.from({ length: 10 }, (_, i) => ago(70 + i * 60)), now), []);
});

test('announcements ignore the news limits and go first', () => {
  const say = { id: 'x', kind: 'announcement', created_at: ago(1), priority: 1, attempts: 0 };
  assert.deepEqual(ids(choosePosts([news('a', 10), say], [], now)), ['x', 'a']);
  assert.deepEqual(ids(choosePosts([news('a', 10), say], [ago(5)], now)), ['x']);
});

test('old, sent and repeatedly failing posts are left alone', () => {
  assert.deepEqual(choosePosts([news('a', 13 * 60), news('b', 5, 1, { attempts: 3 }), news('c', 5, 1, { sent_at: ago(2) })], [], now), []);
});

test('specials share the pace of news, and expire', () => {
  const special = (id, min, more) => news(id, min, 5, { kind: 'special', ...more });
  assert.deepEqual(ids(choosePosts([news('a', 10, 3), special('s', 20 * 60)], [], now)), ['s']);
  assert.deepEqual(choosePosts([special('s', 10)], [ago(30)], now), []);
  assert.deepEqual(choosePosts([special('s', 10, { expires_at: ago(1) })], [], now), []);
  assert.deepEqual(choosePosts([special('s', 49 * 60)], [], now), []);
});

test('phone numbers are cleaned, bad ones refused', () => {
  assert.equal(cleanPhone('+966 50 000 0000'), '966500000000');
  assert.equal(cleanPhone('0500000000'), '966500000000');
  assert.equal(cleanPhone('00٩٦٦٥٠٠٠٠٠٠٠٠'), '966500000000');
  assert.equal(cleanPhone('12345'), '');
  assert.equal(cleanPhone(null), '');
});

test('only this workflow on main may act as the runner', () => {
  const ok = { repository: 'a/b', ref: 'refs/heads/main', workflow_ref: 'a/b/.github/workflows/w.yml@refs/heads/main', event_name: 'workflow_dispatch' };
  assert.equal(runnerClaimsOk(ok, 'a/b', 'w.yml'), true);
  for (const bad of [{ repository: 'x/b' }, { ref: 'refs/heads/dev' }, { event_name: 'pull_request' }, { workflow_ref: 'a/b/.github/workflows/z.yml@refs/heads/main' }]) {
    assert.equal(runnerClaimsOk({ ...ok, ...bad }, 'a/b', 'w.yml'), false);
  }
  assert.equal(isManager({ role: 'user' }), false);
  assert.equal(isManager({ role: 'admin', admin_role: 'admin' }), true);
  assert.equal(isManager({ role: 'admin', admin_role: 'admin', suspended: true }), false);
});

test('the panel never receives secrets, and a dead run stops waiting', () => {
  const link = { status: 'code', pairing_code: 'ABCD1234', phone: '966500000000', session: 'secret', requested_at: ago(2) };
  const seen = publicStatus(link, {}, now);
  assert.equal(seen.code, 'ABCD1234');
  assert.doesNotMatch(JSON.stringify(seen), /secret|966500000000/);
  assert.equal(publicStatus({ ...link, requested_at: ago(20) }, {}, now).status, 'failed');
});
