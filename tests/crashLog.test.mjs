// A screen that breaks writes a short note to 'error_log' for the health watch:
// the newest 30 kept, the same error noted once a minute, nothing saved before
// sign-in, and a note from another device not lost.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const REPO = fileURLToPath(new URL('..', import.meta.url))
const store = new Map()
globalThis.localStorage = { get length() { return store.size }, key: i => [...store.keys()][i], getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }
globalThis.window = { addEventListener: () => {}, dispatchEvent: () => true }
globalThis.document = { hidden: false, addEventListener: () => {} }
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o) } }

const storagePath = resolve(here, '.crashLog-storage.shim.mjs')
writeFileSync(storagePath, readFileSync(resolve(REPO, 'src/lib/storage.js'), 'utf8')
  .replace("from '@supabase/supabase-js'", `from ${JSON.stringify(resolve(here, 'mock-supabase.mjs'))}`)
  .replace("from './offline.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/offline.js'))}`)
  .replace("from './merge3.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/merge3.js'))}`)
  .replace("from './looks.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/looks.js'))}`)
  .replace("from './paging.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/paging.js'))}`)
  .replace("from './coverage.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/coverage.js'))}`)
  .replace('import.meta.env.VITE_SUPABASE_URL', JSON.stringify('https://proj.supabase.co'))
  .replace('import.meta.env.VITE_SUPABASE_ANON_KEY', JSON.stringify('anon-key')))
const logPath = resolve(here, '.crashLog.shim.mjs')
writeFileSync(logPath, readFileSync(resolve(REPO, 'src/lib/crashLog.js'), 'utf8')
  .replace("from './storage.js'", `from ${JSON.stringify(storagePath)}`))

const mock = await import(resolve(here, 'mock-supabase.mjs'))
const off = await import(resolve(REPO, 'src/lib/offline.js'))
const S = await import(storagePath)
const L = await import(logPath)

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const log = () => mock.state.tables.kv_store?.find(r => r.key === 'error_log')?.value || []

await off.ready()
await L.recordCrash('today', new Error('before sign-in'))
eq('nothing saved before sign-in', log().length, 0)

S.setStorageUser('u1')
await L.recordCrash('today', new Error('x is undefined'))
eq('a crash is noted with its screen', log().map(n => [n.screen, n.message]), [['today', 'x is undefined']])
await L.recordCrash('today', new Error('x is undefined'))
eq('the same crash again right away is not noted twice', log().length, 1)

mock.state.tables.kv_store.find(r => r.key === 'error_log').value = [...log(), { id: 'phone-1', at: 1, screen: 'calendar', message: 'from the phone' }]
await L.recordCrash('wellness', new Error('y is null'))
eq('a note from another device stays', log().map(n => n.screen), ['today', 'calendar', 'wellness'])

for (let i = 0; i < 40; i++) await L.recordCrash('records', new Error(`e${i}`))
eq('only the newest 30 are kept', log().length, 30)
eq('the newest is last', log().at(-1).message, 'e39')
eq('a long message is cut short', L.crashNote('x', new Error('a'.repeat(1000))).message.length, 300)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
