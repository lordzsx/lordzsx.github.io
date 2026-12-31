import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ABOUT_REVIEWED, BRAND } from './brand.js';
import { APP_VERSION } from './releaseNotes.js';
import { SEO_PAGES } from './seo.js';

const read = (name) => fs.readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8');

test('the About text was reviewed for this release', () => {
  assert.equal(ABOUT_REVIEWED, APP_VERSION.split('.').slice(0, 2).join('.'),
    'New feature release: update the intro and features in src/lib/brand.js if needed, then set ABOUT_REVIEWED');
});

test('the same description is used everywhere', () => {
  const home = SEO_PAGES[0];
  assert.ok(home.title.includes(BRAND.ar.tagline));
  const shell = read('index.source.html');
  assert.ok(shell.includes(`<title>${home.title}</title>`));
  assert.ok(shell.includes(`<meta name="description" content="${home.description}" />`));
  assert.ok(shell.includes(`<h1>My Zord: ${BRAND.ar.tagline}</h1>`));
  assert.ok(shell.includes(BRAND.ar.intro));
  assert.ok(JSON.parse(read('manifest.json')).description.startsWith(BRAND.ar.tagline));
  assert.ok(read('llms.txt').includes(BRAND.ar.tagline));
});

test('both languages list the same features', () => {
  assert.deepEqual(BRAND.ar.features.map((f) => f[0]), BRAND.en.features.map((f) => f[0]));
});
