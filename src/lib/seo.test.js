import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SEO_PAGES, seoFor } from './seo.js';
import { pageKeyFor } from './routeMatch.js';
import { seoFiles } from '../../scripts/seo-pages.mjs';

const files = seoFiles(fs.readFileSync(new URL('../../index.source.html', import.meta.url), 'utf8'));
const pick = (html, re) => (html.match(re) || [])[1];

test('every public page exists in the app and has its own text', () => {
  for (const p of SEO_PAGES) {
    if (p.path !== '/') assert.ok(pageKeyFor(p.path), p.path);
    assert.ok(p.title.startsWith('My Zord'), p.title);
    // One language: mixed Arabic and English looks broken in search results.
    assert.ok(/[\u0600-\u06ff]/.test(p.description) && !/[a-z]/i.test(p.description), p.path);
    assert.ok(!/[a-z]/i.test(p.title.replace('My Zord', '').replace('Chrono Drop', '')), p.title);
  }
  for (const key of ['title', 'description']) assert.equal(new Set(SEO_PAGES.map((p) => p[key])).size, SEO_PAGES.length);
});

test('published pages carry matching tags; site data stays on the home page', () => {
  for (const p of SEO_PAGES) {
    const html = files[p.path === '/' ? 'index.html' : `${p.path.slice(1)}.html`];
    assert.equal(pick(html, /<link rel="canonical" href="([^"]+)"/), p.url);
    assert.equal(pick(html, /property="og:url" content="([^"]+)"/), p.url);
    assert.match(html, /<meta name="robots" content="index, follow"/);
    assert.equal(html.includes('application/ld+json'), p.path === '/');
  }
  const data = JSON.parse(pick(files['index.html'], /<script type="application\/ld\+json">([\s\S]*?)<\/script>/));
  const site = data;
  assert.equal(files['index.html'].match(/"@type": "WebSite"/g).length, 1);
  assert.equal(site['@type'], 'WebSite');
  assert.equal(site.name, 'My Zord');
  assert.equal(site.url, 'https://lordzsx.github.io/');
  assert.match(files['index.html'], /google-site-verification" content="[\w-]{20,}"/);
  assert.match(files['404.html'], /noindex/);
  assert.doesNotMatch(files['404.html'], /rel="canonical"/);
});

test('private pages and single works are not public pages', () => {
  assert.equal(seoFor('/news/')?.path, '/news');
  for (const p of ['/library', '/settings', '/login', '/discover/anime/1']) assert.equal(seoFor(p), null);
});
