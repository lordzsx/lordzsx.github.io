import { cp, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { seoFiles } from './seo-pages.mjs'
import { newsAlertsScript } from './news-alerts-script.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const distAssets = path.join(dist, 'assets')
const distIndex = path.join(dist, 'index.source.html')
const publishedAssets = path.join(root, 'assets')

// Old hashed chunks are intentionally kept. A tab that loaded the previous
// index still lazy-imports those chunk names after a deploy; deleting them
// turns a normal update into "Failed to fetch dynamically imported module".
await mkdir(publishedAssets, { recursive: true })
await cp(distAssets, publishedAssets, { recursive: true, force: true })
// index.html, 404.html, one file per public page, robots.txt and sitemap.xml.
for (const [name, content] of Object.entries(seoFiles(await readFile(distIndex, 'utf8')))) {
  await writeFile(path.join(dist, name), content)
  await writeFile(path.join(root, name), content)
}
await copyFile(path.join(root, 'firebase-messaging-sw.js'), path.join(dist, 'firebase-messaging-sw.js'))
await writeFile(path.join(root, 'news-alerts.js'), await newsAlertsScript(root))
await copyFile(path.join(root, 'news-alerts.js'), path.join(dist, 'news-alerts.js'))
await copyFile(path.join(root, 'sw.js'), path.join(dist, 'sw.js'))
await copyFile(path.join(root, 'manifest.json'), path.join(dist, 'manifest.json'))
for (const file of [
  'my-zord-logo.jpg', 'my-zord-logo-160.jpg',
  'favicon-v2.png', 'apple-touch-icon-v3.png',
  'icon-192-v3.png', 'icon-512-v3.png',
  'icon-maskable-192-v3.png', 'icon-maskable-512-v3.png',
]) {
  await copyFile(path.join(root, file), path.join(dist, file)).catch(() => {})
}

await writeFile(path.join(dist, '.nojekyll'), '')

await copyFile(path.join(dist, 'version.json'), path.join(root, 'version.json'))
await writeFile(path.join(root, '.nojekyll'), '')
