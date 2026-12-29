// src/lib/storage.js
import { createClient } from '@supabase/supabase-js'
import { merge3 } from './merge3.js'
import { onOneDay } from './looks.js'
import { readTable, joinCopy } from './paging.js'
import { setCoverage, coverageOf, clearCoverage, coverageOnDevice } from './coverage.js'
import {
  ready as offlineReady, cacheRead, cacheWrite, cacheClear,
  enqueue, hasPending, isOnline, isBrowserOnline, noteFailure, noteSuccess, isAuthError, requestReauth,
  registerReplay, registerProbe, setActiveUid, flush as flushOutbox,
} from './offline.js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const USE_SUPABASE = !!(SUPABASE_URL && SUPABASE_KEY)
coverageOnDevice(!USE_SUPABASE)

// Force every request to bypass HTTP caching — a cached GET response for a
// kv_store row would silently show stale (pre-delete) data after a real write
// already succeeded, which looks exactly like "my delete didn't stick".
const noCacheFetch = (url, options) => fetch(url, { ...options, cache: 'no-store' })

export const supabase = USE_SUPABASE
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      global: { fetch: noCacheFetch },
      // Stay signed in across app restarts: keep the session in localStorage and
      // refresh the token automatically. These are the library defaults, pinned
      // here so a re-login is never a config accident. (No custom storageKey —
      // changing it would log everyone out once, and the default key is already
      // stable per project.)
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
export const isUsingSupabase = USE_SUPABASE
// Exposed so auth.js can ask the server directly whether it is reachable,
// without a second copy of the environment lookup.
export const supabaseUrl = SUPABASE_URL
export const supabaseAnonKey = SUPABASE_KEY

// ── localStorage helpers ───────────────────────────────────────
async function lsGet(key) {
  try { const r = localStorage.getItem('vivian_'+key); return r ? JSON.parse(r) : null } catch { return null }
}
async function lsSet(key, value) {
  try { localStorage.setItem('vivian_'+key, JSON.stringify(value)) } catch {}
}
// Read-modify-write in ONE synchronous turn.
//
// `const all = await lsGet(k); await lsSet(k, f(all))` looks equivalent and
// isn't: the await between the read and the write yields, so two deletes fired
// in the same tick both read the original array and the second write puts the
// first one's row back. Clearing several tasks at once — a block emptied for a
// holiday, the days let go of after a streak away — lost all but the last.
// localStorage is synchronous, so doing both halves without yielding removes
// the window entirely.
async function lsMutate(key, fn, fallback) {
  let cur = fallback
  try {
    const raw = localStorage.getItem('vivian_'+key)
    if (raw) cur = JSON.parse(raw)
  } catch { cur = fallback }
  const next = fn(cur ?? fallback)
  try { localStorage.setItem('vivian_'+key, JSON.stringify(next)) } catch {}
  return next
}

// ── Value fingerprinting ────────────────────────────────────────
// A fast, low-collision 53-bit string hash (cyrb53). We fingerprint a value's
// serialized form so callers can cheaply tell whether a write would actually
// change anything — storing the tiny signature instead of a full copy of a
// (possibly multi-MB) blob. Prefixed with the length to make an accidental
// collision astronomically unlikely.
export function stableSignature(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  const hash = 4294967296 * (2097151 & h2) + (h1 >>> 0)
  return str.length + ':' + hash.toString(36)
}

// Signature of the value we last *successfully* wrote for each kv_store key,
// persisted so it survives reloads. This is what lets dbSet skip re-uploading a
// blob that hasn't actually changed since the last write — including the
// once-per-load pref re-push, which was writing the identical ui_prefs blob on
// every single app open. See dbSet.
// Namespaced by the signed-in user's id (below), so one account's "already
// wrote this" signatures never make another account skip a needed write when
// two people use the same browser.
const WSIG_PREFIX = 'vivian_wsig_'
const wsigGet = (k) => { try { return localStorage.getItem(WSIG_PREFIX + kvNs() + k) } catch { return null } }
const wsigSet = (k, v) => { try { localStorage.setItem(WSIG_PREFIX + kvNs() + k, v) } catch {} }
// What the cloud was last seen holding counts the same as what this device last
// wrote: after another device changed a key, setting it back must still upload.
const wsigSeen = (k, value) => wsigSet(k, stableSignature(JSON.stringify(value)))
// Saves to a kv key that this device has started. A cloud read that was asked
// for before such a save finished must not land over it: it carries the value
// the save is replacing.
const kvWriteGen = new Map()
const kvWriting = new Map()
const kvBusy = (k) => (kvWriting.get(k) || 0) > 0

// Every save this device starts, by table, counted from the moment it's asked
// for. A read that was under way at any point during one may hold what was
// there before it, so it must not be shown (readFresh) or kept (cloudRead).
// Vivian, 2026-12-27: a task finished three seconds after opening Bloom was
// drawn as not done, by the read that opening it had started.
const saves = new Map(), saving = new Map()
// Saved by the app itself in the background, and not part of what's read together.
const BACKGROUND_KV = new Set(['bloom_use', 'wellness_presence', 'ui_prefs'])
async function asSave(table, id, run) {
  if (table === 'kv_store' && BACKGROUND_KV.has(id)) return run()
  saves.set(table, (saves.get(table) || 0) + 1)
  saving.set(table, (saving.get(table) || 0) + 1)
  try { return await run() } finally { saving.set(table, saving.get(table) - 1) }
}
const total = (m) => [...m.values()].reduce((a, b) => a + b, 0)
const pause = (ms) => new Promise(r => setTimeout(r, ms))
// Read, and again if anything was saved meanwhile. `fresh` is false when saves
// never let up: then what's on screen is newer than `value`.
export async function readFresh(read, { tries = 4, waitMs = 3000 } = {}) {
  let value
  for (let i = 0; i < tries; i++) {
    for (let t = 0; total(saving) && t < waitMs; t += 50) await pause(50)
    const at = total(saves), busy = total(saving) > 0
    value = await read()
    if (!busy && total(saves) === at) return { value, fresh: true }
  }
  return { value, fresh: false }
}

// ── Current account (set by src/lib/auth.js) ────────────────────
// kv_store is keyed per (user_id, key), so a write must carry the owner and its
// upsert must resolve conflicts on the composite key. auth.js calls
// setStorageUser() whenever the session changes; storage.js never imports auth
// (that would be a cycle). 'local' is the implicit single user without Supabase.
let kvUid = USE_SUPABASE ? null : 'local'
const kvNs = () => (kvUid ? kvUid + ':' : '')
// Whether someone is signed in, so saves have an owner (lib/crashLog.js asks).
export const storageUserSet = () => !!kvUid

export function setStorageUser(uid) {
  if ((uid || (USE_SUPABASE ? null : 'local')) !== kvUid) clearCoverage()
  kvUid = uid || (USE_SUPABASE ? null : 'local')
  // The outbox is shared by every account that has used this device, so it has
  // to know whose writes it may replay — sending A's queued edits while B is
  // signed in would file them under the wrong owner.
  setActiveUid(kvUid)
}
export const currentStorageUser = () => kvUid

// ── Version history hook ────────────────────────────────────────
// Every write below reports what it replaced — the value or row as it stood
// just before, and what it became — to one observer (src/lib/versions.js),
// which keeps the on-device journal behind Settings → Versions. storage.js
// never imports that module (it would be a cycle, and the tests load this file
// on its own); it only calls whoever registered.
//
// `before` is only reported when it is actually known. A value this device has
// never read has no trustworthy "before", and journaling a guess would let a
// restore write the guess over real data — so those writes go unrecorded.
let writeObserver = null
export function observeWrites(fn) { writeObserver = typeof fn === 'function' ? fn : null }
const observing = () => !!writeObserver
function noteWrite(entry) {
  if (!writeObserver) return
  try { writeObserver({ ...entry, uid: kvUid, ts: Date.now() }) } catch {}
}
// The current copy of one kv value, or undefined when this device doesn't know it.
async function kvCurrent(key) {
  if (!USE_SUPABASE) return lsGet(key)
  return cacheRead(kvMirrorKey(key))
}
// The mirror name and localStorage key of each row table the journal covers.
const ROW_TABLES = {
  commitments:     { mirror: 'commitments',     ls: 'commitments' },
  events:          { mirror: 'events',          ls: 'events' },
  vacations:       { mirror: 'vacations',       ls: 'vacations' },
  recurring_tasks: { mirror: 'recurring_tasks', ls: 'recurring_tasks_v2' },
  categories:      { mirror: 'categories',      ls: 'categories' },
  log:             { mirror: 'log',             ls: 'log' },
}
// All rows of a table as this device has them, or undefined when it has none.
async function rowsCurrent(table) {
  const t = ROW_TABLES[table]
  if (!t) return undefined
  const v = USE_SUPABASE ? await cacheRead(mirrorKey(t.mirror)) : await lsGet(t.ls)
  return Array.isArray(v) ? v : (USE_SUPABASE ? undefined : [])
}
// One row as it stands now: the row, null when it doesn't exist, undefined when unknown.
async function rowCurrent(table, id) {
  const rows = await rowsCurrent(table)
  if (!rows) return undefined
  const r = rows.find(x => x && x.id === id)
  return r ? { ...r } : null
}

// ── Offline mirror & write queue ────────────────────────────────
// Bloom is local-first: reads are mirrored into IndexedDB as they come back
// from the cloud, and writes are applied to that mirror before they are sent.
// With no network the app therefore opens on real data and stays fully
// editable — every change lands in a durable outbox that is replayed, in
// order, the moment the connection returns. See src/lib/offline.js.
//
// Mirror keys are namespaced per account so two people sharing a browser never
// see each other's offline copy.
const mirrorKey = name => kvNs() + name
const kvMirrorKey = key => kvNs() + 'kv:' + key

// ── Slow reads ──────────────────────────────────────────────────
// A request that fails fast is handled by the mirror. A request that simply
// never finishes — a weak signal, a captive wifi, a database that is
// struggling — used to be worse: the first load waits on every read, so the
// app sat on "Loading…" for as long as the browser was willing to wait, which
// can be minutes. So when this device already HAS a copy of what's being
// asked for, the cloud gets this long to answer before the copy is shown
// instead. The request keeps going; if it lands, the mirror is updated and the
// app is told to re-read (READ_LANDED_EVENT), so nothing is lost but the wait.
//
// A key with no copy at all (first launch on this device) still waits for the
// network: an empty answer there could be mistaken for "you have no data" and
// seeded over.
//
// Opening asks several things one after another, so the wait is shared: once one
// has run out of time, the next ones hardly wait, until the cloud answers again.
const READ_DEADLINE_MS = 2000
const STILL_SLOW_MS = 150
let cloudSlow = false
export const READ_LANDED_EVENT = 'bloom-late-read'

// Resolves with { value } / { error } like normal, or { late } — the still-
// running promise — when it takes longer than `ms`.
function withDeadline(promise, ms) {
  let timer = null
  promise.then(() => { cloudSlow = false }, () => {})
  const slow = new Promise(res => { timer = setTimeout(() => { cloudSlow = true; res({ late: promise }) }, cloudSlow ? Math.min(ms, STILL_SLOW_MS) : ms) })
  return Promise.race([
    promise.then(value => ({ value }), error => ({ error })),
    slow,
  ]).finally(() => clearTimeout(timer))
}

const same = (a, b) => { try { return JSON.stringify(a) === JSON.stringify(b) } catch { return false } }

// A read we stopped waiting for has come back. Keep it — unless the mirror has
// moved on since (a local edit made while we waited is newer than this), or an
// edit is still queued for it. Returns true when it differs from what the app
// was shown, i.e. when the screen is now out of date.
async function landLate(key, value, served, pending, join = null) {
  if (pending()) return false
  const now = await cacheRead(key)
  if (now !== undefined && !same(now, served)) return false
  if (join) value = join(value, now)
  await cacheWrite(key, value)
  return !same(value, served)
}
function announceLateRead() {
  try { window.dispatchEvent(new CustomEvent(READ_LANDED_EVENT)) } catch {}
}

