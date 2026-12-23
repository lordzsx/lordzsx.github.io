import test from 'node:test';
import assert from 'node:assert/strict';
import { restorableRoute, isColdStartEntry } from './lastRoute.js';

test('keeps ordinary routes for cold-start restore', () => {
  assert.equal(restorableRoute('/news'), '/news');
  assert.equal(restorableRoute('/discover?type=manga&q=Magic%20Emperor'), '/discover?type=manga&q=Magic%20Emperor');
});

test('never restores auth or immersive player routes', () => {
  assert.equal(restorableRoute('/login?from_url=%2F'), null);
  assert.equal(restorableRoute('/reset-password/token'), null);
  assert.equal(restorableRoute('/watch/1/2'), null);
  assert.equal(restorableRoute('/read/1/2'), null);
});

test('rejects external and malformed values', () => {
  assert.equal(restorableRoute('https://example.com'), null);
  assert.equal(restorableRoute('//evil.example'), null);
  assert.equal(restorableRoute(null), null);
});

test('only the bare entry point is eligible for last-route restore', () => {
  assert.equal(isColdStartEntry('/', ''), true);
  assert.equal(isColdStartEntry('/index.html', '?utm_source=pwa'), true);
  assert.equal(isColdStartEntry('/discover', ''), false);
  assert.equal(isColdStartEntry('/', '?q=Magic'), false);
  assert.equal(isColdStartEntry('/', '?type=manga&focus=search'), false);
});
