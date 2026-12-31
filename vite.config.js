import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import path from 'node:path'
import fs from 'node:fs'

// Every build gets a unique id. The app compares it with /version.json to
// force all users onto the newest build right after a deploy.
// ZORD_BUILD_ID rebuilds an earlier release bit for bit (used to read its stack traces).
const BUILD_ID = /^\d{10,16}$/.test(process.env.ZORD_BUILD_ID || '') ? process.env.ZORD_BUILD_ID : String(Date.now())

function versionFile() {
  let outDir = 'dist'
  return {
    name: 'zord-version-file',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir },
    closeBundle() {
      const notes = fs.readFileSync(path.resolve(__dirname, 'src/lib/releaseNotes.js'), 'utf8')
      const version = (notes.match(/APP_VERSION = '([^']+)'/) || [])[1] || '0.0.0'
      fs.writeFileSync(path.resolve(__dirname, outDir, 'version.json'), JSON.stringify({ build: BUILD_ID, version }))
    },
  }
}

// The launch screen is part of the page itself: logo, style and script are
// written into it, so it shows before anything else is downloaded.
function bootScreen() {
  const file = (name) => path.resolve(__dirname, 'src/boot', name)
  const read = (name) => fs.readFileSync(file(name), 'utf8')
  return {
    name: 'zord-boot-screen',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const logo = `data:image/webp;base64,${fs.readFileSync(file('logo.webp')).toString('base64')}`
        const css = read('boot.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, ' ').trim().replace('__LOGO__', logo)
        const js = read('boot.js').replace(/^\s*\/\/.*$/gm, '').replace(/\n\s*/g, '\n').trim()
        if (!html.includes('<!-- zord:boot -->')) throw new Error('index.source.html lost its <!-- zord:boot --> mark')
        return html.replace('<!-- zord:boot -->', () => read('boot.html').replace('__CSS__', () => css).replace('__JS__', () => js))
      },
    },
  }
}

export default defineConfig(({ command, mode }) => {
  // A production build must never ship the local dev proxy as the backend URL:
  // that silently breaks login for every user ("could not reach the server").
  if (command === 'build') {
    const env = loadEnv(mode, __dirname, '');
    const supabaseUrl = process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL || '';
    if (!supabaseUrl || supabaseUrl.includes('prod-runtime.all-hands.dev')) {
      throw new Error('Refusing to build: VITE_SUPABASE_URL points at the local dev proxy. Run `npm run build:prod`.');
    }
  }
  return {
  logLevel: 'error',
  plugins: [react(), versionFile(), bootScreen()],
  define: { __APP_BUILD__: JSON.stringify(BUILD_ID) },
  server: { allowedHosts: ['.prod-runtime.all-hands.dev', 'localhost'] },
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  worker: {
    format: 'es',
    // The text reader's engine (15 MB) comes compressed from the CDN named in
    // ocr.worker.js, so the copy the bundler makes is not published.
    plugins: () => [{
      name: 'zord-no-engine-copy',
      generateBundle(_options, bundle) {
        for (const file of Object.keys(bundle)) if (file.endsWith('.wasm')) delete bundle[file];
      },
    }],
  },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: { input: path.resolve(__dirname, 'index.source.html') },
  },
  };
})
