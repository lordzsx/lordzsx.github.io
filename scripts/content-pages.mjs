// Writes one ready-made HTML page per news article (/news/<key>) and per work
// that has an Arabic synopsis (/discover/<type>/<id>), plus sitemap.xml.
// GitHub Pages answers any other address under these with a 404, which search
// engines skip. The news workflow runs this after every update:
//   node scripts/content-pages.mjs --works   also refreshes data/works.json
// The pages do not name the app's build files (see boot.js), so an app release
// never has to rewrite them. Output depends only on the data: no run dates.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { articleKey } from '../src/lib/whatsappFormat.js'
import { hasBlockedText, isRestrictedWork, isTextBook } from '../src/lib/contentFilter.js'
import { BRAND } from '../src/lib/brand.js'
import { SEO_PAGES, SITE_URL } from '../src/lib/seo.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const web = (u) => (/^https:\/\/[^\s"'<>]+$/.test(u || '') ? u : '')
const paragraphs = (text) => String(text || '').split(/\n+/).map((p) => p.trim()).filter(Boolean)
const shorten = (text, max) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).replace(/\s+\S*$/, '')}…`
}
const jsonLd = (data) => JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')
const PUBLISHER = { '@type': 'Organization', name: 'My Zord', logo: { '@type': 'ImageObject', url: `${SITE_URL}/icon-512-v3.png` } }

function page({ address, title, description, image, type, data, body }) {
  const url = SITE_URL + address
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="My Zord">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${esc(image || `${SITE_URL}/icon-512-v3.png`)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#000000">
<link rel="icon" type="image/png" href="/favicon-v2.png">
<link rel="apple-touch-icon" href="/apple-touch-icon-v3.png">
<link rel="manifest" href="/manifest.json">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap">
<link rel="stylesheet" href="/content.css">
<script src="/boot.js"></script>
<script type="application/ld+json">${jsonLd(data)}</script>
</head>
<body>
<div id="root">
<header class="top"><a class="logo" href="/"><img src="/my-zord-logo-160.jpg" alt="" width="40" height="40">My Zord</a><a class="btn" href="/login?from_url=${encodeURIComponent(address)}">تسجيل الدخول</a></header>
<main>
${body}
</main>
<footer><nav>${SEO_PAGES.filter((p) => ['/', '/news', '/discover', '/schedule', '/about'].includes(p.path)).map((p) => `<a href="${p.path}">${p.name.ar}</a>`).join('')}</nav>My Zord: ${BRAND.ar.tagline}</footer>
</div>
</body>
</html>
`
}

const newsPath = (a) => `/news/${articleKey(a)}`
const workPath = (w) => `/discover/${w.type}/${w.id}`
const sameWork = (a, w) => a.work && String(a.work.malId) === String(w.id) && (a.work.type === 'manga' ? 'manga' : 'anime') === w.type
const newsList = (list) => `<ul class="list">${list.map((a) => `<li><a href="${newsPath(a)}">${esc(a.headline)}</a></li>`).join('')}</ul>`
// Fixed calendar and digits, so the same article always gives the same page.
const DATE = new Intl.DateTimeFormat('ar-u-ca-gregory-nu-latn', { dateStyle: 'long', timeZone: 'Asia/Riyadh' })

export function newsPage(a, work) {
  const image = web(a.image_url)
  const source = web(a.source_url)
  const address = newsPath(a)
  return page({
    address,
    type: 'article',
    title: `${shorten(a.headline, 90)} | My Zord`,
    description: shorten(a.summary, 170),
    image,
    data: {
      '@type': 'NewsArticle',
      headline: shorten(a.headline, 110),
      ...(a.headline_en ? { alternativeHeadline: a.headline_en } : {}),
      description: shorten(a.summary, 300),
      ...(image ? { image: [image] } : {}),
      datePublished: a.published_at,
      inLanguage: 'ar',
      mainEntityOfPage: SITE_URL + address,
      author: PUBLISHER,
      publisher: PUBLISHER,
      ...(source ? { isBasedOn: source } : {}),
    },
    body: `<article>
${image ? `<img class="hero" src="${esc(image)}" alt="${esc(a.headline)}" referrerpolicy="no-referrer"${a.image_w && a.image_h ? ` width="${Number(a.image_w)}" height="${Number(a.image_h)}"` : ''}>` : ''}
<h1>${esc(a.headline)}</h1>
<p class="meta"><time datetime="${esc(a.published_at)}">${DATE.format(new Date(a.published_at))}</time> · المصدر: <bdi>${esc(a.source_name)}</bdi></p>
${paragraphs(a.summary).map((p) => `<p>${esc(p)}</p>`).join('\n')}
<div class="acts">${source ? `<a class="btn main" href="${esc(source)}" rel="noopener">اقرأ الخبر من مصدره</a>` : ''}${work ? `<a class="btn" href="${workPath(work)}">صفحة العمل: ${esc(work.title)}</a>` : ''}<a class="btn" href="/news">كل الأخبار</a></div>
${a.headline_en && a.summary_en ? `<section class="en" lang="en" dir="ltr"><h2>${esc(a.headline_en)}</h2>${paragraphs(a.summary_en).map((p) => `<p>${esc(p)}</p>`).join('')}</section>` : ''}
</article>`,
  })
}

