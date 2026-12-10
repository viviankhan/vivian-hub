import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

// DUET is a second app in this repository. It is built after Bloom, into dist/duet,
// so GitHub Pages serves it at /<repo>/duet/ next to Bloom without touching Bloom's files.
const BUILD_ID = new Date().toISOString().replace(/\.\d+Z$/, 'Z')
const REPO = (process.env.GITHUB_REPOSITORY || '').split('/')[1]
const BASE = `/${REPO || 'bloom'}/duet/`
const OUT = resolve(__dirname, '../dist/duet')

// Writes the build id and the list of built files into DUET's service worker, so the app
// shell opens with no network and a new deploy replaces the old cache.
function stampServiceWorker() {
  return {
    name: 'duet-stamp-service-worker',
    apply: 'build',
    closeBundle() {
      const path = resolve(OUT, 'sw.js')
      const assetsDir = resolve(OUT, 'assets')
      const assets = existsSync(assetsDir)
        ? readdirSync(assetsDir).filter(f => !f.endsWith('.map')).map(f => 'assets/' + f)
        : []
      try {
        const src = readFileSync(path, 'utf8')
          .replaceAll('__BUILD_ID__', BUILD_ID)
          .replace("['__PRECACHE__']", JSON.stringify(assets))
        writeFileSync(path, src)
      } catch { /* no sw.js in the output: nothing to stamp */ }
    },
  }
}

export default defineConfig({
  root: __dirname,
  envDir: resolve(__dirname, '..'),
  plugins: [react(), stampServiceWorker()],
  base: BASE,
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  build: { outDir: OUT, emptyOutDir: true },
})