// Read from the cloud, keeping the mirror fresh; fall back to the mirror when
// the network is gone, when a request fails, or when this key still has an
// unsent local edit (which must beat whatever the cloud is still showing).
//
// Everything read here is a whole list, read to its end by lib/paging.js:
//   columns, order   what to ask for. `order` ends in something unique.
//   where            narrows the query
//   shape            the rows → what the app keeps (a list with ids, or a map)
// Whether it came in whole is kept beside the copy and in lib/coverage.js. A
// list cut short is added to the copy and never replaces it.
async function cloudRead({ mirror, table, columns = '*', order = ['id'], where = (q) => q, shape = (rows) => rows, fallback, label }) {
  const copyKey = mirrorKey(mirror), coverKey = mirrorKey('coverage:' + mirror), owner = kvUid, tell = (c) => { if (owner === kvUid) setCoverage(mirror, c) }
  const fromCopy = async () => tell({ ...((await cacheRead(coverKey)) || { status: 'unknown' }), from: 'copy' })
  const savesAt = saves.get(table) || 0, busyAt = (saving.get(table) || 0) > 0
  const savedSince = () => busyAt || (saves.get(table) || 0) !== savesAt
  await offlineReady()
  const cached = await cacheRead(copyKey)
  const local = cached === undefined ? fallback : cached
  if (!isOnline() || hasPending(table)) { await fromCopy(); return local }
  let got = null
  const join = (value, now) => (got.status === 'complete' && got.requests === 1 ? value : joinCopy(value, { now, before: cached, complete: got.status === 'complete' }))
  const settled = async () => {
    const c = { status: got.status, rows: got.rows.length, total: got.total, at: Date.now() }
    tell(c)
    // The copy is still as whole as it was if this one only added to it.
    if (c.status === 'complete' || cached === undefined) await cacheWrite(coverKey, c)
    if (got.error) { if (isAuthError(got.error)) requestReauth(); else if (!noteFailure(got.error)) console.error(`[storage] ${label} was cut short:`, got.error.message || got.error) }
    else noteSuccess()
  }
  try {
    const request = Promise.resolve().then(async () => {
      got = await readTable(supabase, table, { columns, order, where, key: order[order.length - 1] })
      if (got.error && !got.rows.length) throw got.error
      return shape(got.rows)
    })
    const r = cached === undefined ? { value: await request } : await withDeadline(request, READ_DEADLINE_MS)
    if (r.late) {
      await fromCopy()
      r.late.then(async value => {
        await settled()
        if (savedSince()) { announceLateRead(); return }   // older than a save here: read again
        if (await landLate(copyKey, value, cached, () => hasPending(table), join)) announceLateRead()
      }).catch(() => {})
      return local
    }
    if (r.error) throw r.error
    // Something was saved while this was read: the copy has it and this may not.
    if (savedSince() && cached !== undefined) { await settled(); return (await cacheRead(copyKey)) ?? local }
    const value = got.status === 'complete' && got.requests === 1 ? r.value : join(r.value, await cacheRead(copyKey))
    await cacheWrite(copyKey, value)
    await settled()
    return value
  } catch (e) {
    // A dropped connection is not an error worth shouting about — that is
    // exactly the case the mirror exists for. A stale session isn't either:
    // the mirror covers the read while the session renews itself.
    if (isAuthError(e)) requestReauth()
    else if (!noteFailure(e)) console.error(`[storage] ${label} failed:`, (e && e.message) || e)
    await fromCopy()
    return local
  }
}

// Put back in the order they're shown in, after being read by id. Blanks last.
const by = (c) => (a, b) => (a[c] == null) - (b[c] == null) || (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : 0)

// Send a write, or park it in the outbox when there's no network. A rejection
// that is NOT a transport failure (bad data, a permission problem) is rethrown
// so the app can tell the user, exactly as it did before offline support.
const cloudWrite = (op, run) => asSave(op.table, op.id, () => sendWrite(op, run))
async function sendWrite(op, run) {
  await offlineReady()
  // An older write to this same row is still in the outbox: queue behind it
  // rather than overtake it, or the replay would land the older value last.
  // (Setting something straight back — restoring a version, say — right after
  // an offline edit is exactly that case.)
  if (isOnline() && !hasPending(op.table, op.id)) {
    try {
      const result = await run()
      noteSuccess()
      return { queued: false, result }
    } catch (e) {
      // Three outcomes, and only one of them is the user's problem:
      //   • the connection or the server is down → queue it, say nothing
      //   • the session went stale → queue it and renew; a valid edit must not
      //     be lost, and alerting once per change during an outage is exactly
      //     the interruption this whole system exists to prevent
      //   • the server refused the data itself → tell them, as it always did
      if (isAuthError(e)) requestReauth()
      else if (!noteFailure(e)) throw e
    }
  }
  await enqueue({ ...op, uid: kvUid })
  return { queued: true, result: undefined }
}

// Mirror maintenance for the row-backed tables. Every mutation updates the
// mirror whether or not it reached the cloud, so the next offline read shows
// the state the user actually left the app in.
async function mirrorList(name) {
  const v = await cacheRead(mirrorKey(name))
  return Array.isArray(v) ? v : []
}
async function mirrorPut(name, rows) { await cacheWrite(mirrorKey(name), rows) }
async function mirrorUpsert(name, row, pk = 'id', prepend = false) {
  const rows = await mirrorList(name)
  const i = rows.findIndex(r => r && r[pk] === row[pk])
  if (i >= 0) rows[i] = { ...rows[i], ...row }
  else if (prepend) rows.unshift(row)
  else rows.push(row)
  await mirrorPut(name, rows)
  return rows[i >= 0 ? i : (prepend ? 0 : rows.length - 1)]
}
async function mirrorPatch(name, id, changes, pk = 'id') {
  const rows = await mirrorList(name)
  const i = rows.findIndex(r => r && r[pk] === id)
  if (i < 0) return null
  rows[i] = { ...rows[i], ...changes }
  await mirrorPut(name, rows)
  return rows[i]
}
async function mirrorRemove(name, id, pk = 'id') {
  const rows = await mirrorList(name)
  await mirrorPut(name, rows.filter(r => !r || r[pk] !== id))
}

// Client-side id for a row created while offline. The row tables all use text
// primary keys the app already generates itself, so an offline insert needs no
// round trip; log_entries takes a uuid, which we mint the same way.
const localId = prefix => prefix + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
function newUuid() {
  try { if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID() } catch {}
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16)
  })
}

// Ask the outbox to drain now (used by the UI's "sync now" affordance).
export const syncNow = () => flushOutbox()

// Forget this device's offline mirror for one account — called on sign-out so
// the next person to open Bloom on this browser can't read the previous
// account's data straight out of IndexedDB. Queued writes are deliberately
// left alone: they are still that account's unsaved work.
export async function clearOfflineMirror(uid) {
  await cacheClear(uid ? uid + ':' : '')
}

// ── In-flight write tracking ────────────────────────────────────
// Cloud writes are async — refreshing or closing the tab right after an edit
// can cancel the request mid-flight, which looks exactly like "my delete
// didn't save". Warn before the tab closes/reloads while any dbSet is pending.
let pendingWrites = 0
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', e => {
    if (pendingWrites > 0) { e.preventDefault(); e.returnValue = '' }
  })
}

// ── KV store ───────────────────────────────────────────────────
// ── Batched kv_store reads ──────────────────────────────────────
// Nearly everything Bloom stores lives in kv_store, and the first load asks for
// two dozen of those blobs at once. One request each meant two dozen HTTP round
// trips, two dozen query plans and two dozen pooled connections to open one
// screen — per device, per launch, and a phone relaunches a PWA often. That is
// the shape of load that exhausts a small database: not one expensive query,
// but a storm of cheap ones arriving together.
//
// So reads raised in the same tick are collected and sent as a single
// `key=in.(…)`. dbGet's contract is unchanged — every caller still asks for one
// key and gets one value, with the same mirror and outbox semantics per key —
// it just stops being one request per key. App's whole first load is now a
// single kv_store query.
const KV_BATCH_MAX = 50           // keep the `in.(…)` list well inside URL limits
let kvPending = null              // { keys: Set, waiters: Map<key, resolve[]> }

function flushKvBatch() {
  const batch = kvPending
  kvPending = null
  if (batch) runKvBatch(batch)
}

function kvBatchRead(key) {
  return new Promise(resolve => {
    if (!kvPending) {
      kvPending = { keys: new Set(), waiters: new Map() }
      // Collected synchronously, sent on the microtask turn — so a Promise.all
      // of twenty getters becomes one query, with no delay anyone can see.
      queueMicrotask(flushKvBatch)
    }
    kvPending.keys.add(key)
    const waiting = kvPending.waiters.get(key) || []
    waiting.push(resolve)
    kvPending.waiters.set(key, waiting)
    if (kvPending.keys.size >= KV_BATCH_MAX) flushKvBatch()
  })
}

async function runKvBatch(batch) {
  const keys = [...batch.keys]
  const local = new Map()
  const done = new Set(), held = new Set(), owner = kvUid
  // One that couldn't be read and has no copy here looks just like an empty one,
  // so that is noted, until it is read (lib/coverage.js).
  const heard = (key, ok) => { if (owner === kvUid && (!ok || coverageOf('kv:' + key))) setCoverage('kv:' + key, { status: ok ? 'complete' : 'unknown' }) }
  const settle = (key, value, read = held.has(key)) => {
    if (!done.has(key)) heard(key, read)
    if (done.has(key)) return
    done.add(key)
    for (const fn of batch.waiters.get(key) || []) { try { fn(value) } catch {} }
  }
  try {
    await offlineReady()
    const gens = new Map(keys.map(k => [k, kvWriteGen.get(k) || 0]))
    const savedSince = (k) => kvBusy(k) || (kvWriteGen.get(k) || 0) !== gens.get(k)
    const cached = await Promise.all(keys.map(k => cacheRead(kvMirrorKey(k))))
    keys.forEach((k, i) => local.set(k, cached[i] === undefined ? null : cached[i]))
    keys.forEach((k, i) => { if (cached[i] !== undefined) held.add(k) })

    // A key with an edit still in the outbox is answered from the mirror: the
    // cloud is still showing the value that edit replaced.
    const ask = []
    for (const k of keys) {
      if (hasPending('kv_store', k) || kvBusy(k)) settle(k, local.get(k))
      else ask.push(k)
    }
    if (!ask.length) return
    if (!isOnline()) { for (const k of ask) settle(k, local.get(k)); return }

    // One request per chunk; in practice one chunk for the whole app.
    const chunks = []
    for (let i = 0; i < ask.length; i += KV_BATCH_MAX) chunks.push(ask.slice(i, i + KV_BATCH_MAX))
    await Promise.all(chunks.map(async chunk => {
      try {
        const request = Promise.resolve(supabase.from('kv_store').select('key, value').in('key', chunk))
          .then(({ data, error }) => { if (error) throw error; return data })
        // Only a chunk this device holds a copy of for EVERY key may stop
        // waiting — see READ_DEADLINE_MS.
        const mirrored = chunk.every(k => cached[keys.indexOf(k)] !== undefined)
        const r = mirrored ? await withDeadline(request, READ_DEADLINE_MS) : { value: await request }
        if (r.late) {
          console.warn('[storage] the cloud is slow to answer — opening on this device’s copy')
          for (const k of chunk) settle(k, local.get(k))
          r.late.then(async data => {
            noteSuccess()
            const got = new Map((data || []).map(row => [row.key, row.value ?? null]))
            const changed = await Promise.all(chunk.map(k => landLate(kvMirrorKey(k), got.has(k) ? got.get(k) : null, local.get(k), () => hasPending('kv_store', k) || savedSince(k))))
            if (changed.some(Boolean)) announceLateRead()
          }).catch(() => {})
          return
        }
        if (r.error) throw r.error
        const data = r.value
        noteSuccess()
        const got = new Map((data || []).map(r => [r.key, r.value ?? null]))
        // A key with no row reads as null, exactly as a single-row miss did.
        await Promise.all(chunk.map(async k => {
          // A save this device made while the read was out wins: keep showing it.
          if (hasPending('kv_store', k) || savedSince(k)) {
            const mine = await cacheRead(kvMirrorKey(k))
            settle(k, mine === undefined ? local.get(k) : mine, true)
            return
          }
          const value = got.has(k) ? got.get(k) : null
          await cacheWrite(kvMirrorKey(k), value)
          wsigSeen(k, value)
          settle(k, value, true)
        }))
      } catch (e) {
        // Same three outcomes as every other read: a stale session renews
        // itself quietly, a dropped connection or a struggling server is what
        // the mirror is for, anything else is worth logging. Either way every
        // key still gets answered from the mirror.
        if (isAuthError(e)) requestReauth()
        else if (!noteFailure(e)) console.error('[storage] batched kv_store read failed:', (e && e.message) || e)
        for (const k of chunk) settle(k, local.get(k))
      }
    }))
  } catch (e) {
    console.error('[storage] batched kv_store read failed:', (e && e.message) || e)
  } finally {
    // Nothing may be left unanswered: a read that never settles is an app that
    // never finishes loading.
    for (const k of keys) settle(k, local.has(k) ? local.get(k) : null)
  }
}

// What this device already has for a key, without asking the cloud. undefined = nothing.
export async function dbCopy(key) {
  if (!USE_SUPABASE) return lsGet(key)
  await offlineReady()
  return cacheRead(kvMirrorKey(key))
}

export async function dbGet(key) {
  if (USE_SUPABASE) return kvBatchRead(key)
  return lsGet(key)
}

