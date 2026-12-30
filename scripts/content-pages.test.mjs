import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { allowedArticle, allowedWork, build } from './content-pages.mjs'
import { SEO_PAGES } from '../src/lib/seo.js'
import { articleKey } from '../src/lib/whatsappFormat.js'

const work = { type: 'anime', id: 1, title: 'Cowboy <Bebop>', native: 'カウボーイ', synopsis: 'قصة </script><script>alert(1)</script>', genres: ['Action'], format: 'TV', status: 'FINISHED', image: 'javascript:alert(1)' }
const article = { headline: 'خبر "جديد"', summary: 'نص الخبر', headline_en: 'News', summary_en: 'Text', source_name: 'ANN', source_url: 'https://example.com/a', image_url: 'https://example.com/a.jpg', published_at: '2026-12-30T10:00:00+03:00', work: { malId: '1', type: 'anime' } }

test('pages link to each other, escape their text and are all in the sitemap', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-'))
  fs.mkdirSync(path.join(out, 'news'))
  fs.writeFileSync(path.join(out, 'news', 'gone.html'), 'x')
  assert.deepEqual(build([article, article], [work], out), { news: 1, works: 1 })
  const key = articleKey(article)
  assert.deepEqual(fs.readdirSync(path.join(out, 'news')), [`${key}.html`])
  const news = fs.readFileSync(path.join(out, 'news', `${key}.html`), 'utf8')
  const page = fs.readFileSync(path.join(out, 'discover/anime/1.html'), 'utf8')
  const map = fs.readFileSync(path.join(out, 'sitemap.xml'), 'utf8')
  assert.match(news, /href="\/discover\/anime\/1"/)
  assert.ok(page.includes(`href="/news/${key}"`))
  assert.doesNotMatch(page, /<script>alert|javascript:/)
  for (const html of [news, page]) {
    assert.equal(html.match(/<h1/g).length, 1)
    JSON.parse(html.match(/ld\+json">(.*?)<\/script>/)[1])
    assert.doesNotMatch(html, /\/assets\//)
  }
  for (const p of SEO_PAGES) assert.ok(map.includes(`<loc>${p.url}</loc>`), p.path)
  assert.ok(map.includes(`/news/${key}</loc>`) && map.includes('/discover/anime/1</loc>'))
})

test('what the app hides gets no page', () => {
  assert.ok(allowedWork(work) && allowedArticle(article))
  assert.equal(allowedWork({ ...work, genres: ['Hentai'] }), false)
  assert.equal(allowedWork({ ...work, type: 'manga', format: 'NOVEL' }), false)
  assert.equal(allowedWork({ ...work, synopsis: '' }), false)
  assert.equal(allowedArticle({ ...article, headline_en: 'New hentai' }), false)
})

test('the published sitemap lists every public page', () => {
  const map = fs.readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8')
  for (const p of SEO_PAGES) assert.ok(map.includes(`<loc>${p.url}</loc>`), `${p.path}: run node scripts/content-pages.mjs`)
})
