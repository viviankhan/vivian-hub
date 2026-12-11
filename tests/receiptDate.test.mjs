// A receipt scanned in the evening is dated that day, not tomorrow (Dec 10):
// the scanner is told today's date on this device's clock, not the UTC date.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

process.env.TZ = 'America/Chicago'
const here = dirname(fileURLToPath(import.meta.url))
const REPO = fileURLToPath(new URL('..', import.meta.url))
const shim = resolve(here, '.receiptDate.shim.mjs')
writeFileSync(shim, readFileSync(resolve(REPO, 'src/lib/parseReceipt.js'), 'utf8')
  .replace("from './trackers.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/trackers.js'))}`)
  .replace('import.meta.env.VITE_SUPABASE_URL', JSON.stringify('https://proj.supabase.co'))
  .replace('import.meta.env.VITE_SUPABASE_ANON_KEY', '""'))

// 8:30 PM in Chicago on Dec 10 is already Dec 11 in UTC.
const RealDate = Date
const fixed = new RealDate('2026-12-11T02:30:00Z').getTime()
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [fixed])) } static now() { return fixed } }

let sent = null
globalThis.fetch = async (_url, opts) => { sent = JSON.parse(opts.body); return { ok: true, status: 200, json: async () => ({ vendor: 'Kwik Trip' }) } }
const { scanReceipt } = await import(shim)
await scanReceipt('abc')
assert.equal(sent.today, '2026-12-10')
console.log('receipt date: ok')