// Read a kv_store row's value only when it has changed since `sinceISO`.
// The tiny `updated_at` column is fetched first; the (potentially large) `value`
// is read off disk only when it actually differs. This is what stops the big
// background-image blobs (and the prefs blob) from being re-read on every
// foreground — the repeated large-row reads Supabase flagged as Disk IO drain.
// Returns one of:
//   { status:'unchanged', updatedAt }        — row exists, same timestamp (no value read)
//   { status:'changed', value, updatedAt }    — row exists and is newer; value read
//   { status:'absent' }                       — no row for this key
// Without Supabase it just returns the local value (localStorage has no IO cost).
export async function dbGetChanged(key, sinceISO) {
  if (!USE_SUPABASE) return { status: 'changed', value: await lsGet(key), updatedAt: null }
  await offlineReady()
  // Offline, or this key is still sitting in the outbox: there is nothing newer
  // to pull down, and reporting a change would let a stale cloud copy overwrite
  // the edit that hasn't been uploaded yet. "Unchanged" is the safe answer —
  // the caller then keeps what it already has.
  if (!isOnline() || hasPending('kv_store', key)) return { status: 'unchanged', updatedAt: sinceISO ?? null }
  const { data: meta, error: metaErr } = await supabase
    .from('kv_store').select('updated_at').eq('key', key).maybeSingle()
  if (metaErr) {
    if (!noteFailure(metaErr)) console.error(`[storage] dbGetChanged('${key}') meta failed:`, metaErr.message)
    // On a metadata error, treat as unchanged so we never clobber good local data.
    return { status: 'unchanged', updatedAt: sinceISO ?? null }
  }
  noteSuccess()
  if (!meta) return { status: 'absent' }
  const updatedAt = meta.updated_at ?? null
  if (sinceISO && updatedAt && updatedAt === sinceISO) return { status: 'unchanged', updatedAt }
  const { data, error } = await supabase.from('kv_store').select('value').eq('key', key).maybeSingle()
  if (error) {
    if (!noteFailure(error)) console.error(`[storage] dbGetChanged('${key}') value failed:`, error.message)
    return { status: 'unchanged', updatedAt }
  }
  const value = data?.value ?? null
  // Keep the offline mirror in step with what we just pulled, so the next
  // launch without a network shows this value rather than an older one.
  await cacheWrite(kvMirrorKey(key), value)
  wsigSeen(key, value)
  return { status: 'changed', value, updatedAt }
}
// Two writes to the same key can be in flight at once (e.g. checking a
// commitment off right as another edit is saving) with no guarantee the
// network responses land in the same order they were sent — whichever
// finishes last wins, even if its payload was built from older local state,
// silently clobbering a newer write (like a delete) with stale data. Chain
// writes per key so each one only starts once the previous one for that same
// key has actually finished, which keeps them landing in the order they were
// called in.
const writeQueues = new Map()

// Wrap a Supabase error with a message a human can read, WITHOUT throwing away
// the parts a machine needs. `status` and `code` are how the offline engine
// tells "the server is down" apart from "the server refused this data" — and
// dropping them meant every 5xx during an outage looked like a rejected write:
// an alert per edit, and the change not queued. Which is exactly the
// interruption offline support is supposed to prevent.
function failed(message, error) {
  const e = new Error(`${message}: ${(error && error.message) || error}`)
  if (error && typeof error === 'object') {
    if (error.status != null) e.status = error.status
    if (error.code != null) e.code = error.code
    if (error.name) e.serverName = error.name
    e.cause = error
  }
  return e
}

// The raw kv_store upsert. Shared by dbSet and by outbox replay, so a write
// that was queued offline lands exactly as it would have online.
//
// kv_store's primary key is (user_id, key) once accounts are on, so the owner
// is written explicitly and the upsert resolves on that composite key. Falls
// back to a bare row (single-key PK) when user_id is null — the pre-migration
// schema.
async function cloudKvSet(key, value) {
  const row = kvUid ? { user_id: kvUid, key, value, updated_at: new Date().toISOString() }
                    : { key, value, updated_at: new Date().toISOString() }
  const opts = kvUid ? { onConflict: 'user_id,key' } : undefined
  const { error } = await supabase.from('kv_store').upsert(row, opts)
  if (error) throw failed(`Cloud save failed for "${key}"`, error)
}

export const dbSet = (key, value) => asSave('kv_store', key, () => saveKv(key, value))
async function saveKv(key, value) {
  if (USE_SUPABASE) {
    // Skip the upsert entirely when this exact value is already what we last
    // wrote for this key. Re-uploading a byte-identical blob only burns Disk IO
    // (a WAL write) and bumps updated_at — which then makes *other* devices
    // re-read the unchanged blob on their next foreground too. The signature is
    // persisted, so the once-per-load pref/blob re-pushes that don't actually
    // change anything become no-ops across reloads.
    //
    // Recorded only after a write succeeds, so a failed (offline) write is
    // retried next time; a different value always writes; flipping back to a
    // prior value still writes (only the immediately previous identical value is
    // skipped). Safe under last-write-wins: if the row was changed remotely, not
    // re-asserting our identical-to-before value is exactly right — the newer
    // remote value should win, and the next foreground read reconciles it.
    const sig = stableSignature(JSON.stringify(value))
    // …unless a different value for this key is still waiting in the outbox:
    // then the cloud is about to receive that one, and setting the key back
    // (which is exactly what restoring an earlier version does) must queue too.
    await offlineReady()
    if (wsigGet(key) === sig && !hasPending('kv_store', key)) return
    const before = observing() ? await kvCurrent(key) : undefined
    // The local mirror is updated first and unconditionally. Whatever the
    // network then does, reopening Bloom offline shows the value the user just
    // set — not the one the cloud last confirmed.
    await cacheWrite(kvMirrorKey(key), value)
    if (before !== undefined) noteWrite({ kind: 'kv', key, before, after: value })
    kvWriteGen.set(key, (kvWriteGen.get(key) || 0) + 1)
    kvWriting.set(key, (kvWriting.get(key) || 0) + 1)
    const prevWrite = writeQueues.get(key) || Promise.resolve()
    const thisWrite = prevWrite.then(async () => {
      pendingWrites++
      try {
        const { queued } = await cloudWrite(
          { table: 'kv_store', op: 'set', id: key, row: { key, value } },
          () => cloudKvSet(key, value),
        )
        // Only a *confirmed* cloud write may record the signature. A queued
        // write hasn't landed yet, so leaving the signature unset is what makes
        // the value eligible to be sent again.
        if (!queued) wsigSet(key, sig)
      } finally {
        pendingWrites--
        kvWriting.set(key, Math.max(0, (kvWriting.get(key) || 1) - 1))
      }
    })
    // Swallow errors here only so the queue keeps moving for the next write —
    // the real error is still thrown to whoever called this dbSet, below.
    writeQueues.set(key, thisWrite.catch(() => {}))
    return thisWrite
  }
  const before = observing() ? await lsGet(key) : undefined
  lsSet(key, value)
  if (observing()) noteWrite({ kind: 'kv', key, before, after: value })
}

// Saving one of the values that is a whole list or map (task details, task
// templates, the mind blob) without undoing another device's edits. `prev` is
// what this screen showed before the change and `next` what it shows after;
// only that change is laid onto what is saved now (lib/merge3.js). Saves for
// one key run one after another, so a quick second edit builds on the first.
// Without `prev` it is an ordinary whole save. `tidy` mends what is saved first.
const mergeQueues = new Map()
export function dbMergeSet(key, next, prev, tidy = v => v) {
  if (prev === undefined || !USE_SUPABASE) return dbSet(key, next)
  const run = asSave('kv_store', key, () => (mergeQueues.get(key) || Promise.resolve()).then(async () => {
    await offlineReady()
    // Our own earlier save for this key has to land before we read, or the
    // read would miss it.
    await (writeQueues.get(key) || Promise.resolve())
    let saved
    if (isOnline() && !hasPending('kv_store', key)) {
      try {
        const { data, error } = await supabase.from('kv_store').select('value').eq('key', key).maybeSingle()
        if (error) throw error
        saved = data ? data.value : null
      } catch { saved = await cacheRead(kvMirrorKey(key)) }
    } else {
      saved = await cacheRead(kvMirrorKey(key))
    }
    return dbSet(key, saved == null ? next : merge3(prev, next, tidy(saved)))
  }))
  mergeQueues.set(key, run.catch(() => {}))
  return run
}

// ── Task completion state ───────────────────────────────────────
// Real per-row table — replaces the old "todos" + "week_state" blobs,
// which were confirmed duplicate mirrors of the exact same data (every
// write put the same value in both under the same key; every read was
// todos[k] || weekState[k]). A row existing means done; toggling one
// item's checkbox is one row write, never a whole-map overwrite.
// The raw completion write — shared by setCompletion and by outbox replay.
// `keep` stores an explicit "not done" row instead of deleting: an
// auto-completing task (a medication, a routine step) you un-ticked has to
// stay un-ticked after a reload, and only a stored false can say so.
async function cloudCompletionSet(storageKey, done, keep = false) {
  if (done || keep) {
    const { error } = await supabase.from('task_completions')
      .upsert({ storage_key: storageKey, done: !!done, updated_at: new Date().toISOString() })
    if (error) throw failed(`Failed to save completion for "${storageKey}"`, error)
  } else {
    const { error } = await supabase.from('task_completions').delete().eq('storage_key', storageKey)
    if (error) throw failed(`Failed to clear completion for "${storageKey}"`, error)
  }
}

export async function getCompletions() {
  if (USE_SUPABASE) {
    return cloudRead({
      mirror: 'completions', table: 'task_completions', fallback: {}, label: 'getCompletions',
      // Newest last, so a tick saved elsewhere while this reads is read too.
      columns: 'storage_key, done, updated_at', order: ['updated_at', 'storage_key'],
      shape: rows => Object.fromEntries(rows.map(r => [r.storage_key, !!r.done])),
    })
  }
  return (await lsGet('completions')) ?? {}
}
// Ticks are written one after another: each reads the stored map and writes
// it back, so two at once would otherwise lose one of them.
let completionChain = Promise.resolve()
export function setCompletion(storageKey, done, opts = {}) {
  const run = asSave('task_completions', storageKey, () => completionChain.then(() => writeCompletion(storageKey, done, opts)))
  completionChain = run.catch(() => {})
  return run
}
async function writeCompletion(storageKey, done, { keep = false } = {}) {
  if (observing()) {
    const cur = USE_SUPABASE ? await cacheRead(mirrorKey('completions')) : await lsGet('completions')
    if (cur && typeof cur === 'object' && !!cur[storageKey] !== !!done) {
      noteWrite({ kind: 'done', key: storageKey, before: !!cur[storageKey], after: !!done })
    }
  }
  if (USE_SUPABASE) {
    // Checking a task off is the single most common thing done without a
    // network (on a bus, in a basement), so the tick has to stick locally
    // whether or not the write lands.
    const cur = await cacheRead(mirrorKey('completions'))
    const map = (cur && typeof cur === 'object') ? { ...cur } : {}
    if (done) map[storageKey] = true; else if (keep) map[storageKey] = false; else delete map[storageKey]
    await cacheWrite(mirrorKey('completions'), map)
    await cloudWrite(
      { table: 'task_completions', op: 'set', id: storageKey, row: { storageKey, done: !!done, keep: !!keep } },
      () => cloudCompletionSet(storageKey, done, keep),
    )
    return
  }
  const all = (await lsGet('completions')) ?? {}
  if (done) all[storageKey] = true; else if (keep) all[storageKey] = false; else delete all[storageKey]
  await lsSet('completions', all)
}

// ── Activity log ─────────────────────────────────────────────────
// The raw log writes — shared by the online path and by outbox replay.
async function cloudLogInsert(entry) {
  const { error } = await supabase.from('log_entries').insert({
    id: entry.id, date: entry.date, date_label: entry.dateLabel, label: entry.label, tag: entry.tag,
    storage_key: entry.storageKey, ts: entry.ts || new Date().toISOString(),
  })
  if (error) throw failed(`Failed to add log entry`, error)
}
async function cloudLogDelete(id) {
  const { error } = await supabase.from('log_entries').delete().eq('id', id)
  if (error) throw failed(`Failed to delete log entry`, error)
}

export async function getLogEntries() {
  if (USE_SUPABASE) {
    return cloudRead({
      mirror: 'log', table: 'log_entries', fallback: [], label: 'getLogEntries',
      order: ['ts', 'id'],
      shape: rows => rows.map(r => ({ id:r.id, date:r.date, dateLabel:r.date_label, label:r.label, tag:r.tag, storageKey:r.storage_key, ts:r.ts })),
    })
  }
  return (await lsGet('log')) ?? []
}
export async function addLogEntry(entry) {
  if (USE_SUPABASE) {
    // The id is minted here rather than by the database, so an entry logged
    // offline has a stable identity the moment it exists — which is what lets
    // it be un-logged again before it has ever reached the cloud.
    const row = { ...entry, id: entry.id || newUuid(), ts: entry.ts || new Date().toISOString() }
    await mirrorUpsert('log', row)
    noteWrite({ kind: 'row', table: 'log', id: row.id, before: null, after: row })
    await cloudWrite({ table: 'log_entries', op: 'insert', id: row.id, row }, () => cloudLogInsert(row))
    return
  }
  const all = (await lsGet('log')) ?? []
  // Local-only entries have never carried an id; give new ones one so the
  // version history can take a single entry back out again.
  const row = entry.id ? entry : { ...entry, id: newUuid() }
  await lsSet('log', [...all, row])
  noteWrite({ kind: 'row', table: 'log', id: row.id, before: null, after: row })
}

// Take one log entry out by its id — used when restoring an earlier version.
export async function removeLogEntryById(id) {
  if (USE_SUPABASE) {
    const before = await rowCurrent('log', id)
    await mirrorRemove('log', id)
    if (before) noteWrite({ kind: 'row', table: 'log', id, before, after: null })
    await cloudWrite({ table: 'log_entries', op: 'delete', id }, () => cloudLogDelete(id))
    return
  }
  const all = (await lsGet('log')) ?? []
  const before = all.find(e => e && e.id === id)
  await lsSet('log', all.filter(e => !(e && e.id === id)))
  if (before) noteWrite({ kind: 'row', table: 'log', id, before, after: null })
}

