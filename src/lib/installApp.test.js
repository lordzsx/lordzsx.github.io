import test from 'node:test';
import assert from 'node:assert/strict';
import { platformOf } from './installApp.js';

test('tells the kinds of device apart', () => {
  assert.equal(platformOf('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130 Mobile'), 'android');
  assert.equal(platformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5), 'ios');
  assert.equal(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 5), 'ios');
  assert.equal(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 0), 'computer');
  assert.equal(platformOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/130'), 'computer');
});
