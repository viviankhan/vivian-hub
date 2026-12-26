// Long histories load whole, and one that didn't is never taken for one that
// did. All rows are made up.
import { readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
const REPO = fileURLToPath(new URL('..', import.meta.url)), here = resolve(REPO, 'tests')
const store = new Map()
globalThis.localStorage = { get length() { return store.size }, key: i => [...store.keys()][i], getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }
globalThis.window = { addEventListener: () => {}, dispatchEvent: () => true }
globalThis.document = { hidden: false, addEventListener: () => {} }
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o) } }

// The app's own files, pointed at the made-up database.
const shims = []
const shim = async (name, extra = {}) => {
  let src = readFileSync(resolve(REPO, 'src/lib', name + '.js'), 'utf8').replace("from '@supabase/supabase-js'", `from ${JSON.stringify(resolve(here, 'mock-supabase.mjs'))}`)
    .replace('import.meta.env.VITE_SUPABASE_URL', "'https://proj.supabase.co'").replace('import.meta.env.VITE_SUPABASE_ANON_KEY', "'anon-key'")
  src = src.replace(/from '\.\/([\w]+)\.js'/g, (_, f) => `from ${JSON.stringify(extra[f] || resolve(REPO, 'src/lib', f + '.js'))}`)
  const path = resolve(here, `.paging-${name}.shim.mjs`); writeFileSync(path, src); shims.push(path)
  return [await import(path), path]
}
const mock = await import(resolve(here, 'mock-supabase.mjs')), { readAll, readTable, laterThan } = await import('../src/lib/paging.js'), cov = await import('../src/lib/coverage.js'), off = await import('../src/lib/offline.js')
const [S, storagePath] = await shim('storage'), [, keptPath] = await shim('kept', { storage: storagePath }), [P] = await shim('placeHooks', { storage: storagePath, kept: keptPath }), [W] = await shim('webSync', { storage: storagePath, kept: keptPath })
await off.ready(); S.setStorageUser('user-1')

let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, JSON.stringify(x)) } }
const db = mock.state, supa = mock.createClient(), pad = (n) => String(n).padStart(6, '0')
const quiet = async (fn) => { const e = console.error, w = console.warn; console.error = console.warn = () => {}; try { return await fn() } finally { console.error = e; console.warn = w } }
const stamp = (i) => new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString()
const logs = (n, ts = stamp) => Array.from({ length: n }, (_, i) => ({ id: 'l' + pad(i), date: '2026-01-01', date_label: '', label: 'Row ' + i, tag: '', storage_key: 'k' + i, ts: ts(i) }))
const fresh = (rows, name = 'log_entries') => { mock.reset(); db.tables[name] = rows }
const read = (o = {}) => readTable(supa, 'log_entries', { order: ['ts', 'id'], pause: 1, ...o })
const oops = (status) => ({ data: null, status, error: Object.assign(new Error('nope'), {}) })
const all = (r, n) => r.rows.length === n && new Set(r.rows.map(x => x.id)).size === n && r.rows.every((x, i, l) => !i || l[i - 1].ts < x.ts || (l[i - 1].ts === x.ts && l[i - 1].id < x.id))

console.log('\n— one list, to its end —')
let r
for (const [n, asks] of [[0, 1], [508, 1], [1000, 1], [1001, 2], [2000, 3], [2500, 3]]) { fresh(logs(n)); r = await read(); ok(`${n} rows: all of them, in order, in ${asks} request${asks > 1 ? 's' : ''}`, all(r, n) && r.status === 'complete' && r.requests === asks, [r.rows.length, r.status, r.requests]) }
fresh(logs(1700)); db.cap = 500; r = await read(); ok('a server that gives fewer at once than asked for', all(r, 1700) && r.status === 'complete', [r.rows.length, r.status])
fresh(logs(2300, () => stamp(1))); r = await read(); ok('all with the same time: none skipped, none twice', all(r, 2300) && r.status === 'complete', r.rows.length)
fresh(logs(1400, i => stamp(i < 990 ? i : i < 1010 ? 990 : i))); r = await read(); ok('20 rows with the same time across a page edge', all(r, 1400), r.rows.length)
ok('a value with quotes in it can’t break out of the question', laterThan(['a', 'b'], { a: 'x"y\\', b: '1' }) === 'a.gt."x\\"y\\\\",and(a.eq."x\\"y\\\\",b.gt."1")')

console.log('\n— the list changes while it’s read —')
fresh(logs(1500)); db.onPage = (_, n) => { if (n === 2) db.tables.log_entries.push({ ...logs(1)[0], id: 'new', ts: stamp(99999) }, { ...logs(1)[0], id: 'old', ts: stamp(3) }) }
r = await read(); ok('a row added at the end is read, and one added behind doesn’t shift the rest', r.rows.length === 1501 && r.rows.some(x => x.id === 'new') && all(r, 1501), r.rows.length)
fresh(logs(1500)); db.onPage = (_, n) => { if (n === 2) db.tables.log_entries.splice(0, 5) }
r = await read(); ok('rows deleted behind it don’t make it skip any', r.rows.length === 1500 && r.status === 'complete', r.rows.length)
fresh(logs(1500)); db.onPage = (_, n) => { if (n === 2) db.tables.log_entries.splice(1200, 5) }
r = await read(); ok('fewer than were counted: not called complete', r.rows.length === 1495 && r.status === 'unknown', [r.rows.length, r.status])