// Apply the "which entries does un-checking this remove?" rule to the local
// mirror, and report the ids it removed. Same precedence as the cloud path:
// entries matching label + storageKey exactly, or failing that the single most
// recent entry carrying that label.
async function removeFromLogMirror(label, storageKey) {
  const rows = await mirrorList('log')
  const exact = rows.filter(r => r && r.label === label && r.storageKey === storageKey)
  let doomed = exact
  if (!doomed.length) {
    const byLabel = rows.filter(r => r && r.label === label)
    const latest = byLabel.sort((a, b) => String(a.ts || '').localeCompare(String(b.ts || '')))[byLabel.length - 1]
    doomed = latest ? [latest] : []
  }
  if (!doomed.length) return []
  const gone = new Set(doomed.map(r => r.id))
  await mirrorPut('log', rows.filter(r => !gone.has(r && r.id)))
  for (const r of doomed) if (r.id != null) noteWrite({ kind: 'row', table: 'log', id: r.id, before: r, after: null })
  return [...gone].filter(id => id != null)
}
// Removes the most recent log entry matching label+storageKey; falls back to
// the most recent entry matching label alone (entries saved without a
// storageKey) — mirrors the exact matching logic the old uncheck handler used.
export async function deleteLogEntry(label, storageKey) {
  if (USE_SUPABASE) {
    await offlineReady()
    // With a network and nothing queued, the cloud is the authority on which
    // rows match — resolve there, exactly as before.
    if (isOnline() && !hasPending('log_entries')) {
      try {
        const { data: exact, error: e1 } = await supabase.from('log_entries')
          .select('id').eq('label', label).eq('storage_key', storageKey)
        if (e1) throw failed(`Failed to look up log entry`, e1)
        if (exact && exact.length > 0) {
          const { error: e2 } = await supabase.from('log_entries').delete().in('id', exact.map(r => r.id))
          if (e2) throw failed(`Failed to delete log entry`, e2)
        } else {
          const { data: latest, error: e3 } = await supabase.from('log_entries')
            .select('id').eq('label', label).order('ts', { ascending:false }).limit(1).maybeSingle()
          if (e3) throw failed(`Failed to look up log entry`, e3)
          if (latest) {
            const { error: e4 } = await supabase.from('log_entries').delete().eq('id', latest.id)
            if (e4) throw failed(`Failed to delete log entry`, e4)
          }
        }
        noteSuccess()
        await removeFromLogMirror(label, storageKey)
        return
      } catch (e) { if (!noteFailure(e)) throw e }
    }
    // No network: the mirror decides which entries go, and each removal is
    // queued by id. Queueing by id (rather than re-running the label lookup on
    // replay) is what makes un-logging an entry that was itself created offline
    // cancel out cleanly — the outbox drops both halves.
    const ids = await removeFromLogMirror(label, storageKey)
    for (const id of ids) await enqueue({ uid: kvUid, table: 'log_entries', op: 'delete', id })
    return
  }
  const all = (await lsGet('log')) ?? []
  const next = all.filter(e => !(e.label === label && e.storageKey === storageKey))
  const next2 = next.length < all.length ? next : all.filter((e, i) => {
    if (e.label !== label) return true
    const laterIdx = all.findIndex((e2, i2) => i2 > i && e2.label === label)
    return laterIdx !== -1
  })
  await lsSet('log', next2)
  if (observing()) {
    const kept = new Set(next2)
    for (const e of all) if (!kept.has(e) && e && e.id != null) noteWrite({ kind: 'row', table: 'log', id: e.id, before: e, after: null })
  }
}

export const getNotes          = () => dbGet('notes').then(v => v ?? '')
export const setNotes          = v  => dbSet('notes', v)
export const getFcProgress     = () => dbGet('fc_progress').then(v => v ?? {})
export const setFcProgress     = v  => dbSet('fc_progress', v)
export const getFcStudied      = () => dbGet('fc_studied').then(v => v ?? {})
export const setFcStudied      = v  => dbSet('fc_studied', v)
export const getScheduledTasks = () => dbGet('scheduled_tasks').then(v => v ?? [])
export const setScheduledTasks = v  => dbSet('scheduled_tasks', v)

// UI preferences (theme, season, background, fonts, view filters, saved colors,
// duration presets…) so a device's look & settings follow you across devices.
// One synced kv_store blob; see src/lib/prefs.js for the localStorage bridge.
export const getUiPrefs = () => dbGet('ui_prefs').then(v => (v && typeof v === 'object') ? v : null)
export const setUiPrefs = v  => dbSet('ui_prefs', v)

// Rich per-commitment content (description + sub-checkboxes), stored as one
// map keyed by commitment id. Kept in kv_store (which every install already
// has) rather than new columns on the commitments table, so it needs no
// schema migration and can't break the core add/edit path. Still cloud-synced.
export const getCommitmentMeta = () => dbGet('commitment_meta').then(v => v ?? {})
export const setCommitmentMeta = (v, prev) => dbMergeSet('commitment_meta', v, prev)

// Thoughts board — a pool of sticky-note thoughts. One kv_store blob (array),
// so no new table. Each note: { id, text, createdAt, x, y, rot, color, scheduled }.
// A note may also carry `photos` (ids of rows in the photo store, see
// lib/photos.js — the images themselves never go in this blob) and `folderId`.
export const getThoughts = () => dbGet('thoughts').then(v => v ?? [])
export const setThoughts = (v, prev) => dbMergeSet('thoughts', v, prev)
// Folders pinned to the Thoughts board. Their own small blob (array), so the
// notes blob keeps holding only notes. Each: { id, name, x, y, createdAt }.
export const getThoughtFolders = () => dbGet('thought_folders').then(v => v ?? [])
export const setThoughtFolders = v  => dbSet('thought_folders', v)

// Classic sticky-note pastels (kept in sync with ThoughtsBoard's own palette).
const THOUGHT_COLORS = ['#FEF3B0', '#FBD1DE', '#C9E7F7', '#D2F0CE', '#F7DDB0', '#E7D6F5', '#FBC9A8']
// Build a fresh sticky note in the exact shape the Thoughts board renders —
// randomly placed + tilted, stamped now, unscheduled. Shared so a note pinned
// from elsewhere (e.g. "Move to Thoughts" on a task) looks native on the board.
export function makeThought(text) {
  return {
    id: 'th-' + Date.now(),
    text: (text || '').trim(),
    createdAt: new Date().toISOString(),
    x: 3 + Math.random() * 66,
    y: 3 + Math.random() * 80,
    rot: -7 + Math.random() * 14,
    color: THOUGHT_COLORS[Math.floor(Math.random() * THOUGHT_COLORS.length)],
    scheduled: false,
  }
}
// Pin a new thought to the board and persist it. Returns the created note.
export async function addThought(text) {
  const note = makeThought(text)
  const cur = await getThoughts()
  await setThoughts([note, ...(cur || [])])
  return note
}

// Recurring occurrence exceptions — one shared, cloud-synced map marking which
// individual instances of a recurring task have been skipped/removed on a given
// date. Key: "<recurringId>@<YYYY-MM-DD>" → true. Replaces the old per-device,
// per-view localStorage deletion lists (vivian_deleted_*, vivian_week_deleted),
// so hiding one occurrence on Today/Week/Calendar hides it on all three, on
// every device. Kept in kv_store (a blob) so it needs no schema migration.
export const getRecurringExceptions = () => dbGet('recurring_exceptions').then(v => v ?? {})
export const setRecurringExceptions = v  => dbSet('recurring_exceptions', v)

// Recurrence rule extras (frequency, interval, monthly day) keyed by recurring
// task id. Kept in a kv_store blob rather than new recurring_tasks columns, so
// richer repeat rules (daily / weekly-every-N / monthly) need no schema
// migration — mirrors how commitment_meta carries extra commitment fields.
// Shape: { [recurringId]: { freq:'daily'|'weekly'|'monthly'|'yearly', interval:N, monthDay:D } }.
export const getRecurringMeta = () => dbGet('recurring_meta').then(v => v ?? {})
export const setRecurringMeta = (v, prev) => dbMergeSet('recurring_meta', v, prev)

// ── Routine groups ─────────────────────────────────────────────
// User-defined groups (Morning routine, Night routine, …) that recurring tasks
// can be filed under. Each: { id, name, tint }. A synced kv_store blob (like
// the meta above) so grouping needs no schema migration. Stored under its own
// key — separate from the legacy `routines` item-list blob. `null` → seed.
export const getRoutineGroups = () => dbGet('routine_groups').then(v => Array.isArray(v) ? v : null)
export const setRoutineGroups = v  => dbSet('routine_groups', v)

// ── Subscribed (external) calendars ─────────────────────────────
// Read-only calendar feeds the user subscribes to by ICS URL — e.g. a published
// Apple Family / iCloud calendar. Just the subscription config lives here (one
// synced kv_store blob, no schema migration); the fetched events themselves are
// cached device-local (see src/lib/calendars.js). Each entry:
//   { id, name, url, color, enabled, createdAt }
export const getExternalCalendars = () => dbGet('external_calendars').then(v => Array.isArray(v) ? v : [])
export const setExternalCalendars = v  => dbSet('external_calendars', v)
// Calendars unsubscribed in the last two months, link included, so one can be
// put back from Settings › Calendars (see lib/calendarList.js).
export const getRemovedCalendars = () => dbGet('external_calendars_removed').then(v => Array.isArray(v) ? v : [])
export const setRemovedCalendars = v  => dbSet('external_calendars_removed', v)

// Imported-event adoptions: a map of importedKey → the id of the commitment it
// was copied into when you tapped "Add to my schedule". Kept as its own synced
// blob so an event you adopt on one device reads as adopted on the others (and
// isn't offered for adoption twice).
export const getImportedAdoptions = () => dbGet('imported_adoptions').then(v => (v && typeof v === 'object') ? v : {})
export const setImportedAdoptions = v  => dbSet('imported_adoptions', v)

// ── Manual time logs (Informatics) ─────────────────────────────
// Time the user records by hand for something that didn't run as a timed task —
// "3h on MCAT on Tuesday." Lets the Informatics page answer "how many hours did
// I spend on X" even when nothing had a duration attached. One synced kv_store
// blob (array), no schema migration. Each: { id, date, mins, cat, title, createdAt }.
// When you'd need to be asleep for tomorrow's first thing (lib/mind.js sleepPlan).
// Written by the app; read by the place-hook function, which can then notify you
// if the phone is still in use past it.
export const setSleepPlan = v => dbSet('sleep_plan', v)
// The next time you wake ({ date, at, label, from, title } or null; lib/goodnight.js
// nextWake). Written by the app; read by the wake-alarm function, so a
// Shortcut can set the iPhone alarm while Bloom is closed.
export const setWakeAlarm = v => dbSet('wake_alarm', v)

// Focus Now step times: { runs: [...], subs: { taskId: { stepId: [{ id, text }] } } } (lib/stepTimer.js).
export const getStepTimes = () => dbGet('step_times').then(v => (v && typeof v === 'object') ? { runs: Array.isArray(v.runs) ? v.runs : [], subs: (v.subs && typeof v.subs === 'object') ? v.subs : {}, plans: (v.plans && typeof v.plans === 'object') ? v.plans : {}, manualChecks: (v.manualChecks && typeof v.manualChecks === 'object') ? v.manualChecks : {} } : { runs: [], subs: {}, plans: {}, manualChecks: {} })
// Every write is announced (STEP_TIMES_EVENT, detail { value, from }), so the
// day's checklist and the to-do catcher (lib/useTodoCatcher.js) keep one copy.
export const STEP_TIMES_EVENT = 'bloom-step-times'
// `prev` is what this device showed before the change: only the change is
// saved, laid onto what is saved now, so another device's runs and steps
// stay (dbMergeSet, lib/merge3.js).
export const setStepTimes = (v, from = null, prev) => {
  try { window.dispatchEvent(new CustomEvent(STEP_TIMES_EVENT, { detail: { value: v, from } })) } catch {}
  return dbMergeSet('step_times', v, prev)
}
// When you actually did a timed session, from your own taps in Focus Now or
// Do this now: { 'YYYY-MM-DD': [{ name, start, end, mins, host, at }] }, times
// as HH:MM in your time zone. The MCAT tutor's log lands at its own time; this
// is the time you studied, for the tracker to go by.
export const getStudyTimes = () => dbGet('study_times').then(v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {})
export const setStudyTimes = v  => dbSet('study_times', v)
// Your goals, ranked, for Insights → Goals (lib/compass.js): { goals: [{ id, name, why, words, projects, cats }] }.
export const getCompass = () => dbGet('life_compass').then(v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : null)
export const setCompass = v  => dbSet('life_compass', v)
// The same, for the page that edits them: null only when this account really
// has none. If that can't be told (offline with no copy, or the read failed) it
// throws, so a starting list is never edited and saved over the real one.
export async function readCompass() {
  const saved = await getCompass()
  if (saved) return saved
  const r = await dbGetChanged('life_compass', null)
  if (r.status === 'unchanged') throw new Error('goals could not be read')
  return r.value && typeof r.value === 'object' && !Array.isArray(r.value) ? r.value : null
}
export const getTimeLogs = () => dbGet('time_logs').then(v => Array.isArray(v) ? v : [])
export const setTimeLogs = v  => dbSet('time_logs', v)

