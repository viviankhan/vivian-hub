import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'

// A build stamp baked in at build time. Shown in Settings and used to bust the
// service-worker cache, so a fresh deploy is always detectable on-device.
const BUILD_ID = new Date().toISOString().replace(/\.\d+Z$/, 'Z')

// Stamp the build id and the precache list into the copied service worker.
// public/ files aren't otherwise transformed by Vite, so this runs after the
// bundle is written and rewrites dist/sw.js in place.
//
// The precache list is the point: the worker can only serve the app offline if
// it holds the hashed JS/CSS bundles, and their filenames aren't knowable until
// the bundle exists. Reading dist/assets here is what turns "cached a shell"
// into "the app actually opens with no network".
function stampServiceWorker() {
  return {
    name: 'stamp-service-worker',
    apply: 'build',
    closeBundle() {
      const path = resolve(__dirname, 'dist/sw.js')
      const assetsDir = resolve(__dirname, 'dist/assets')
      let assets = []
      try {
        if (existsSync(assetsDir)) {
          assets = readdirSync(assetsDir)
            // Source maps are big and only ever wanted by a debugger that has a
            // network — precaching them would bloat every install for nothing.
            .filter(f => !f.endsWith('.map'))
            // pdf.js (~1.8MB) is only used when adding a paper, which needs the
            // network anyway. OCR assets likewise load only when requested.
            .filter(f => !/^(pdf|imageText-|tesseract-core|ocr$|worker\.min)/.test(f))
            .map(f => 'assets/' + f)
        }
      } catch { /* no assets dir — precache just the hand-written shell */ }
      try {
        const src = readFileSync(path, 'utf8')
          .replaceAll('__BUILD_ID__', BUILD_ID)
          .replace("['__PRECACHE__']", JSON.stringify(assets))
        writeFileSync(path, src)
      } catch { /* dist/sw.js absent — nothing to stamp */ }
    },
  }
}

// The app is served from a sub-path named after the repository. On GitHub the
// deploy workflow knows the repository's name, so the path follows a rename by
// itself; everywhere else (local dev, the tests) it is /bloom/.
const REPO = (process.env.GITHUB_REPOSITORY || '').split('/')[1]
const BASE = `/${REPO || 'bloom'}/`

// Tesseract resolves its language by filename under langPath. Copy the pinned
// package asset at build time; serve the same path for Vite development.
const OCR_MODEL_FILE = 'assets/ocr/eng-1.0.0/eng.traineddata.gz'
const require = createRequire(import.meta.url)
function localOcrModel() {
  const model = () => readFileSync(require.resolve('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'))
  return {
    name: 'local-ocr-model',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: OCR_MODEL_FILE, source: model() })
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== server.config.base + OCR_MODEL_FILE) return next()
        res.setHeader('Content-Type', 'application/gzip')
        res.end(model())
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), localOcrModel(), stampServiceWorker()],
  base: BASE,
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
})