console.log('\n— a page that fails —')
fresh(logs(2500)); db.onPage = (_, n) => (n === 2 ? oops(503) : null); r = await read(); ok('once: asked again, and nothing is missing', all(r, 2500) && r.status === 'complete' && r.requests === 4, [r.rows.length, r.requests])
fresh(logs(2500)); db.onPage = (_, n) => (n >= 2 ? oops(503) : null); r = await read(); ok('for good: what came, called partial, after 3 tries', r.rows.length === 1000 && r.status === 'partial' && r.requests === 4 && r.total === 2500 && !!r.error, [r.rows.length, r.status, r.requests])
fresh(logs(2500)); db.onPage = (_, n) => (n >= 2 ? oops(401) : null); r = await read(); ok('refused: not asked again', r.status === 'partial' && r.requests === 2, r.requests)
fresh([]); db.onPage = () => ({ data: null, status: 404, error: Object.assign(new Error('no such table'), { code: '42P01' }) }); r = await read(); ok('a part that was never set up isn’t missing anything', r.status === 'complete' && !r.rows.length)
r = await readAll(async () => ({ data: logs(1000), error: null }), { key: 'id', pause: 1 }); ok('a server that repeats itself: it stops, and isn’t called complete', r.status === 'unknown' && r.requests === 2, r)
r = await readAll(async (after) => ({ data: after ? [] : logs(30), error: null }), { key: 'id' }); ok('no count: the end is looked for', r.status === 'complete' && r.requests === 2, r)

console.log('\n— the app’s own lists —')
const status = (n) => cov.coverageOf(n)?.status
fresh(logs(1203)); let l = await S.getLogEntries(); ok('the log: all 1,203, newest too', l.length === 1203 && l.at(-1).label === 'Row 1202' && status('log') === 'complete')
db.tables.task_completions = Array.from({ length: 1300 }, (_, i) => ({ storage_key: 'day_' + pad(1300 - i), done: i % 7 > 0, updated_at: stamp(i >> 5) }))
let c = await S.getCompletions(); ok('ticks: all 1,300, with 32 at each time', Object.keys(c).length === 1300 && c['day_' + pad(1300)] === false && status('completions') === 'complete', Object.keys(c).length)
db.tables.commitments = Array.from({ length: 1100 }, (_, i) => ({ id: 'c' + pad(i), text: 'T' + i, date: '2026-01-01', cat: '', done: false }))
ok('tasks: all 1,100', (await S.getCommitments()).length === 1100 && status('commitments') === 'complete')

db.pages = {}; db.tables.log_entries.push(...logs(1500).slice(1203)); db.onPage = (t, n) => (t === 'log_entries' && n >= 2 ? oops(503) : null)
l = await quiet(() => S.getLogEntries()); ok('cut short: this device’s fuller copy stays, and it’s called partial', l.length === 1203 && status('log') === 'partial', [l.length, status('log')])
ok('and whoever looks for a pattern waits', cov.missing(['completions', 'log']) === 'yes' && cov.missing(['completions']) === 'no')
db.offline = true; navigator.onLine = false; l = await S.getLogEntries(); ok('offline after that: the copy, still the whole one it was', l.length === 1203 && status('log') === 'complete' && cov.coverageOf('log').from === 'copy')
db.offline = false; navigator.onLine = true; off.noteSuccess?.(); db.pages = {}; db.onPage = null; l = await S.getLogEntries(); ok('read whole again: the new rows are in', l.length === 1500 && status('log') === 'complete', l.length)
db.tables.log_entries = db.tables.log_entries.slice(3); l = await S.getLogEntries(); ok('a row deleted elsewhere goes once a whole list says so', l.length === 1497, l.length)

db.pages = {}; db.onPage = (t, n) => { if (t === 'task_completions' && n === 2) return S.setCompletion('mine', true).then(() => S.setCompletion('day_' + pad(5), false)).then(() => null) }
c = await S.getCompletions(); ok('a tick made here while it reads isn’t lost', c.mine === true && !c['day_' + pad(5)] && Object.keys(c).length >= 1300, [c.mine, c['day_' + pad(5)]])
db.onPage = null

S.setStorageUser('user-2'); ok('another account starts with nothing known', cov.coverageOf('log') === null && cov.missing(['log']) === 'reading')
fresh(logs(1500)); db.onPage = (_, n) => (n >= 2 ? oops(503) : null); l = await quiet(() => S.getLogEntries())
ok('first time on this device and cut short: what came is shown, as partial', l.length === 1000 && status('log') === 'partial')
db.offline = true; navigator.onLine = false; await S.getLogEntries(); ok('and it’s still partial offline', status('log') === 'partial'); db.offline = false; navigator.onLine = true; off.noteSuccess?.()