// ── Change history (reversible "recent edits" list, shown in Settings) ──────
// A running list of the user's own add/edit/delete actions on tasks and events,
// each carrying a serializable inverse so a single edit can be undone later —
// long after the transient Ctrl+Z stack is gone. One synced kv_store blob
// (array, newest-first, capped in the app). Each: { id, ts, kind, entity,
// label, undone, inverse }.
export const getChangeHistory = () => dbGet('change_history').then(v => Array.isArray(v) ? v : [])
export const setChangeHistory = v  => dbSet('change_history', v)

// ── Saved tasks ─────────────────────────────────────────
// Reusable, date-less task presets you pick from when creating
// a task so all the preset details (duration, tags, color/icon, description,
// subtasks) auto-fill and you only have to set a start time. One synced
// kv_store blob (array), no schema migration. Each entry:
//   { id, text, durationMins, cat, cats, color, icon, description, subtasks, person, createdAt }
export const getTaskTemplates = () => dbGet('task_templates').then(v => Array.isArray(v) ? v : [])
export const setTaskTemplates = (v, prev) => dbMergeSet('task_templates', v, prev)

// Automatically generated presets live in separate owner-scoped kv rows.
// The existing task_templates array and all user-created presets stay untouched.
const AUTO_SAVED_PREFIX = 'saved-repeat:'
const AUTO_SAVED_LOCAL = 'repeat_saved_rows'
// A 'dismissed' row keeps the name too, so a repeating task with the same name
// never brings back a copy that was deleted (or was never needed).
const repeatPayload = (source, template, name = '') => ({ source, status: template ? 'saved' : 'dismissed', ...(template ? { template } : name ? { name } : {}) })
const repeatCloudRow = (owner, value) => ({ user_id:owner, key:AUTO_SAVED_PREFIX + value.source, value, updated_at:new Date().toISOString() })
const checkRepeatWrite = () => {
  if (USE_SUPABASE && (!kvUid || !isOnline() || !isBrowserOnline())) throw new Error('Connect to save changes to this repeating task.')
  return kvUid
}
const localRepeatRows = () => {
  const raw = localStorage.getItem('vivian_' + AUTO_SAVED_LOCAL)
  return raw ? JSON.parse(raw) : []
}
const saveLocalRepeatRows = rows => localStorage.setItem('vivian_' + AUTO_SAVED_LOCAL, JSON.stringify(rows))
export async function getSavedRepeats() {
  if (!USE_SUPABASE) return localRepeatRows()
  if (!kvUid || !isOnline() || !isBrowserOnline()) return null
  const owner = kvUid
  const { rows, error } = await readTable(supabase, 'kv_store', { columns: 'key, value', order: ['key'],
    where: q => q.eq('user_id', owner).like('key', AUTO_SAVED_PREFIX + '%') })
  if (owner !== kvUid) return null
  if (error) throw failed('Could not read saved repeating tasks', error)
  return rows.map(r => r.value).filter(v => v?.source && (v.status === 'saved' || v.status === 'dismissed'))
}
export async function confirmedRepeatChecks(candidates) {
  const owner = checkRepeatWrite()
  if (!USE_SUPABASE) return candidates
  const confirmed = new Set()
  const keys = candidates.flatMap(({ task, days }) => days.map(day => day + '_' + task.id))
  for (let i = 0; i < keys.length; i += 100) {
    const { data, error } = await supabase.from('task_completions').select('storage_key,done')
      .eq('user_id', owner).in('storage_key', keys.slice(i, i + 100))
    if (owner !== kvUid) return []
    if (error) throw failed('Could not confirm the repeating task checkmarks', error)
    for (const row of data || []) if (row.done === true) confirmed.add(row.storage_key)
  }
  return candidates.filter(({ task, days }) => days.filter(day => confirmed.has(day + '_' + task.id)).length >= 3)
}
// `covered` ({ source, name }) are repeating tasks that get no copy: their name
// is saved already. They are stored as dismissed, so they never get one later.
export async function insertSavedRepeat(templates, covered = []) {
  const owner = checkRepeatWrite()
  const values = [...templates.map(t => repeatPayload(t.sourceRecurringId, t)), ...covered.map(c => repeatPayload(c.source, null, c.name))]
  if (!values.length) return
  if (!USE_SUPABASE) {
    const before = localRepeatRows()
    const existing = new Set(before.map(r => r.source))
    saveLocalRepeatRows([...before, ...values.filter(v => !existing.has(v.source))])
    return
  }
  const { error } = await supabase.from('kv_store').upsert(values.map(v => repeatCloudRow(owner, v)), {
    onConflict:'user_id,key', ignoreDuplicates:true,
  })
  if (error) throw failed('Could not save repeating tasks', error)
}
export async function suppressSavedRepeat(source, name = '') {
  const owner = checkRepeatWrite()
  const value = repeatPayload(source, null, name)
  if (!USE_SUPABASE) {
    saveLocalRepeatRows([...localRepeatRows().filter(r => r.source !== source), value])
    return value
  }
  const { error } = await supabase.from('kv_store').upsert(repeatCloudRow(owner, value), { onConflict:'user_id,key' })
  if (error) throw failed('Could not remove the saved repeating task', error)
  return owner === kvUid ? value : null
}
// Undo of a removal: the copy is written back whole, whatever its row says now.
export async function restoreSavedRepeat(source, template) {
  const owner = checkRepeatWrite()
  const value = repeatPayload(source, template)
  if (!USE_SUPABASE) {
    saveLocalRepeatRows([...localRepeatRows().filter(r => r.source !== source), value])
    return value
  }
  const { error } = await supabase.from('kv_store').upsert(repeatCloudRow(owner, value), { onConflict:'user_id,key' })
  if (error) throw failed('Could not put the saved repeating task back', error)
  return owner === kvUid ? value : null
}
export async function updateSavedRepeat(source, template) {
  const owner = checkRepeatWrite()
  const value = repeatPayload(source, template)
  if (!USE_SUPABASE) {
    const before = localRepeatRows()
    if (!before.some(r => r.source === source && r.status === 'saved')) return null
    saveLocalRepeatRows(before.map(r => r.source === source ? value : r))
    return value
  }
  const { data, error } = await supabase.from('kv_store')
    .update({ value, updated_at:new Date().toISOString() })
    .eq('user_id', owner).eq('key', AUTO_SAVED_PREFIX + source).eq('value->>status', 'saved').select('value').maybeSingle()
  if (error) throw failed('Could not update the saved repeating task', error)
  return owner === kvUid ? data?.value || null : null
}

// ── Label meta (record-folder links + custom task fields) ───────
// The extras that turn a plain label into a record label: which tracker
// folders it files into, and the fields it adds to the add-task sheet. Keyed by
// label (category) id, in one synced kv_store blob so it needs no migration of
// the categories table. See src/lib/labels.js for the shape and helpers.
export const getLabelMeta = () => dbGet('label_meta').then(v => (v && typeof v === 'object') ? v : {})
export const setLabelMeta = v  => dbSet('label_meta', v)

// ── Trackers (custom folders in the Insights tab) ───────────────
// User-created record folders — a B&B, a rental, freelance work, mileage… Each
// folder holds hours worked and money spent, attributed to people, so it can be
// summarized and exported (PDF / CSV) for tax records. Stored as per-user
// kv_store blobs (arrays) — low-volume, edited a few entries at a time, so a
// whole-array write per change is fine (same pattern as time_logs / thoughts)
// and it needs no new tables beyond the accounts migration. Shapes:
// The user defines each folder's OWN fields (a driving trip can carry a money-out
// for gas, a time value, and a mileage number all in one entry), and can set a
// money + time budget so the summary shows profit, spend, and what's left.
//   folder: { id, name, icon, color, createdAt, fields:[{id,type,name}], budgetMoney, budgetHours }
//   person: { id, folderId, name, role, color, createdAt }
//   entry:  { id, folderId, date, values:{ [fieldId]: value }, createdAt }
// A `receipt`-type field's value is a small downscaled JPEG data URL (see
// lib/trackers.js compressImage). Field types: moneyIn, moneyOut, hours, number,
// category, text, person, receipt (see lib/trackers.js FIELD_TYPES).
export const getTrackerFolders = () => dbGet('tracker_folders').then(v => Array.isArray(v) ? v : [])
export const setTrackerFolders = v  => dbSet('tracker_folders', v)
export const getTrackerPeople  = () => dbGet('tracker_people').then(v => Array.isArray(v) ? v : [])
export const setTrackerPeople  = v  => dbSet('tracker_people', v)
export const getTrackerEntries = () => dbGet('tracker_entries').then(v => Array.isArray(v) ? v : [])
export const setTrackerEntries = v  => dbSet('tracker_entries', v)
// Remembered field values the user has typed, so text/category inputs can offer
// them again. Shape: { [folderId]: { [fieldId]: string[] } }
export const getTrackerCats = () => dbGet('tracker_cats').then(v => (v && typeof v === 'object') ? v : {})
export const setTrackerCats = v  => dbSet('tracker_cats', v)

// ── Wellness (mood check-ins, status effects, companion game) ───
// The gamified mental-health + physical-condition tab. Four synced kv_store
// blobs, so the whole feature needs no schema migration and rides the same
// cross-device sync as everything else. `photos` on a check-in or an episode is
// a list of ids, never image data — see the wellness-photo rows below:
//   • wellness_checkins — [{ date:'YYYY-MM-DD', mood:1..5, energy:1..5, note, photos:[id], ts }]
//   • wellness_effects  — the user's DnD-style condition definitions (null → seed)
//   • wellness_episodes — [{ id, effectId, start:ISO, end:ISO|null, note, photos:[id] }] on/off spans
//   • wellness_game     — { xp, petals, streak, best, lastCheckIn, companionName, … }
export const getWellnessCheckins = () => dbGet('wellness_checkins').then(v => Array.isArray(v) ? v : [])
export const setWellnessCheckins = v  => dbSet('wellness_checkins', v)
export const getWellnessEffects  = () => dbGet('wellness_effects').then(v => Array.isArray(v) ? v : null)
export const setWellnessEffects  = v  => dbSet('wellness_effects', v)
export const getWellnessEpisodes = () => dbGet('wellness_episodes').then(v => Array.isArray(v) ? v : [])
export const setWellnessEpisodes = v  => dbSet('wellness_episodes', v)
export const getWellnessGame     = () => dbGet('wellness_game').then(v => (v && typeof v === 'object') ? v : null)
export const setWellnessGame     = v  => dbSet('wellness_game', v)
// The user's emotion palette customisations: { custom:[{id,name,color}], hidden:[id], folders:{id:name} }.
// `custom` are emotions they've added; `hidden` are ids removed from the picker
// (built-in or custom) — kept as a list so tagged clouds still resolve them.
export const getWellnessEmotions = () => dbGet('wellness_emotions').then(v => ({
  custom: (v && Array.isArray(v.custom)) ? v.custom : [],
  hidden: (v && Array.isArray(v.hidden)) ? v.hidden : [],
  folders: (v && v.folders && typeof v.folders === 'object') ? v.folders : {},
}))
export const setWellnessEmotions = v  => dbSet('wellness_emotions', v)
// "Treasures" — a keepsake photo + description the user pins to a day, shown
// with that day's cloud. One synced kv_store blob (array); images are stored
// downscaled as data URLs. Each: { id, date, image, desc, ts }.
export const getWellnessTreasures = () => dbGet('wellness_treasures').then(v => Array.isArray(v) ? v : [])
export const setWellnessTreasures = v  => dbSet('wellness_treasures', v)
// ── Wellness photos (ONE kv_store row per image) ────────────────
// A photo attached to a mood moment or a condition episode is deliberately NOT
// stored inside wellness_checkins / wellness_episodes. Those two blobs are
// rewritten in full on every single log, so an inlined image would be
// re-serialized, re-uploaded and re-queued in the offline outbox on every
// later check-in too — a blob that grows without bound and gets heavier to
// write the more you use it.
//
// Instead each image gets its own row, `wellness_photo_<id>`, and the check-in
// or episode carries only the id string. Attaching a photo is one new row;
// nothing that already exists is rewritten, the hot blobs stay exactly as small
// as they are today, and reading a photo is lazy — it happens only when a
// moment is actually opened, through the same batched kv reader as everything
// else. No new table, no bucket, no migration.
//   value: { v: 1, data: 'data:image/jpeg;base64,…', ts: ISO }
// Deleting writes `null`, which reads back exactly like a row that never
// existed — the same non-destructive shape every other absent key has.
export const wellnessPhotoKey = id => `wellness_photo_${id}`
export const getWellnessPhoto = id => dbGet(wellnessPhotoKey(id))
export const setWellnessPhoto = (id, v) => dbSet(wellnessPhotoKey(id), v)
// ── When you go quiet (the blob's absence rule) ─────────────────
// Two small synced blobs behind the catch-up nudge (see lib/absence.js):
//   • wellness_rules    — { enabled, hours, skipSleep, sleepStart, sleepEnd, … }
//     the rule itself: how long away, measured in waking hours, before the blob
//     asks. Synced so the rule you set on your laptop holds on your phone.
//   • wellness_presence — { seen: epochMs, handled: 'gap-…' }
//     when the app last had you, and the last absence you answered or declined.
//     It rides the cloud as well as localStorage precisely so a night spent on
//     one device isn't read as absence by another.
export const getWellnessRules    = () => dbGet('wellness_rules').then(v => (v && typeof v === 'object') ? v : null)
export const setWellnessRules    = v  => dbSet('wellness_rules', v)
export const getWellnessPresence = () => dbGet('wellness_presence').then(v => (v && typeof v === 'object') ? v : null)
export const setWellnessPresence = v  => dbSet('wellness_presence', v)
// What Bloom asks about and what you answered: late nights, missed things,
// your own word for a day, the morning session (see lib/mind.js).
export const getWellnessMind = () => dbGet('wellness_mind').then(v => (v && typeof v === 'object') ? v : null)
export const setWellnessMind = (v, prev) => dbMergeSet('wellness_mind', v, prev, m => (m?.outfits ? { ...m, outfits: onOneDay(m.outfits) } : m))
// The Voyage meta-game state (unlocked planets, collected specimens, ship). One
// synced kv_store blob; see src/lib/space.js. `null` → seed a fresh voyage.
export const getWellnessSpace = () => dbGet('wellness_space').then(v => (v && typeof v === 'object') ? v : null)
export const setWellnessSpace = v  => dbSet('wellness_space', v)
// Custom-art overrides — { assetId: dataURL } uploaded by the owner (see
// src/lib/art.js). One synced kv_store blob.
export const getArtOverrides = () => dbGet('art_overrides').then(v => (v && typeof v === 'object') ? v : {})
export const setArtOverrides = v  => dbSet('art_overrides', v)

