// src/lib/placeHooks.js
// ─────────────────────────────────────────────────────────────
// Check-ins from iPhone Shortcuts automations.
//
// Bloom can only see your location while it's open. A Shortcuts automation
// ("When I leave Maple Court → run Bloom check-in") runs in the background,
// so Bloom can know where you were all day and when a located block really
// started and ended. The check-in link carries your private key and the
// phone's location (the older per-item arrive/leave links carry an item id);
// the place-hook function turns each into a place_events row (see
// supabase_place_hooks.sql), and Bloom reads those rows here.
// ─────────────────────────────────────────────────────────────
import { readKept } from './kept.js'
import { setCoverage } from './coverage.js'
import { supabase, supabaseUrl } from './storage.js'

export const placeHooksAvailable = !!supabase

function newKey() {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

// Your key, made the first time it's asked for. `fresh` replaces it, which
// retires every link made with the old one.
export async function getPlaceHookKey({ fresh = false } = {}) {
  if (!supabase) throw new Error('Arrive/leave links need the cloud account.')
  if (!fresh) {
    const { data, error } = await supabase.from('place_hook_keys').select('key').maybeSingle()
    if (error) throw new Error(error.message)
    if (data?.key) return data.key
  }
  const key = newKey()
  const { data: { user } } = await supabase.auth.getUser()
  const { error } = await supabase.from('place_hook_keys').upsert({ user_id: user?.id, key, created_at: new Date().toISOString() })
  if (error) throw new Error(error.message)
  return key
}

// OwnTracks (the app that reports where the phone is in the background): the
// URL for its HTTP mode. It posts each location here as JSON.
export function owntracksUrl(key) {
  return `${supabaseUrl}/functions/v1/place-hook?k=${encodeURIComponent(key)}`
}

// "Hey Bloom": the link the Bloom shortcut sends what you said to
// (supabase/functions/hey-bloom). It makes a to-do, on tomorrow unless you
// named a day.
export function heyBloomUrl(key) {
  return `${supabaseUrl}/functions/v1/hey-bloom?k=${encodeURIComponent(key)}`
}

// The next wake time, as text ('7:30 AM', or 'none'), for the Shortcut that
// sets the iPhone alarm (supabase/functions/wake-alarm, ALARM.md).
export function wakeAlarmUrl(key) {
  return `${supabaseUrl}/functions/v1/wake-alarm?k=${encodeURIComponent(key)}`
}

// A phone signal ("an app was opened", "the alarm was stopped"): the link a
// Shortcuts automation opens, so Bloom knows the phone was in use then
// (lib/sleep.js turns these into when you went to bed and got up).
export function signalUrl(key, signal, app = '') {
  return `${supabaseUrl}/functions/v1/place-hook?k=${encodeURIComponent(key)}&s=${encodeURIComponent(signal)}${app.trim() ? `&n=${encodeURIComponent(app.trim())}` : ''}`
}

// The newest location check-in, the newest app signal, and the apps that have
// reported lately, so the setup screen can say whether anything is arriving.
// → { ping: { at } | null, app: { at } | null, apps: [name], error?: string }
export async function fetchLastReceived() {
  if (!supabase) return { ping: null, app: null, apps: [] }
  const [p, g] = await Promise.all([
    supabase.from('place_events').select('at').eq('kind', 'ping').order('at', { ascending: false }).limit(1),
    supabase.from('place_events').select('task_id, at').eq('kind', 'signal').like('task_id', 'open%').order('at', { ascending: false }).limit(300),
  ])
  const error = p.error || g.error
  if (error) return { ping: null, app: null, apps: [], error: error.message }
  const seen = g.data || []
  return {
    ping: p.data?.[0] ? { at: Date.parse(p.data[0].at) } : null,
    app: seen[0] ? { at: Date.parse(seen[0].at) } : null,
    apps: [...new Set(seen.map(r => String(r.task_id).slice(5)).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
  }
}

export function placeHookUrl(key, taskId, kind) {
  const q = new URLSearchParams({ k: key, t: taskId, e: kind })
  return `${supabaseUrl}/functions/v1/place-hook?${q}`
}

// The last couple of weeks of check-ins, arrivals and departures, oldest first.
// `until` (days ago) leaves out the newest, for reading only what came before.
// → { rows, status }: whether they all came is in `status` (lib/paging.js).
export async function fetchPlaceEvents(days = 14, until = 0) {
  if (!supabase) return { rows: [], status: 'complete' }
  const since = new Date(Date.now() - days * 86400000).toISOString()
  const to = until ? new Date(Date.now() - until * 86400000).toISOString() : null
  // New ones are told by their number, not their time: a phone that was offline
  // sends old check-ins late. A few numbers back, in case two landed out of turn.
  const r = await readKept(supabase, 'place_events', { name: until ? 'place_events:older' : 'place_events', columns: 'id, task_id, kind, lat, lng, at', order: ['at', 'id'], key: ['id'], at: 'at', since, to,
    newer: (q, rows) => q.gt('id', rows.reduce((m, x) => Math.max(m, x.id), 0) - 50) })
  if (r.error && !r.notSetUp) console.warn('[Bloom] place events:', r.error.message)
  setCoverage(until ? 'place_events:older' : 'place_events', { status: r.status, rows: r.rows.length, total: r.total })
  return r
}

// Only where the phone was, two months back: enough trips to know how long one
// normally takes (lib/leaveTimes.js), without the app signals, which are most of the rows.
export async function fetchCheckins(days = 60) {
  if (!supabase) return { rows: [], status: 'complete' }
  const r = await readKept(supabase, 'place_events', { name: 'place_events:pings', columns: 'id, task_id, kind, lat, lng, at', order: ['at', 'id'], key: ['id'], at: 'at',
    since: new Date(Date.now() - days * 86400000).toISOString(), only: (q) => q.eq('kind', 'ping'),
    newer: (q, rows) => q.gt('id', rows.reduce((m, x) => Math.max(m, x.id), 0) - 50) })
  if (r.error && !r.notSetUp) console.warn('[Bloom] check-ins:', r.error.message)
  return r
}

export { placeStamps, checkinStops, locatedStamps } from './placeStamps.js'