console.log('\n— places and sites —')
const now = Date.now(), at = (i) => new Date(now - 6 * 86400000 + (i >> 3) * 1000).toISOString()
fresh(Array.from({ length: 8662 }, (_, i) => ({ id: i + 1000000, task_id: 't', kind: 'ping', lat: 1, lng: 1, at: at(i) })), 'place_events')
r = await P.fetchPlaceEvents(); ok('8,662 check-ins, 8 at each time', r.rows.length === 8662 && r.status === 'complete' && r.requests === 9 && status('place_events') === 'complete', [r.rows.length, r.requests])
let pe = db.tables.place_events, first = r.rows
r = await P.fetchPlaceEvents(); ok('coming back with nothing new: one small question, the very same list', r.requests === 1 && r.rows === first && r.status === 'complete', r.requests)
pe.push({ id: 1009000, task_id: 'open:X', kind: 'signal', lat: null, lng: null, at: new Date(now).toISOString() }, { id: 1009001, task_id: 't', kind: 'ping', lat: 2, lng: 2, at: new Date(now - 5 * 86400000 - 500).toISOString() })
r = await P.fetchPlaceEvents(); ok('a new one, and an old one the phone sent late, are both in, in order', r.requests === 1 && r.rows.length === 8664 && r.rows.at(-1).id === 1009000 && r.rows.some(x => x.id === 1009001) && r.rows.every((x, i, l) => !i || l[i - 1].at <= x.at), r.rows.length)
db.pages = {}; db.onPage = () => oops(503); r = await quiet(() => P.fetchPlaceEvents()); ok('the server fails: everything already here is kept, and it isn’t called complete', r.rows.length === 8664 && r.status === 'partial' && status('place_events') === 'partial', [r.rows.length, r.status])
db.onPage = null; pe.splice(0, 10); const clock = Date.now; Date.now = () => clock() + 25 * 3600000
r = await P.fetchPlaceEvents(); ok('a day later it’s read whole, and deleted ones go', r.rows.length === 8654 && r.requests === 9, [r.rows.length, r.requests]); Date.now = clock
S.setStorageUser('user-3'); db.tables.place_events = []; r = await P.fetchPlaceEvents(); ok('another account never sees them', r.rows.length === 0); S.setStorageUser('user-2')
fresh(Array.from({ length: 36828 }, (_, i) => ({ bucket: new Date(now - 6 * 86400000 + Math.floor(i / 40) * 300000).toISOString(), root: `site${i % 20}.example`, device: i % 40 < 20 ? '' : 'phone', n: 1 })), 'web_visits')
r = await W.fetchWebVisits(28); ok('36,828 site rows, 40 in each five minutes', r.rows.length === 36828 && r.status === 'complete' && r.requests === 37, [r.rows.length, r.requests])
{ const wv = db.tables.web_visits, end = wv.at(-1); end.n = 9; r = await W.fetchWebVisits(28); ok('sites again: only the last hours are asked for, and a count that grew is updated', r.requests <= 3 && r.rows.length === 36828 && r.rows.find(x => x.bucket === end.bucket && x.root === end.root && x.device === end.device).n === 9, [r.requests, r.rows.length]) }
S.setStorageUser('user-4')
db.pages = {}; db.onPage = (_, n) => (n >= 5 ? oops(503) : null); r = await quiet(() => W.fetchWebVisits(28)); ok('cut short: says so', r.status === 'partial' && r.rows.length === 4000 && cov.missing(['web_visits?']) === 'yes')
db.pages = {}; db.tables.web_visits = db.tables.web_visits.filter(x => !x.device); db.onPage = (_, n, q) => (q._cols?.includes('device') ? { data: null, status: 400, error: new Error('column web_visits.device does not exist') } : null); r = await quiet(() => W.fetchWebVisits(28)); ok('an older table without devices is still read to its end', r.status === 'complete' && r.rows.length === 18420, [r.status, r.rows.length])

// Any new read of a list has to go through lib/paging.js.
const bare = readdirSync(resolve(REPO, 'src/lib')).filter(f => f.endsWith('.js')).flatMap(f => readFileSync(resolve(REPO, 'src/lib', f), 'utf8').split(/\n(?=\s*(?:const|let|return|await|import|export|if|try|\/\/))/).filter(s => /\.from\('\w+'\)\s*\.select\(/.test(s) && !/single\(\)|maybeSingle\(\)|\.limit\(1\)|\.range\(|\.in\('|head:\s*true|\.eq\('label', label\)\.eq\(/.test(s)).map(s => `${f}: ${s.trim().slice(0, 90)}`))
ok('no list is read without its end being checked', bare.length === 0, bare)
for (const p of shims) rmSync(p, { force: true })
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