// ── Classes ────────────────────────────────────────────────────
// The study tables (classes / weeks / flashcards / files) let the database
// generate their ids. A row created offline can't wait for that, so it mints a
// uuid instead — valid for a uuid column and valid text for a text one, which
// keeps the offline path correct without assuming which the install uses.
async function cloudClassInsert(cls) {
  const { data, error } = await supabase.from('classes').insert(cls).select().single()
  if (error) throw failed(`Failed to add class`, error)
  return data
}
async function cloudClassDelete(id) {
  const { error } = await supabase.from('classes').delete().eq('id', id)
  if (error) throw failed(`Failed to delete class`, error)
}

export async function getClasses() {
  if (USE_SUPABASE) {
    return cloudRead({
      mirror: 'classes', table: 'classes', fallback: [], label: 'getClasses',
      shape: rows => rows.sort(by('sort_order')),
    })
  }
  return (await lsGet('classes')) ?? []
}
export async function addClass(cls) {
  if (USE_SUPABASE) {
    const row = { ...cls, id: cls.id || newUuid(), created_at: cls.created_at || new Date().toISOString() }
    const { queued, result } = await cloudWrite(
      { table: 'classes', op: 'insert', id: row.id, row },
      () => cloudClassInsert(row),
    )
    const created = queued ? row : result
    await mirrorUpsert('classes', created)
    return created
  }
  const all = (await lsGet('classes')) ?? []
  const created = { ...cls, id: 'cls-' + Date.now(), created_at: new Date().toISOString() }
  await lsSet('classes', [...all, created])
  return created
}
export async function deleteClass(id) {
  if (USE_SUPABASE) {
    await cloudWrite({ table: 'classes', op: 'delete', id }, () => cloudClassDelete(id))
    await mirrorRemove('classes', id)
    return
  }
  const all = (await lsGet('classes')) ?? []
  await lsSet('classes', all.filter(c => c.id !== id))
}

// ── Weeks / Folders (supports parent_id for nesting) ───────────
async function cloudWeekInsert(week) {
  const { data, error } = await supabase.from('study_weeks').insert(week).select().single()
  if (error) throw failed(`Failed to add folder`, error)
  return data
}
async function cloudWeekDelete(id) {
  const { error } = await supabase.from('study_weeks').delete().eq('id', id)
  if (error) throw failed(`Failed to delete folder`, error)
}

// Weeks are read per (class, parent), so each of those slices gets its own
// mirror key — the same split the localStorage fallback already uses.
const weekMirror = (classId, parentId) => parentId ? `subweeks:${parentId}` : `weeks:${classId}`

export async function getWeeks(classId, parentId = null) {
  if (USE_SUPABASE) {
    return cloudRead({
      mirror: weekMirror(classId, parentId), table: 'study_weeks', fallback: [], label: 'getWeeks',
      // parentId null = top-level, parentId = UUID = sub-folders
      where: q => (parentId === null ? q.eq('class_id', classId).is('parent_id', null) : q.eq('class_id', classId).eq('parent_id', parentId)),
      shape: rows => rows.sort(by('sort_order')),
    })
  }
  // localStorage: key encodes both classId and parentId
  const key = parentId ? `subweeks_${parentId}` : `weeks_${classId}`
  return (await lsGet(key)) ?? []
}
export async function addWeek(week) {
  if (USE_SUPABASE) {
    const row = { ...week, id: week.id || newUuid(), created_at: week.created_at || new Date().toISOString() }
    const { queued, result } = await cloudWrite(
      { table: 'study_weeks', op: 'insert', id: row.id, row },
      () => cloudWeekInsert(row),
    )
    const created = queued ? row : result
    await mirrorUpsert(weekMirror(week.class_id, week.parent_id ?? null), created)
    return created
  }
  const parentId = week.parent_id ?? null
  const key = parentId ? `subweeks_${parentId}` : `weeks_${week.class_id}`
  const all = (await lsGet(key)) ?? []
  const created = { ...week, id: 'wk-' + Date.now(), created_at: new Date().toISOString() }
  await lsSet(key, [...all, created])
  return created
}
export async function deleteWeek(id, classId, parentId = null) {
  if (USE_SUPABASE) {
    await cloudWrite({ table: 'study_weeks', op: 'delete', id }, () => cloudWeekDelete(id))
    await mirrorRemove(weekMirror(classId, parentId), id)
    return
  }
  const key = parentId ? `subweeks_${parentId}` : `weeks_${classId}`
  const all = (await lsGet(key)) ?? []
  await lsSet(key, all.filter(w => w.id !== id))
}

// ── Flashcards ─────────────────────────────────────────────────
async function cloudCardsUpsert(cards) {
  const { data, error } = await supabase.from('flashcards').upsert(cards, { onConflict: 'id' }).select()
  if (error) throw error
  return data
}
async function cloudCardDelete(id) {
  const { error } = await supabase.from('flashcards').delete().eq('id', id)
  if (error) throw failed(`Failed to delete card`, error)
}

export async function getCards(weekId) {
  if (USE_SUPABASE) {
    return cloudRead({
      mirror: 'cards:' + weekId, table: 'flashcards', fallback: [], label: 'getCards',
      where: q => q.eq('week_id', weekId), shape: rows => rows.sort(by('created_at')),
    })
  }
  return (await lsGet('cards_'+weekId)) ?? []
}
export async function importCards(cards) {
  if (USE_SUPABASE) {
    const rows = cards.map(c => ({ ...c, id: c.id || newUuid() }))
    // Each card queues on its own id, so re-importing or editing the same card
    // offline collapses to one write instead of a growing pile.
    const { queued, result } = await cloudWrite(
      { table: 'flashcards', op: 'upsert-many', id: rows.map(r => r.id).join(','), row: { cards: rows } },
      () => cloudCardsUpsert(rows),
    )
    const saved = queued ? rows : result
    const byWeekMirror = {}
    ;(saved || []).forEach(c => { (byWeekMirror[c.week_id] ||= []).push(c) })
    for (const [wid, wCards] of Object.entries(byWeekMirror)) {
      for (const card of wCards) await mirrorUpsert('cards:' + wid, card)
    }
    return saved
  }
  const byWeek = {}
  cards.forEach(c => { if (!byWeek[c.week_id]) byWeek[c.week_id] = []; byWeek[c.week_id].push(c) })
  for (const [wid, wCards] of Object.entries(byWeek)) {
    const existing = (await lsGet('cards_'+wid)) ?? []
    const merged = [...existing.filter(e => !wCards.find(n => n.id === e.id)), ...wCards]
    await lsSet('cards_'+wid, merged)
  }
  return cards
}
export async function updateCard(card) {
  if (USE_SUPABASE) {
    const row = { ...card, id: card.id || newUuid() }
    const { queued, result } = await cloudWrite(
      { table: 'flashcards', op: 'upsert', id: row.id, row },
      async () => {
        const { data, error } = await supabase.from('flashcards').upsert(row, { onConflict: 'id' }).select().single()
        if (error) throw error
        return data
      },
    )
    const saved = queued ? row : result
    await mirrorUpsert('cards:' + saved.week_id, saved)
    return saved
  }
  const all = (await lsGet('cards_'+card.week_id)) ?? []
  const next = all.map(c => c.id === card.id ? card : c)
  await lsSet('cards_'+card.week_id, next)
  return card
}

// ── Quick Links (Google Drive shortcuts) ───────────────────────
export const getQuickLinks = () => dbGet('quick_links').then(v => v ?? [])
export const setQuickLinks = v  => dbSet('quick_links', v)

export async function deleteCard(id, weekId) {
  if (USE_SUPABASE) {
    await cloudWrite({ table: 'flashcards', op: 'delete', id }, () => cloudCardDelete(id))
    await mirrorRemove('cards:' + weekId, id)
    return
  }
  const all = (await lsGet('cards_'+weekId)) ?? []
  await lsSet('cards_'+weekId, all.filter(c => c.id !== id))
}

// ── Files ──────────────────────────────────────────────────────
// Upload a file's bytes and record it. Shared by the online path and by outbox
// replay — a file picked with no network is held in IndexedDB (which stores
// File objects natively) and uploaded for real when the connection returns.
async function cloudFileUpload({ id, weekId, file, path, addedDate }) {
  const { error: upErr } = await supabase.storage.from('study-files').upload(path, file, { upsert: true })
  if (upErr) throw upErr
  const { data: urlData } = supabase.storage.from('study-files').getPublicUrl(path)
  const record = {
    id, week_id: weekId, file_name: file.name, storage_path: path,
    file_url: urlData.publicUrl, file_size: Math.round(file.size/1024), added_date: addedDate,
  }
  const { data, error } = await supabase.from('study_files').insert(record).select().single()
  if (error) throw failed(`Failed to record file`, error)
  return data
}
async function cloudFileDelete(id, storagePath) {
  if (storagePath) await supabase.storage.from('study-files').remove([storagePath])
  const { error } = await supabase.from('study_files').delete().eq('id', id)
  if (error) throw failed(`Failed to delete file`, error)
}

export async function getFiles(weekId) {
  if (USE_SUPABASE) {
    return cloudRead({
      mirror: 'files:' + weekId, table: 'study_files', fallback: [], label: 'getFiles',
      where: q => q.eq('week_id', weekId), shape: rows => rows.sort(by('created_at')),
    })
  }
  return (await lsGet('files_'+weekId)) ?? []
}
export async function uploadFile(weekId, file) {
  const addedDate = new Date().toISOString().split('T')[0]
  if (USE_SUPABASE) {
    const id = newUuid()
    const path = `${weekId}/${Date.now()}_${file.name}`
    const { queued, result } = await cloudWrite(
      { table: 'study_files', op: 'upload', id, row: { id, weekId, file, path, addedDate } },
      () => cloudFileUpload({ id, weekId, file, path, addedDate }),
    )
    // Queued: the row exists locally right away, just without a public URL —
    // the file isn't downloadable until it has actually been uploaded. The next
    // read after the outbox drains picks up the real URL.
    const record = queued
      ? { id, week_id: weekId, file_name: file.name, storage_path: path, file_url: null,
          file_size: Math.round(file.size/1024), added_date: addedDate, pending_upload: true }
      : result
    await mirrorUpsert('files:' + weekId, record)
    return record
  }
  // localStorage fallback: store metadata only (no file contents — too large)
  // File won't be downloadable but will persist across reloads
  const record = {
    id: 'f-'+Date.now(), week_id: weekId, file_name: file.name,
    file_url: null, file_size: Math.round(file.size/1024), added_date: addedDate,
  }
  const all = (await lsGet('files_'+weekId)) ?? []
  await lsSet('files_'+weekId, [...all, record])
  return record
}
export const getRoutineLog    = () => dbGet('routine_log').then(v => v ?? {})
export const setRoutineLog    = v  => dbSet('routine_log', v)

export async function deleteStudyFile(id, weekId, storagePath) {
  if (USE_SUPABASE) {
    await cloudWrite(
      { table: 'study_files', op: 'delete', id, row: { storagePath } },
      () => cloudFileDelete(id, storagePath),
    )
    await mirrorRemove('files:' + weekId, id)
    return
  }
  const all = (await lsGet('files_'+weekId)) ?? []
  await lsSet('files_'+weekId, all.filter(f => f.id !== id))
}

