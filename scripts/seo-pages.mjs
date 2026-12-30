// Turns the built app shell into one HTML file per public page, plus
// robots.txt and sitemap.xml. The page texts live in src/lib/seo.js.
import { SEO_PAGES, SITE_URL } from '../src/lib/seo.js'

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function swap(html, pattern, value) {
  if (!pattern.test(html)) throw new Error(`index.source.html lost a search tag: ${pattern}`)
  return html.replace(pattern, (_all, before, after) => before + value + after)
}

const HOME_ONLY = /[ \t]*<!-- seo:home-only -->[\s\S]*?<!-- \/seo:home-only -->\r?\n?/

export function pageHtml(shell, page) {
  let html = shell
  html = swap(html, /(<title>)[^<]*(<\/title>)/, esc(page.title))
  html = swap(html, /(<meta name="description" content=")[^"]*(")/, esc(page.description))
  html = swap(html, /(<meta name="keywords" content=")[^"]*(")/, esc(page.keywords))
  html = swap(html, /(<link rel="canonical" href=")[^"]*(")/, page.url)
  html = swap(html, /(<meta property="og:title" content=")[^"]*(")/, esc(page.title))
  html = swap(html, /(<meta property="og:description" content=")[^"]*(")/, esc(page.description))
  html = swap(html, /(<meta property="og:url" content=")[^"]*(")/, page.url)
  if (page.path !== '/') {
    // The plain-text page shown without JavaScript is headed by its own title too.
    html = swap(html, /(<h1>)My Zord[^<]*(<\/h1>)/, esc(page.title))
    if (!HOME_ONLY.test(html)) throw new Error('index.source.html lost its seo:home-only block')
    html = html.replace(HOME_ONLY, '')
  }
  return html
}

/** The shell GitHub Pages serves, with status 404, for every other address. */
export function notFoundHtml(shell) {
  return swap(shell, /(<meta name="robots" content=")[^"]*(")/, 'noindex, follow')
    .replace(HOME_ONLY, '')
    .replace(/[ \t]*<link rel="canonical"[^>]*>\r?\n?/, '')
}

export const robotsTxt = () => `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`

export function sitemapXml() {
  const rows = SEO_PAGES.map((p) => `  <url>\n    <loc>${p.url}</loc>\n    <priority>${p.path === '/' ? '1.0' : '0.8'}</priority>\n  </url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>\n`
}

/** Every file to publish: name -> content. */
export function seoFiles(shell) {
  const files = { '404.html': notFoundHtml(shell), 'robots.txt': robotsTxt(), 'sitemap.xml': sitemapXml() }
  for (const page of SEO_PAGES) files[page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`] = pageHtml(shell, page)
  return files
}