const GENRES = { Action: 'أكشن', Adventure: 'مغامرات', Comedy: 'كوميديا', Drama: 'دراما', Ecchi: 'إيتشي', Fantasy: 'خيال', Horror: 'رعب', 'Mahou Shoujo': 'فتيات سحريات', Mecha: 'ميكا', Music: 'موسيقى', Mystery: 'غموض', Psychological: 'نفسي', Romance: 'رومانسي', 'Sci-Fi': 'خيال علمي', 'Slice of Life': 'شريحة من الحياة', Sports: 'رياضة', Supernatural: 'خارق للطبيعة', Thriller: 'إثارة' }
const FORMATS = { TV: 'مسلسل', TV_SHORT: 'مسلسل قصير', MOVIE: 'فيلم', SPECIAL: 'حلقة خاصة', OVA: 'أوفا', ONA: 'أونا', MUSIC: 'موسيقى', MANGA: 'مانجا', ONE_SHOT: 'ون شوت' }
const STATUS = { FINISHED: 'مكتمل', RELEASING: 'مستمر', NOT_YET_RELEASED: 'لم يصدر بعد', CANCELLED: 'ملغى', HIATUS: 'متوقف مؤقتاً' }
const COUNTRY = { KR: 'مانهوا', CN: 'مانها', TW: 'مانها' }

export function workPage(w, articles = []) {
  const kind = w.type === 'manga' ? (COUNTRY[w.country] && w.format === 'MANGA' ? COUNTRY[w.country] : FORMATS[w.format] || 'مانجا') : 'أنمي'
  const image = web(w.image)
  const address = workPath(w)
  const names = [...new Set([w.title, w.english, w.native].filter(Boolean))]
  const facts = [
    ['النوع', w.type === 'manga' ? kind : FORMATS[w.format] || 'أنمي'],
    ['الحالة', STATUS[w.status]],
    ['سنة الصدور', w.year],
    ['الحلقات', w.episodes],
    ['الفصول', w.chapters],
    ['الاستوديو', w.studio],
    ['التصنيفات', (w.genres || []).map((g) => GENRES[g] || g).join('، ')],
    ['أسماء أخرى', names.slice(1).join(' · ')],
  ].filter(([, v]) => v)
  return page({
    address,
    type: 'website',
    title: `${kind} ${shorten(w.title, 60)}: القصة والتفاصيل | My Zord`,
    description: shorten(`${kind} ${w.title}: ${w.synopsis}`, 170),
    image,
    data: {
      '@type': w.type === 'manga' ? 'ComicSeries' : w.format === 'MOVIE' ? 'Movie' : 'TVSeries',
      name: w.title,
      alternateName: names.slice(1),
      url: SITE_URL + address,
      ...(image ? { image } : {}),
      description: shorten(w.synopsis, 300),
      genre: w.genres || [],
      ...(w.year ? { [w.type === 'manga' ? 'startDate' : 'datePublished']: String(w.year) } : {}),
      ...(w.type === 'anime' && w.format !== 'MOVIE' && w.episodes ? { numberOfEpisodes: w.episodes } : {}),
    },
    body: `<article class="work">
${image ? `<img class="cover" src="${esc(image)}" alt="${esc(`${kind} ${w.title}`)}" width="230" height="345">` : '<span></span>'}
<div>
<h1>${kind} <bdi>${esc(w.title)}</bdi></h1>
<dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd><bdi>${esc(v)}</bdi></dd>`).join('')}</dl>
<h2>القصة</h2>
${paragraphs(w.synopsis).map((p) => `<p>${esc(p)}</p>`).join('\n')}
<div class="acts"><a class="btn main" href="/login?from_url=${encodeURIComponent(address)}">أضفه إلى مكتبتك</a>${w.anilist ? `<a class="btn" href="https://anilist.co/${w.type}/${Number(w.anilist)}" rel="noopener">بيانات العمل من AniList</a>` : ''}</div>
</div>
</article>
${articles.length ? `<section><h2>أخبار ${esc(w.title)}</h2>${newsList(articles.slice(0, 12))}</section>` : ''}`,
  })
}

export function sitemapXml(articles, works) {
  const row = (loc, priority, lastmod) => `  <url>\n    <loc>${loc}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ''}\n    <priority>${priority}</priority>\n  </url>`
  const rows = [
    ...SEO_PAGES.map((p) => row(p.url, p.path === '/' ? '1.0' : '0.8')),
    ...works.map((w) => row(SITE_URL + workPath(w), '0.6')),
    ...articles.map((a) => row(SITE_URL + newsPath(a), '0.6', new Date(a.published_at).toISOString())),
  ]
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>\n`
}

