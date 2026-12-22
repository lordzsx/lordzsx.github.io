import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeKey, keyLabel, DEFAULT_SHORTCUTS, SHORTCUT_ACTIONS } from './playerShortcuts.js';

test('normalizes keyboard keys for storage and matching', () => {
  assert.equal(normalizeKey(' '), 'Space');
  assert.equal(normalizeKey('K'), 'k');
  assert.equal(normalizeKey('ArrowLeft'), 'ArrowLeft');
  assert.equal(normalizeKey({ key: 'Esc' }), 'Escape');
});

test('renders readable keycaps', () => {
  assert.equal(keyLabel('Space'), 'Space');
  assert.equal(keyLabel('ArrowRight'), '→');
  assert.equal(keyLabel('k'), 'K');
});

test('every player action has a default binding', () => {
  for (const action of SHORTCUT_ACTIONS) {
    assert.ok(Array.isArray(DEFAULT_SHORTCUTS[action.id]), action.id);
    assert.ok(DEFAULT_SHORTCUTS[action.id].length > 0, action.id);
  }
});
