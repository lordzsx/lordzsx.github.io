import { cp, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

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
await copyFile(distIndex, path.join(dist, 'index.html'))
await copyFile(distIndex, path.join(dist, '404.html'))
await copyFile(path.join(root, 'firebase-messaging-sw.js'), path.join(dist, 'firebase-messaging-sw.js'))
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

// The social network's own site: its page, worker, manifest and icons in a folder.
const social = JSON.parse(await readFile(path.join(root, 'src/social-app/brand.json'), 'utf8'))
const manifest = {
  id: `/${social.slug}/`, name: social.name, short_name: social.name, description: social.tagline.ar,
  start_url: `/${social.slug}/`, scope: `/${social.slug}/`, display: 'standalone', orientation: 'any',
  background_color: '#000000', theme_color: '#000000', dir: 'rtl', lang: 'ar', categories: ['social'],
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}
for (const place of [dist, root]) {
  const dir = path.join(place, social.slug)
  await cp(path.join(root, 'social-app'), dir, { recursive: true, force: true })
  await copyFile(path.join(dist, 'social.source.html'), path.join(dir, 'index.html'))
  await writeFile(path.join(dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2))
}
await writeFile(path.join(dist, '.nojekyll'), '')
await copyFile(distIndex, path.join(root, 'index.html'))
await copyFile(distIndex, path.join(root, '404.html'))
await copyFile(path.join(dist, 'version.json'), path.join(root, 'version.json'))
await writeFile(path.join(root, '.nojekyll'), '')