// ── Commitments ──────────────────────────────────────────────────
function commitmentFromDb(row) {
  return {
    id: row.id, text: row.text, date: row.date, time: row.time,
    prepMin: row.prep_min, durationMins: row.duration_mins,
    cat: row.cat, person: row.person, done: row.done, createdAt: row.created_at,
  }
}
const COMMITMENT_FIELD_MAP = { prepMin:'prep_min', durationMins:'duration_mins', createdAt:'created_at' }
// The columns the commitments table actually has. Anything else on a task
// (a note, a colour…) lives in commitment_meta; sending it here makes the
// whole insert fail ("Could not find the 'note' column"), so it is dropped.
const COMMITMENT_COLUMNS = new Set(['id', 'text', 'date', 'time', 'prep_min', 'duration_mins', 'cat', 'person', 'done', 'created_at', 'updated_at'])
export function commitmentChangesToDb(changes) {
  const out = {}
  for (const [k, v] of Object.entries(changes)) {
    const col = COMMITMENT_FIELD_MAP[k] || k
    if (!COMMITMENT_COLUMNS.has(col)) continue
    // `cat` is NOT NULL in the DB — an uncategorized task stores '' instead.
    out[col] = (k === 'cat' && v == null) ? '' : v
  }
  return out
}
// The raw commitment writes — shared by the online path and by outbox replay.
export function isCommitmentIdConflict(error) {
  return error?.code === '23505' && /commitments_pkey/.test(String(error.message))
}

async function cloudCommitmentInsert(row) {
  const { data, error } = await supabase.from('commitments')
    .insert(commitmentChangesToDb(row)).select().single()
  if (error) throw failed(`Failed to add commitment`, error)
  return commitmentFromDb(data)
}
async function cloudCommitmentUpdate(id, changes) {
  const patch = commitmentChangesToDb(changes)
  // Nothing in the change is a column: read the row back instead of sending an empty update.
  const { data, error } = Object.keys(patch).length
    ? await supabase.from('commitments').update(patch).eq('id', id).select().single()
    : await supabase.from('commitments').select().eq('id', id).single()
  if (error) throw failed(`Failed to update commitment`, error)
  return commitmentFromDb(data)
}
async function cloudCommitmentDelete(id) {
  const { error } = await supabase.from('commitments').delete().eq('id', id)
  if (error) throw failed(`Failed to delete commitment`, error)
}

export async function getCommitments() {
  if (USE_SUPABASE) {
    return cloudRead({
      mirror: 'commitments', table: 'commitments', fallback: [], label: 'getCommitments',
      shape: rows => rows.map(commitmentFromDb),
    })
  }
  return (await lsGet('commitments')) ?? []
}
async function addCommitmentUnrecorded(c) {
  if (USE_SUPABASE) {
    // `cat` is NOT NULL in the DB, but a task can legitimately have no category
    // (we don't force a label anymore). Store '' — the UI reads that as "no
    // category" — so an uncategorized task still saves.
    // The id is generated here when the caller didn't supply one: commitments
    // use a text primary key, so a task created offline gets its final identity
    // immediately and never has to be re-keyed after it syncs.
    const row = {
      ...c,
      id: c.id || localId('c-'),
      cat: c.cat || '',
      createdAt: c.createdAt || new Date().toISOString(),
    }
    const { queued, result } = await cloudWrite(
      { table: 'commitments', op: 'insert', id: row.id, row },
      () => cloudCommitmentInsert(row),
    )
    const created = queued ? row : result
    await mirrorUpsert('commitments', created, 'id', true)
    return created
  }
  await lsMutate('commitments', all => {
    if (all.some(row => row.id === c.id)) {
      throw failed('Failed to add commitment', { code: '23505', message: 'duplicate key violates commitments_pkey' })
    }
    return [...all, c]
  }, [])
  return c
}
async function updateCommitmentUnrecorded(id, changes) {
  if (USE_SUPABASE) {
    const { queued, result } = await cloudWrite(
      { table: 'commitments', op: 'update', id, changes },
      () => cloudCommitmentUpdate(id, changes),
    )
    const updated = queued ? (await mirrorPatch('commitments', id, changes)) || { id, ...changes } : result
    if (!queued) await mirrorUpsert('commitments', updated)
    return updated
  }
  const next = await lsMutate('commitments', all => all.map(c => c.id===id ? { ...c, ...changes } : c), [])
  return next.find(c => c.id===id)
}
async function deleteCommitmentUnrecorded(id) {
  if (USE_SUPABASE) {
    await cloudWrite(
      { table: 'commitments', op: 'delete', id },
      () => cloudCommitmentDelete(id),
    )
    await mirrorRemove('commitments', id)
    return
  }
  await lsMutate('commitments', all => all.filter(c => c.id !== id), [])
}

// A picker is a snapshot. Never delete a task another device just scheduled
// or finished. Check this in the DELETE itself, not before an unguarded write.
async function deleteInboxCommitmentUnrecorded(id) {
  const changed = () => new Error('This task is no longer in Inbox.')
  if (USE_SUPABASE) {
    // Do not turn this into an unconditional queued delete when offline.
    const { data, error } = await supabase.from('commitments').delete()
      .eq('id', id).is('date', null).eq('done', false).select('id')
    if (error) throw failed('Failed to remove Inbox task', error)
    if (!data?.length) throw changed()
    await mirrorRemove('commitments', id)
    return
  }
  await lsMutate('commitments', all => {
    const row = all.find(c => c.id === id)
    if (!row || row.date || row.done) throw changed()
    return all.filter(c => c.id !== id)
  }, [])
}

// ── Vacations / time-off blocks ──────────────────────────────────
function vacationFromDb(row) {
  return { id: row.id, label: row.label, startDate: row.start_date, endDate: row.end_date }
}
async function cloudVacationInsert(v) {
  const { data, error } = await supabase.from('vacations')
    .insert({ id: v.id, label: v.label, start_date: v.startDate, end_date: v.endDate }).select().single()
  if (error) throw failed(`Failed to add vacation`, error)
  return vacationFromDb(data)
}
async function cloudVacationDelete(id) {
  const { error } = await supabase.from('vacations').delete().eq('id', id)
  if (error) throw failed(`Failed to delete vacation`, error)
}

export async function getVacations() {
  if (USE_SUPABASE) {
    return cloudRead({
      mirror: 'vacations', table: 'vacations', fallback: [], label: 'getVacations',
      shape: rows => rows.map(vacationFromDb),
    })
  }
  return (await lsGet('vacations')) ?? []
}
async function addVacationUnrecorded(v) {
  if (USE_SUPABASE) {
    const row = { ...v, id: v.id || localId('vac-') }
    const { queued, result } = await cloudWrite(
      { table: 'vacations', op: 'insert', id: row.id, row },
      () => cloudVacationInsert(row),
    )
    const created = queued ? row : result
    await mirrorUpsert('vacations', created)
    return created
  }
  const all = (await lsGet('vacations')) ?? []
  await lsSet('vacations', [...all, v])
  return v
}
async function deleteVacationUnrecorded(id) {
  if (USE_SUPABASE) {
    await cloudWrite({ table: 'vacations', op: 'delete', id }, () => cloudVacationDelete(id))
    await mirrorRemove('vacations', id)
    return
  }
  const all = (await lsGet('vacations')) ?? []
  await lsSet('vacations', all.filter(v => v.id !== id))
}

// ── Multi-day events (colored spans that don't block tasks) ──────
function eventFromDb(row) {
  return {
    id: row.id, label: row.label, startDate: row.start_date, endDate: row.end_date,
    allDay: row.all_day, startTime: row.start_time, endTime: row.end_time,
    color: row.color || '#7C9CBF', icon: row.icon || '',
  }
}
async function cloudEventInsert(e) {
  const { data, error } = await supabase.from('events').insert({
    id: e.id, label: e.label, start_date: e.startDate, end_date: e.endDate,
    all_day: e.allDay !== false, start_time: e.allDay === false ? (e.startTime || null) : null,
    end_time: e.allDay === false ? (e.endTime || null) : null,
    color: e.color || '#7C9CBF', icon: e.icon || null,
  }).select().single()
  if (error) throw failed(`Failed to add event`, error)
  return eventFromDb(data)
}
async function cloudEventDelete(id) {
  const { error } = await supabase.from('events').delete().eq('id', id)
  if (error) throw failed(`Failed to delete event`, error)
}

export async function getEvents() {
  if (USE_SUPABASE) {
    return cloudRead({
      mirror: 'events', table: 'events', fallback: [], label: 'getEvents',
      shape: rows => rows.map(eventFromDb),
    })
  }
  return (await lsGet('events')) ?? []
}
async function addEventUnrecorded(e) {
  if (USE_SUPABASE) {
    const row = { ...e, id: e.id || localId('ev-') }
    const { queued, result } = await cloudWrite(
      { table: 'events', op: 'insert', id: row.id, row },
      () => cloudEventInsert(row),
    )
    // The queued shape is normalized the same way eventFromDb would, so a
    // calendar band drawn offline looks identical once it syncs.
    const created = queued
      ? { ...row, allDay: row.allDay !== false, color: row.color || '#7C9CBF', icon: row.icon || '' }
      : result
    await mirrorUpsert('events', created)
    return created
  }
  const all = (await lsGet('events')) ?? []
  await lsSet('events', [...all, e])
  return e
}
async function deleteEventUnrecorded(id) {
  if (USE_SUPABASE) {
    await cloudWrite({ table: 'events', op: 'delete', id }, () => cloudEventDelete(id))
    await mirrorRemove('events', id)
    return
  }
  const all = (await lsGet('events')) ?? []
  await lsSet('events', all.filter(e => e.id !== id))
}

// ── Recurring Tasks (editable schedule templates) ───────────────
// One row per task. Every task is a plain "label"+"note" pair; "tag" is kept
// as an alias of "cat" on the returned object since some UI code reads either
// name. The table's `type` and `carry` columns are leftovers from the old
// Week-tab split (a week task kept its text in `text`, with a carry-forward
// flag) — the app no longer distinguishes the two, so reads ignore both and
// writes always send the one surviving shape. Rows still tagged 'week' from
// before read back as ordinary tasks: their text is already in `label`.
function recurringTaskFromDb(row) {
  return {
    id: row.id, days: row.days || [], cat: row.cat, tag: row.cat,
    startDate: row.start_date, endDate: row.end_date, createdAt: row.created_at,
    label: row.label, note: row.note || '',
  }
}
export function recurringTaskToDb(task) {
  return {
    id: task.id, type: 'today', cat: task.cat || task.tag || 'lab',
    days: task.days || [], start_date: task.startDate || null, end_date: task.endDate || null,
    // `text` covers legacy week-shaped items still coming from the one-time
    // localStorage migration; everything in the app writes `label`.
    label: task.label != null ? task.label : (task.text || ''),
    note: task.note || null,
    carry: false,
  }
}
async function cloudRecurringInsert(task) {
  const { data, error } = await supabase.from('recurring_tasks').insert(recurringTaskToDb(task)).select().single()
  if (error) throw failed(`Failed to add recurring task`, error)
  return recurringTaskFromDb(data)
}
async function cloudRecurringUpdate(id, task) {
  const { data, error } = await supabase.from('recurring_tasks').update(recurringTaskToDb(task)).eq('id', id).select().single()
  if (error) throw failed(`Failed to update recurring task`, error)
  return recurringTaskFromDb(data)
}
async function cloudRecurringDelete(id) {
  const { error } = await supabase.from('recurring_tasks').delete().eq('id', id)
  if (error) throw failed(`Failed to delete recurring task`, error)
}
async function cloudRecurringClear() {
  const { error } = await supabase.from('recurring_tasks').delete().not('id', 'is', null)
  if (error) throw failed(`Failed to clear recurring tasks`, error)
}

// A recurring row round-tripped through the DB shape, so a template created
// offline carries exactly the fields the rest of the app expects (notably the
// `tag` alias of `cat`, and normalized day/date defaults).
const recurringLocalShape = task => recurringTaskFromDb({ ...recurringTaskToDb(task), created_at: new Date().toISOString() })

export async function getRecurringTasks() {
  if (USE_SUPABASE) {
    return cloudRead({
      mirror: 'recurring_tasks', table: 'recurring_tasks', fallback: [], label: 'getRecurringTasks',
      shape: rows => rows.map(recurringTaskFromDb),
    })
  }
  return (await lsGet('recurring_tasks_v2')) ?? []
}
async function addRecurringTaskUnrecorded(task) {
  if (USE_SUPABASE) {
    const row = { ...task, id: task.id || localId('r-') }
    const { queued, result } = await cloudWrite(
      { table: 'recurring_tasks', op: 'insert', id: row.id, row },
      () => cloudRecurringInsert(row),
    )
    const created = queued ? recurringLocalShape(row) : result
    await mirrorUpsert('recurring_tasks', created)
    return created
  }
  const all = (await lsGet('recurring_tasks_v2')) ?? []
  await lsSet('recurring_tasks_v2', [...all, task])
  return task
}
async function updateRecurringTaskUnrecorded(id, task) {
  if (USE_SUPABASE) {
    // A recurring update replaces the whole template rather than patching
    // fields, so it queues as an insert-shaped op keyed on the same id — the
    // coalescer then folds repeated edits of one template into a single write.
    const row = { ...task, id }
    const { queued, result } = await cloudWrite(
      { table: 'recurring_tasks', op: 'update', id, changes: row },
      () => cloudRecurringUpdate(id, row),
    )
    const updated = queued ? recurringLocalShape(row) : result
    await mirrorUpsert('recurring_tasks', updated)
    return updated
  }
  const all = (await lsGet('recurring_tasks_v2')) ?? []
  const next = all.map(t => t.id===id ? task : t)
  await lsSet('recurring_tasks_v2', next)
  return task
}
async function deleteRecurringTaskUnrecorded(id) {
  if (USE_SUPABASE) {
    await cloudWrite({ table: 'recurring_tasks', op: 'delete', id }, () => cloudRecurringDelete(id))
    await mirrorRemove('recurring_tasks', id)
    return
  }
  const all = (await lsGet('recurring_tasks_v2')) ?? []
  await lsSet('recurring_tasks_v2', all.filter(t => t.id !== id))
}
async function clearRecurringTasksUnrecorded() {
  if (USE_SUPABASE) {
    await cloudWrite({ table: 'recurring_tasks', op: 'clear', id: '*' }, () => cloudRecurringClear())
    await mirrorPut('recurring_tasks', [])
    return
  }
  await lsSet('recurring_tasks_v2', [])
}

