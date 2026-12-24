import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pageKeyFor, IDLE_ORDER } from './routeMatch.js';

test('paths resolve to the page App.jsx renders for them', () => {
  assert.equal(pageKeyFor('/settings?s=appearance'), 'Settings');
  assert.equal(pageKeyFor('/settings/'), 'Settings');
  assert.equal(pageKeyFor('/discover/anime/5114'), 'AnimeDetail');
  assert.equal(pageKeyFor('/discover/manga/md/abc'), 'ExternalWorkDetail');
  assert.equal(pageKeyFor('/discover/section/top'), 'DiscoverSectionPage');
  assert.equal(pageKeyFor('/seasons/years'), 'SeasonYearPicker');
  assert.equal(pageKeyFor('/about#help'), 'About');
  assert.equal(pageKeyFor('/'), null);
  assert.equal(pageKeyFor('/nope'), null);
});

test('every split page in App.jsx can be preloaded', () => {
  const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
  const registry = readFileSync(new URL('./routePages.js', import.meta.url), 'utf8');
  const names = [...registry.matchAll(/^ {2}(\w+): lazyPage/gm)].map((m) => m[1]);
  for (const [, path, name] of app.matchAll(/<Route path="([^"]+)" element=\{<(\w+)/g)) {
    if (!names.includes(name)) continue;
    assert.equal(pageKeyFor(path.replace(/:\w+/g, 'x')), name, path);
  }
  for (const key of IDLE_ORDER) assert.ok(names.includes(key), key);
});
