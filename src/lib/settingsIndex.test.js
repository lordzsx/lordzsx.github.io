import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { foldText, indexedKeys, searchSettings } from './settingsIndex.js';

const source = readFileSync(new URL('./i18n.js', import.meta.url), 'utf8');
const [, ar, en] = source.split(/^ {2}(?:ar|en): \{$/m);
const translate = (block) => (key) => (block.match(new RegExp(`'${key.replaceAll('.', '\\.')}': '([^']*)'`)) || [])[1] ?? key;

test('every searchable setting has a name in both languages', () => {
  for (const key of indexedKeys()) {
    assert.notEqual(translate(ar)(key), key, `ar ${key}`);
    assert.notEqual(translate(en)(key), key, `en ${key}`);
  }
});

test('search finds settings by name, synonym and loose Arabic spelling', () => {
  const first = (q, block) => searchSettings(q, translate(block))[0]?.key;
  assert.equal(first('اللون الرئيسي', ar), 'settings.appearance.accentColor');
  assert.equal(first('hex', en), 'settings.appearance.accentColor');
  assert.equal(first('انميشن', ar), 'settings.appearance.motion');
  assert.equal(first('باسورد', ar), 'changePassword.title');
  assert.deepEqual(searchSettings('zzz', translate(en)), []);
  assert.equal(foldText('الإضاءةُ'), foldText('الاضاءه'));
});
