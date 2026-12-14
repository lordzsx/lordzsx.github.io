import { cp, copyFile, mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const distAssets = path.join(dist, 'assets')
const distIndex = path.join(dist, 'index.source.html')
const publishedAssets = path.join(root, 'assets')

const builtAssets = await readdir(distAssets)
const builtAssetNames = new Set(builtAssets)
const currentAssets = await readdir(publishedAssets, { withFileTypes: true })

for (const asset of currentAssets) {
  if (
    asset.isFile() &&
    /\.(?:js|css)$/.test(asset.name) &&
    /^[\w.-]+-[\w-]{8}\.(?:js|css)$/.test(asset.name) &&
    !builtAssetNames.has(asset.name)
  ) {
    await rm(path.join(publishedAssets, asset.name))
  }
}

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
await writeFile(path.join(dist, '.nojekyll'), '')
await copyFile(distIndex, path.join(root, 'index.html'))
await copyFile(distIndex, path.join(root, '404.html'))
await copyFile(path.join(dist, 'version.json'), path.join(root, 'version.json'))
await writeFile(path.join(root, '.nojekyll'), '')
