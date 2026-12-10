import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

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
            // network anyway. It is cached on first use like any other asset.
            .filter(f => !f.startsWith('pdf'))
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

// Every filled Material Design icon (@iconify-json/mdi, Apache-2.0), as
// `virtual:mdi-all`: { name: path d }. Outline versions are left out so the
// whole set matches the app's filled icons. It is its own file, fetched only
// when you search for an icon or something shows one that isn't in the
// curated set (src/lib/iconsMore.js), so the app doesn't load it at start.
function allMaterialIcons() {
  const ID = 'virtual:mdi-all', RID = '\0' + ID
  return {
    name: 'all-material-icons',
    resolveId(id) { return id === ID ? RID : null },
    load(id) {
      if (id !== RID) return null
      const mdi = JSON.parse(readFileSync(resolve(__dirname, 'node_modules/@iconify-json/mdi/icons.json'), 'utf8'))
      const out = {}
      for (const [name, icon] of Object.entries(mdi.icons)) {
        if (icon.hidden || /-outline(-|$)/.test(name)) continue
        const m = icon.body.match(/^<path fill="currentColor" d="([^"]+)"\/>$/)
        if (m) out[name] = m[1]
      }
      return `export default ${JSON.stringify(out)}`
    },
  }
}

// The app is served from a sub-path named after the repository. On GitHub the
// deploy workflow knows the repository's name, so the path follows a rename by
// itself; everywhere else (local dev, the tests) it is /bloom/.
const REPO = (process.env.GITHUB_REPOSITORY || '').split('/')[1]
const BASE = `/${REPO || 'bloom'}/`

export default defineConfig({
  plugins: [react(), allMaterialIcons(), stampServiceWorker()],
  base: BASE,
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
})