// ── Categories (shared task categories — user-editable) ─────────
// Real per-row table. Commitments and recurring tasks both reference a
// category by id, so making these first-class rows means adding/renaming/
// recoloring one is a single atomic operation and shows up everywhere.
function categoryFromDb(row) {
  return { id: row.id, label: row.label, color: row.color, icon: row.icon || '', sortOrder: row.sort_order }
}
// Category changes map to explicit column names, so the mapping is shared by
// the online path and by outbox replay rather than being rebuilt in each.
function categoryChangesToDb(changes) {
  const out = {}
  if ('label' in changes)     out.label = changes.label
  if ('color' in changes)     out.color = changes.color
  if ('icon' in changes)      out.icon = changes.icon || null
  if ('sortOrder' in changes) out.sort_order = changes.sortOrder
  return out
}
async function cloudCategoryInsert(cat) {
  const { data, error } = await supabase.from('categories')
    .insert({ id: cat.id, label: cat.label, color: cat.color, icon: cat.icon || null, sort_order: cat.sortOrder ?? 0 }).select().single()
  if (error) throw failed(`Failed to add category`, error)
  return categoryFromDb(data)
}
async function cloudCategoryUpdate(id, changes) {
  const { data, error } = await supabase.from('categories').update(categoryChangesToDb(changes)).eq('id', id).select().single()
  if (error) throw failed(`Failed to update category`, error)
  return categoryFromDb(data)
}
async function cloudCategoryDelete(id) {
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error) throw failed(`Failed to delete category`, error)
}

export async function getCategories() {
  if (USE_SUPABASE) {
    return cloudRead({
      mirror: 'categories', table: 'categories', fallback: [], label: 'getCategories',
      shape: rows => rows.sort(by('sort_order')).map(categoryFromDb),
    })
  }
  return (await lsGet('categories')) ?? []
}
async function addCategoryUnrecorded(cat) {
  // The name is display text, not identity. A name-derived id can collide
  // with a row this device hasn't synced (or another device's new label).
  // Restoring a saved row deliberately passes its original id.
  const row = { ...cat, id: cat.id || 'cat-' + newUuid(), icon: cat.icon || '', sortOrder: cat.sortOrder ?? 0 }
  if (USE_SUPABASE) {
    const { queued, result } = await cloudWrite(
      { table: 'categories', op: 'insert', id: row.id, row },
      () => cloudCategoryInsert(row),
    )
    const created = queued ? row : result
    await mirrorUpsert('categories', created)
    return created
  }
  const all = (await lsGet('categories')) ?? []
  await lsSet('categories', [...all, row])
  return row
}
async function updateCategoryUnrecorded(id, changes) {
  if (USE_SUPABASE) {
    const { queued, result } = await cloudWrite(
      { table: 'categories', op: 'update', id, changes },
      () => cloudCategoryUpdate(id, changes),
    )
    const updated = queued ? (await mirrorPatch('categories', id, changes)) || { id, ...changes } : result
    if (!queued) await mirrorUpsert('categories', updated)
    return updated
  }
  const all = (await lsGet('categories')) ?? []
  const next = all.map(c => c.id===id ? { ...c, ...changes } : c)
  await lsSet('categories', next)
  return next.find(c => c.id===id)
}
async function deleteCategoryUnrecorded(id) {
  if (USE_SUPABASE) {
    await cloudWrite({ table: 'categories', op: 'delete', id }, () => cloudCategoryDelete(id))
    await mirrorRemove('categories', id)
    return
  }
  const all = (await lsGet('categories')) ?? []
  await lsSet('categories', all.filter(c => c.id !== id))
}

// ── Journaled row writes ────────────────────────────────────────
// The public add/update/delete for each row table: the write itself, plus a
// note to the version history of the row as it was and as it became.
function recordedAdd(table, run) {
  return async (row, ...rest) => {
    const created = await run(row, ...rest)
    if (created && created.id != null) noteWrite({ kind: 'row', table, id: created.id, before: null, after: created })
    return created
  }
}
function recordedChange(table, run, removes = false) {
  return async (id, ...rest) => {
    const before = observing() ? await rowCurrent(table, id) : undefined
    const out = await run(id, ...rest)
    // Only a row this device actually had is worth a note: an update or delete
    // of a row it has never seen has no "before" a restore could return to.
    if (before) {
      const after = removes ? null : ((await rowCurrent(table, id)) ?? out ?? null)
      noteWrite({ kind: 'row', table, id, before, after })
    }
    return out
  }
}
export const addCommitment    = recordedAdd('commitments', addCommitmentUnrecorded)
export const updateCommitment = recordedChange('commitments', updateCommitmentUnrecorded)
export const deleteCommitment = recordedChange('commitments', deleteCommitmentUnrecorded, true)
export const deleteInboxCommitment = recordedChange('commitments', deleteInboxCommitmentUnrecorded, true)
export const addVacation      = recordedAdd('vacations', addVacationUnrecorded)
export const deleteVacation   = recordedChange('vacations', deleteVacationUnrecorded, true)
export const addEvent         = recordedAdd('events', addEventUnrecorded)
export const deleteEvent      = recordedChange('events', deleteEventUnrecorded, true)
export const addRecurringTask    = recordedAdd('recurring_tasks', addRecurringTaskUnrecorded)
export const updateRecurringTask = recordedChange('recurring_tasks', updateRecurringTaskUnrecorded)
export const deleteRecurringTask = recordedChange('recurring_tasks', deleteRecurringTaskUnrecorded, true)
export async function clearRecurringTasks() {
  const before = observing() ? await rowsCurrent('recurring_tasks') : undefined
  await clearRecurringTasksUnrecorded()
  for (const r of before || []) if (r && r.id != null) noteWrite({ kind: 'row', table: 'recurring_tasks', id: r.id, before: r, after: null })
}
export const addCategory    = recordedAdd('categories', addCategoryUnrecorded)
export const updateCategory = recordedChange('categories', updateCategoryUnrecorded)
export const deleteCategory = recordedChange('categories', deleteCategoryUnrecorded, true)

// ── Restoring an earlier version ────────────────────────────────
// Put one kv value, row or check-off back the way the version history says it
// was. Each goes through the ordinary write above — mirror first, then the
// cloud or the outbox — so a restore syncs to every device like any edit, and
// is itself journaled (a restore can be restored away).
export async function restoreKv(key, value) {
  await dbSet(key, value)
}
export async function restoreCompletion(storageKey, done) {
  await setCompletion(storageKey, !!done)
}
const withoutId = ({ id, ...rest }) => rest
export async function restoreRow(table, id, row) {
  const cur = await rowCurrent(table, id)
  const exists = !!cur
  if (!row && !exists) return
  if (row && cur && JSON.stringify(cur) === JSON.stringify({ ...cur, ...row })) return
  switch (table) {
    case 'commitments':
      if (!row) return deleteCommitment(id)
      return exists ? updateCommitment(id, withoutId(row)) : addCommitment({ ...row, id })
    case 'categories':
      if (!row) return deleteCategory(id)
      return exists ? updateCategory(id, withoutId(row)) : addCategory({ ...row, id })
    case 'recurring_tasks':
      if (!row) return deleteRecurringTask(id)
      return exists ? updateRecurringTask(id, { ...row, id }) : addRecurringTask({ ...row, id })
    case 'events':
      if (exists) await deleteEvent(id)
      if (row) await addEvent({ ...row, id })
      return
    case 'vacations':
      if (exists) await deleteVacation(id)
      if (row) await addVacation({ ...row, id })
      return
    case 'log':
      if (exists) await removeLogEntryById(id)
      if (row) await addLogEntry({ ...row, id })
      return
    default:
      console.warn('[storage] restoreRow: unknown table', table)
  }
}

// ── Outbox replay ───────────────────────────────────────────────
// The one function that knows how to send a queued write to the cloud. It runs
// once per op, oldest first, when the connection returns — see src/lib/offline.js.
//
// Every branch calls the same raw cloud helper the online path uses, so a write
// made offline lands exactly as it would have if the network had been there.
// Throwing a transport error keeps the op (and everything after it) queued;
// throwing anything else discards it, so the queue can never wedge behind one
// permanently-rejected write.

// Two rejections are not really failures when replaying an edit made minutes or
// days ago, and treating them as such would discard the user's work for nothing:
//   • PGRST116 — "no rows": the row was deleted elsewhere, so an update or a
//     delete of it has already achieved what it was asking for.
//   • 23505 — duplicate key: an insert that in fact reached the server before
//     the connection dropped. The row exists; that's the desired end state.
const MISSING_ROW = 'PGRST116'
const DUPLICATE_KEY = '23505'
async function tolerate(codes, run) {
  try { return await run() }
  catch (e) {
    const code = (e && (e.code || e.details?.code)) || ''
    const msg = String((e && e.message) || '')
    if (codes.includes(code) || codes.some(c => msg.includes(c))) return null
    if (codes.includes(MISSING_ROW) && /no rows|0 rows|results contain 0 rows/i.test(msg)) return null
    if (codes.includes(DUPLICATE_KEY) && /duplicate key|already exists/i.test(msg)) return null
    throw e
  }
}

// The smallest request that proves the server is reachable (and the sign-in
// works): one key name from this account's kv_store.
if (USE_SUPABASE) registerProbe(async () => {
  const { error } = await supabase.from('kv_store').select('key').limit(1)
  if (error) throw error
})

if (USE_SUPABASE) registerReplay(async op => {
  switch (op.table) {
    case 'kv_store': {
      await cloudKvSet(op.row.key, op.row.value)
      // Now that the value really is in the cloud, record its signature so the
      // next identical save is correctly skipped.
      wsigSet(op.row.key, stableSignature(JSON.stringify(op.row.value)))
      return
    }
    case 'task_completions':
      return cloudCompletionSet(op.row.storageKey, op.row.done, !!op.row.keep)

    case 'log_entries':
      if (op.op === 'insert') return tolerate([DUPLICATE_KEY], () => cloudLogInsert(op.row))
      return cloudLogDelete(op.id)

    case 'commitments':
      if (op.op === 'insert') return tolerate([DUPLICATE_KEY], () => cloudCommitmentInsert(op.row))
      if (op.op === 'update') return tolerate([MISSING_ROW], () => cloudCommitmentUpdate(op.id, op.changes))
      return cloudCommitmentDelete(op.id)

    case 'vacations':
      if (op.op === 'insert') return tolerate([DUPLICATE_KEY], () => cloudVacationInsert(op.row))
      return cloudVacationDelete(op.id)

    case 'events':
      if (op.op === 'insert') return tolerate([DUPLICATE_KEY], () => cloudEventInsert(op.row))
      return cloudEventDelete(op.id)

    case 'recurring_tasks':
      if (op.op === 'insert') return tolerate([DUPLICATE_KEY], () => cloudRecurringInsert(op.row))
      if (op.op === 'update') return tolerate([MISSING_ROW], () => cloudRecurringUpdate(op.id, op.changes))
      if (op.op === 'clear')  return cloudRecurringClear()
      return cloudRecurringDelete(op.id)

    case 'categories':
      if (op.op === 'insert') return tolerate([DUPLICATE_KEY], () => cloudCategoryInsert(op.row))
      if (op.op === 'update') return tolerate([MISSING_ROW], () => cloudCategoryUpdate(op.id, op.changes))
      return cloudCategoryDelete(op.id)

    case 'classes':
      if (op.op === 'insert') return tolerate([DUPLICATE_KEY], () => cloudClassInsert(op.row))
      return cloudClassDelete(op.id)

    case 'study_weeks':
      if (op.op === 'insert') return tolerate([DUPLICATE_KEY], () => cloudWeekInsert(op.row))
      return cloudWeekDelete(op.id)

    case 'flashcards':
      if (op.op === 'upsert-many') return cloudCardsUpsert(op.row.cards)
      if (op.op === 'upsert') {
        const { error } = await supabase.from('flashcards').upsert(op.row, { onConflict: 'id' })
        if (error) throw error
        return
      }
      return cloudCardDelete(op.id)

    case 'study_files':
      if (op.op === 'upload') return tolerate([DUPLICATE_KEY], () => cloudFileUpload(op.row))
      return cloudFileDelete(op.id, op.row && op.row.storagePath)

    default:
      // An op from a newer version of the app than this tab is running. Skipping
      // it is safer than guessing; the newer tab will replay it correctly.
      console.warn('[storage] unknown queued write, skipping:', op.table, op.op)
      return
  }
})
