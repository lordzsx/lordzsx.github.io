import test from 'node:test';
import assert from 'node:assert/strict';
import { readAppLine } from './appLine.js';

const line = { v: 7, e: 'https://fcm.googleapis.com/fcm/send/abc:DEF_1-2', p: 'B'.repeat(87), a: 'a'.repeat(22), ok: true };
const hash = (o) => `#zapp=${Buffer.from(JSON.stringify(o)).toString('base64url')}`;

test("the Android app's address is read as the app writes it", () => assert.deepEqual(readAppLine(hash(line)), line));

test("the Android app's address leads only to Google's push service", () => {
  assert.equal(readAppLine(hash({ ...line, e: 'https://evil.example/fcm/send/abc' })), null);
  assert.equal(readAppLine(hash({ ...line, e: 'https://fcm.googleapis.com.evil.example/fcm/send/abc' })), null);
});

test('a broken address is no address', () => {
  assert.equal(readAppLine(hash({ ...line, p: 'short' })), null);
  assert.equal(readAppLine('#zapp=%%%'), null);
  assert.equal(readAppLine('#section'), null);
});