/** The same content rules as the app: nothing it hides may get a public page. */
export const allowedWork = (w) => !!w.synopsis && !!w.title && /^\d+$/.test(String(w.id)) && ['anime', 'manga'].includes(w.type)
  && !isTextBook(w) && !isRestrictedWork({ ...w, title_english: w.english })
export const allowedArticle = (a) => !!a.headline && !!a.summary && !!a.source_url && !Number.isNaN(Date.parse(a.published_at))
  && !hasBlockedText([a.headline, a.headline_en, a.summary, a.summary_en])

const QUERY = `query ($ids: [Int], $type: MediaType) { Page(perPage: 50) { media(idMal_in: $ids, type: $type) {
  id idMal isAdult format status episodes chapters countryOfOrigin startDate { year } genres tags { name }
  title { romaji english native } coverImage { extraLarge } studios(isMain: true) { nodes { name } } } } }`
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })

async function getJson(url, options) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`)
  return res.json()
}

/** Works with an Arabic synopsis in the shared cache. Finished ones are read from AniList once. */
async function refreshWorks(file, old) {
  const base = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_ANON_KEY
  const rows = []
  for (let from = 0; ; from += 1000) {
    const part = await getJson(`${base}/rest/v1/synopsis_ar?select=media_type,mal_id,text_ar&media_type=in.(anime,manga)&order=media_type,mal_id&limit=1000&offset=${from}`, { headers: { apikey: key } })
    rows.push(...part)
    if (part.length < 1000) break
  }
  const known = new Map(old.map((w) => [`${w.type}/${w.id}`, w]))
  const works = []
  for (const type of ['anime', 'manga']) {
    const mine = rows.filter((r) => r.media_type === type)
    const ask = mine.filter((r) => !['FINISHED', 'CANCELLED'].includes(known.get(`${type}/${r.mal_id}`)?.status)).map((r) => r.mal_id)
    const fresh = new Map()
    for (let i = 0; i < ask.length; i += 50) {
      try {
        const answer = await getJson('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query: QUERY, variables: { ids: ask.slice(i, i + 50), type: type.toUpperCase() } }) })
        for (const m of answer?.data?.Page?.media || []) fresh.set(m.idMal, m)
      } catch (error) { console.warn(`works ${type}: ${error.message}; keeping what is saved`) }
      await wait(2500)
    }
    for (const r of mine) {
      const m = fresh.get(r.mal_id)
      const saved = known.get(`${type}/${r.mal_id}`)
      const work = m ? {
        type, id: r.mal_id, anilist: m.id, title: m.title.romaji || m.title.english || m.title.native, english: m.title.english, native: m.title.native,
        image: m.coverImage?.extraLarge, format: m.format, status: m.status, year: m.startDate?.year, episodes: m.episodes, chapters: m.chapters,
        country: m.countryOfOrigin, studio: m.studios?.nodes?.[0]?.name, genres: m.genres || [], synopsis: r.text_ar,
      } : saved && { ...saved, synopsis: r.text_ar }
      if (!work || (m && isRestrictedWork({ ...work, isAdult: m.isAdult, tags: m.tags })) || !allowedWork(work)) continue
      works.push(JSON.parse(JSON.stringify(work, (_k, v) => v ?? undefined)))
    }
  }
  if (!works.length) return old
  fs.writeFileSync(file, `[\n${works.map((w) => JSON.stringify(w)).join(',\n')}\n]\n`)
  return works
}

function writeFolder(dir, files) {
  fs.mkdirSync(dir, { recursive: true })
  for (const name of fs.readdirSync(dir)) if (name.endsWith('.html') && !files.has(name)) fs.rmSync(path.join(dir, name))
  for (const [name, content] of files) fs.writeFileSync(path.join(dir, name), content)
}

export function build(articles, works, out = root) {
  const news = [...new Map(articles.filter(allowedArticle).map((a) => [articleKey(a), a])).values()]
  const list = works.filter(allowedWork)
  writeFolder(path.join(out, 'news'), new Map(news.map((a) => [`${articleKey(a)}.html`, newsPage(a, list.find((w) => sameWork(a, w)))])))
  for (const type of ['anime', 'manga']) {
    writeFolder(path.join(out, 'discover', type), new Map(list.filter((w) => w.type === type).map((w) => [`${w.id}.html`, workPage(w, news.filter((a) => sameWork(a, w)))])))
  }
  fs.writeFileSync(path.join(out, 'sitemap.xml'), sitemapXml(news, list))
  return { news: news.length, works: list.length }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const file = path.join(root, 'data', 'works.json')
  let works = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []
  if (process.argv.includes('--works')) works = await refreshWorks(file, works).catch((error) => { console.warn(`works not refreshed: ${error.message}`); return works })
  const { articles } = JSON.parse(fs.readFileSync(path.join(root, 'data', 'news.json'), 'utf8'))
  console.log(build(articles, works))
}
