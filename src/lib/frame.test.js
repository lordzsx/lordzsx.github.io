import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeFrame, smartFrame, frameStyle, frameStorageKey, effectiveZoom,
} from './media/frame.js';

test('frame values are clamped to safe zoom and crop limits', () => {
  assert.deepEqual(normalizeFrame({ zoom: 9, y: 99 }), { zoom: 2, y: 40 });
  assert.deepEqual(normalizeFrame({ zoom: 0.1, y: -20 }), { zoom: 1, y: 0 });
  assert.deepEqual(normalizeFrame(null), { zoom: 1, y: 0 });
});

test('smart frame converts a measured header offset to a percentage', () => {
  assert.deepEqual(smartFrame({ offset: 100, height: 800, zoom: 1 }), { zoom: 1, y: 12.5 });
  assert.deepEqual(smartFrame({ height: 800, defaultCrop: 10, zoom: 1 }), { zoom: 1, y: 10 });
  assert.deepEqual(smartFrame({ offset: 1000, height: 800 }), { zoom: 1.04, y: 40 });
});

test('frame style crops the top and scales without leaving a bottom gap', () => {
  assert.equal(effectiveZoom({ zoom: 1.04, y: 12 }), 1 / 0.88);
  assert.deepEqual(frameStyle({ zoom: 1.14, y: 12 }), {
    top: '0',
    left: '0',
    width: '100%',
    height: '100%',
    transform: 'translateY(-13.68%) scale(1.14)',
    transformOrigin: 'center top',
  });
});

test('frame storage is scoped to the source host', () => {
  assert.equal(frameStorageKey('https://Anime4up.com/watch/1'), 'zord_frame_v2:anime4up.com');
  assert.equal(frameStorageKey('not a url'), 'zord_frame_v2:unknown');
});
