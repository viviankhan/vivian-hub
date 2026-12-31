// The phone's queue of alerts must survive Bloom being put away mid-save.
// Found 2026-12-31: the old queue was cleared first and the new one never sent.
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const store = new Map([['vivian_bg_push_enabled', '1'], ['vivian_device_id', 'phone']])
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }
globalThis.window = { PushManager: function () {}, Notification: function () {} }
Object.defineProperty(globalThis, 'navigator', { value: { serviceWorker: {} }, configurable: true })

// A stand-in for the table. `cutAfter`: Bloom is put away after that many requests.
const db = { rows: new Map(), calls: [], cutAfter: Infinity, fail: null }
db.from = () => {
  const q = { f: [] }
  const run = async () => {
    await new Promise(r => setTimeout(r, 1))
    if (db.calls.length >= db.cutAfter) return new Promise(() => {})
    db.calls.push(q.op)
    if (db.fail === q.op) return { data: null, error: { message: 'no' } }
    if (q.op === 'upsert') { for (const r of q.rows) db.rows.set(r.tag, { ...r }); return { error: null } }
    const hit = [...db.rows.values()].filter(r => q.f.every(fn => fn(r)))
    if (q.op === 'delete') { hit.forEach(r => db.rows.delete(r.tag)); return { error: null } }
    return { data: hit.sort((a, b) => (a.tag < b.tag ? -1 : 1)).slice(0, q.n).map(r => ({ tag: r.tag })), count: hit.length, error: null }
  }
  Object.assign(q, {
    upsert(rows) { q.op = 'upsert'; q.rows = rows; return q }, select() { q.op = 'select'; return q }, delete() { q.op = 'delete'; return q },
    eq(k, v) { q.f.push(r => r[k] === v); return q }, gt(k, v) { q.f.push(r => r[k] > v); return q }, in(k, v) { q.f.push(r => v.includes(r[k])); return q },
    order() { return q }, limit(n) { q.n = n; return q },
    then(a, b) { return run().then(a, b) },
  })
  return q
}
globalThis.__db = db
globalThis.__build = (list) => list
const src = readFileSync(new URL('../src/lib/push.js', import.meta.url), 'utf8')
  .replace('import.meta.env.VITE_VAPID_PUBLIC_KEY', '""')
  .replace(/import \{ supabase.*storage\.js'/, 'const supabase = globalThis.__db, isUsingSupabase = true, stableSignature = s => s')
  .replace("from './paging.js'", `from ${JSON.stringify(new URL('../src/lib/paging.js', import.meta.url).href)}`)
  .replace(/import \{ buildScheduledPushes.*notifications\.js'/, 'const buildScheduledPushes = l => globalThis.__build(l)')
const shim = fileURLToPath(new URL('./.push.shim.mjs', import.meta.url))
writeFileSync(shim, src)
let P
try { P = await import(shim) } finally { unlinkSync(shim) }

let fail = 0
const ok = (name, cond) => { console.log(cond ? '  ok  ' : '  FAIL', name); if (!cond) fail++ }
const NOW = '2026-12-31T20:00:00.000Z'
const row = (tag, at = '2027-01-01T03:30:00.000Z', extra = {}) => ({ tag, at, device_id: 'phone', sent: false, ...extra })
const tags = () => [...db.rows.keys()].sort().join()
const reset = (...rows) => { db.rows = new Map(rows.map(r => [r.tag, r])); db.calls = []; db.cutAfter = Infinity; db.fail = null }
const cut = (rows) => Promise.race([P.writeQueue(db, 'phone', rows, NOW), new Promise(r => setTimeout(r, 40))])

reset(row('meds'), row('old'))
ok('a full save returns true', await P.writeQueue(db, 'phone', [row('meds'), row('new')], NOW) === true)
ok('what is no longer planned goes, the rest stays', tags() === 'meds,new')

for (const n of [0, 1, 2]) {
  reset(row('meds'), row('old')); db.cutAfter = n
  await cut([row('meds'), row('new')])
  ok(`put away after ${n} requests: tonight's alert is still queued`, db.rows.has('meds'))
}
reset(row('meds'), row('old')); db.fail = 'upsert'
ok('a failed save clears nothing', await P.writeQueue(db, 'phone', [row('new')], NOW) === false && tags() === 'meds,old')
reset(row('meds'), row('just due', '2026-12-31T19:59:00.000Z'), row('went', undefined, { sent: true }), row('laptop', undefined, { device_id: 'other' }))
await P.writeQueue(db, 'phone', [], NOW)
ok('an empty plan clears only this phone\'s coming alerts', tags() === 'just due,laptop,went')
reset(...Array.from({ length: 95 }, (_, i) => row('x' + i)))
await P.writeQueue(db, 'phone', [row('meds')], NOW)
ok('many at once', tags() === 'meds')

// Two saves close together: the newer one is what's left.
reset()
const later = new Date(Date.now() + 3600e3).toISOString()
await Promise.all([P.syncScheduledPushes([row('a', later)]), P.syncScheduledPushes([row('b', later)]), P.syncScheduledPushes([row('c', later)])])
ok('overlapping saves end on the newest', tags() === 'c')
const n = db.calls.length
await P.syncScheduledPushes([row('c', later)])
ok('the same queue isn\'t written twice', db.calls.length === n)

console.log(fail ? `${fail} failed` : 'all passed')
process.exit(fail ? 1 : 0)
