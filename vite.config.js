import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'node:path'
import fs from 'node:fs'

// Every build gets a unique id. The app compares it with /version.json to
// force all users onto the newest build right after a deploy.
const BUILD_ID = String(Date.now())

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

export default defineConfig({
  logLevel: 'error',
  plugins: [react(), versionFile()],
  define: { __APP_BUILD__: JSON.stringify(BUILD_ID) },
  server: { allowedHosts: ['.prod-runtime.all-hands.dev', 'localhost'] },
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: { input: { index: path.resolve(__dirname, 'index.source.html') } },
  },
})
