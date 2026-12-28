// src/lib/push.js
// ─────────────────────────────────────────────────────────────
// Background push: the half of the reminder system that arrives even when
// Bloom is fully closed. It complements src/lib/notifications.js (which fires
// while the app is open / on reopen) — here we hand the schedule to the cloud:
//
//   1. Subscribe this device to Web Push (a browser PushSubscription).
//   2. Store that subscription in Supabase (push_subscriptions).
//   3. Whenever reminders change, write the concrete upcoming ones into
//      Supabase (scheduled_pushes).
//
// A scheduled Edge Function (supabase/functions/send-reminders) then delivers
// each reminder at its moment, via the service worker's `push` handler — no
// open tab required. All of this no-ops gracefully when push isn't supported or
// Supabase isn't configured, so the app is unchanged for anyone who skips setup.
//
// The queue is per device, and each device works its own out from what it
// knows. But a change made on one device has to reach the other's queue at
// once, not when that one is next opened: on Dec 28 the phone said "Process
// last week's flow data starting now" at 9:34 for a task moved to 11:34 on the
// computer five minutes before ("Not synced with computer bloom"). So every
// device, with push or without, sends the change it made to the account's
// other push devices (queueChanges), and the task Focus is timing is shared
// too (shareUnderWay), so the hold on the alerts after it is the same
// everywhere and isn't undone from the computer.
// ─────────────────────────────────────────────────────────────

import { supabase, isUsingSupabase, stableSignature, dbGetChanged, dbSet } from './storage.js'
import { readTable } from './paging.js'
import { buildScheduledPushes, queueChanges, BG_PUSH_KEY, HOLD_FOR_MS, setUnderWay, setUnderWayAfar } from './notifications.js'

// The VAPID public key identifies our push sender. It is NOT a secret (it ships
// to every browser), so it can live in the code; an env var can override it.
// The matching *private* key lives only as a Supabase Edge Function secret.
const VAPID_PUBLIC_KEY =
  import.meta.env.VITE_VAPID_PUBLIC_KEY ||
  'BOzhhdVPYiXuL08Y1WB6y09vKPfoL5PymZNL9ijlMKzVZJgyG4hmpCYFxcnnIS71mO9sInzMs3LBKad6YaBbwgc'

// notifications.js reads the same flag, to stay quiet here when the cloud speaks.
const ENABLED_KEY = BG_PUSH_KEY
const DEVICE_KEY = 'vivian_device_id'

// A stable per-device id so a browser/phone owns exactly one subscription row
// and its own queue of reminders.
function deviceId() {
  let id = null
  try { id = localStorage.getItem(DEVICE_KEY) } catch {}
  if (!id) {
    id = (crypto?.randomUUID?.() || 'dev-' + Math.random().toString(36).slice(2) + Date.now())
    try { localStorage.setItem(DEVICE_KEY, id) } catch {}
  }
  return id
}

// This device's id when background push is on, so a server-side job (the AI
// assistant reading a screenshot after the app closed) can say it's done.
export function pushDeviceId() {
  return backgroundPushEnabled() && pushSupported() ? deviceId() : null
}

// True where real background push can work: a service worker, the Push API, a
// configured VAPID key, and Supabase to coordinate through.
export function pushSupported() {
  return typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    !!VAPID_PUBLIC_KEY &&
    isUsingSupabase
}

export function backgroundPushEnabled() {
  try { return localStorage.getItem(ENABLED_KEY) === '1' } catch { return false }
}
function setEnabledFlag(on) {
  try { on ? localStorage.setItem(ENABLED_KEY, '1') : localStorage.removeItem(ENABLED_KEY) } catch {}
}

// VAPID keys are base64url; the Push API wants a Uint8Array.
function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function readyRegistration() {
  if (!('serviceWorker' in navigator)) return null
  try { return await navigator.serviceWorker.ready } catch { return null }
}

// Every device of this account that gets pushes (its row in push_subscriptions),
// asked for at most every few minutes. This device is among them once push is
// on here. Nothing when signed out: the rows are the account's own.
const DEVICES_MS = 5 * 60 * 1000
let devices = { at: 0, list: [] }
async function pushDevices() {
  if (!supabase) return []
  if (Date.now() - devices.at < DEVICES_MS) return devices.list
  // A handful of rows, read to its end like every list (lib/paging.js).
  let r
  try { r = await readTable(supabase, 'push_subscriptions', { columns: 'device_id', order: ['device_id'] }) } catch { return devices.list }
  if (r.status !== 'complete') return devices.list
  devices = { at: Date.now(), list: [...new Set((r.rows || []).map(x => x.device_id).filter(Boolean))] }
  return devices.list
}
const forgetDevices = () => { devices = { at: 0, list: [] } }

// Subscribe (or reuse an existing subscription) and store it in Supabase.
// Returns the PushSubscription, or null on failure.
async function subscribeAndStore() {
  const reg = await readyRegistration()
  if (!reg || !reg.pushManager) return null
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    })
  }
  if (!supabase) return sub
  const { error } = await supabase.from('push_subscriptions').upsert({
    device_id: deviceId(),
    subscription: sub.toJSON(),
    updated_at: new Date().toISOString(),
  })
  if (error) { console.warn('[push] store subscription failed:', error.message); return null }
  forgetDevices()
  return sub
}

// Turn on background push for this device. Caller must already hold Notification
// permission ('granted'). Returns true on success.
export async function enableBackgroundPush(events, commitments, recurring = []) {
  if (!pushSupported()) return false
  const sub = await subscribeAndStore()
  if (!sub) return false
  setEnabledFlag(true)
  await syncScheduledPushes(events, commitments, recurring)
  return true
}

// Turn it off: drop the subscription (which cascades to this device's queued
// reminders) and unsubscribe the browser.
export async function disableBackgroundPush() {
  setEnabledFlag(false)
  try {
    const reg = await readyRegistration()
    const sub = reg && reg.pushManager && await reg.pushManager.getSubscription()
    if (sub) await sub.unsubscribe()
  } catch {}
  if (supabase) {
    try { await supabase.from('push_subscriptions').delete().eq('device_id', deviceId()) } catch {}
    forgetDevices()
  }
}

// Called on app load when background push is already on: make sure the stored
// subscription still matches this browser's (the browser can silently rotate
// it), re-storing it if so. Cheap and idempotent.
export async function ensureBackgroundPush() {
  if (!backgroundPushEnabled() || !pushSupported()) return
  try { await subscribeAndStore() } catch (e) { console.warn('[push] ensure failed:', e) }
}

// Debounced form of syncScheduledPushes. The App re-runs the reminder sync on
// every task/event edit; each run rewrites this device's whole future push
// queue (a delete + bulk upsert). A burst of edits therefore hammered the DB
// with full-queue rewrites. Collapsing them into one write after the edits
// settle is strictly safe — the sync is idempotent, it always replaces the
// entire future queue — and cuts that write IO sharply.
let scheduledPushTimer = null, scheduledPushArgs = null
export function syncScheduledPushesDebounced(events, commitments, recurring = [], wait = 1500) {
  if (!supabase || !isUsingSupabase) return
  scheduledPushArgs = [events, commitments, recurring]
  if (scheduledPushTimer) clearTimeout(scheduledPushTimer)
  scheduledPushTimer = setTimeout(flushScheduledPushes, wait)
}
// A change made just before Bloom goes to the back (a task moved, then the
// phone locked) is written now rather than when the page next wakes, which on
// a phone can be hours later: the wait is cut short on the way out.
function flushScheduledPushes() {
  if (scheduledPushTimer) clearTimeout(scheduledPushTimer)
  scheduledPushTimer = null
  const args = scheduledPushArgs
  scheduledPushArgs = null
  if (args) syncScheduledPushes(...args)
}
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushScheduledPushes() })
  window.addEventListener('pagehide', flushScheduledPushes)
}

// Signature of the future queue we last successfully wrote this session, so a
// rebuild that comes out identical can skip the delete+upsert entirely. Starts
// null on each load, so the queue is still authoritatively re-asserted once per
// session before dedup kicks in.
let lastQueueSig = null
// Every reminder this device last worked out, by tag, push or no push here:
// what differs next time is the change that goes to the account's other devices.
let lastRows = null
// Up to this many tags in one delete, to keep the request a sane size.
const CHUNK = 100
export async function syncScheduledPushes(events, commitments, recurring = []) {
  if (!supabase || !isUsingSupabase) return
  const mine = backgroundPushEnabled() && pushSupported() ? deviceId() : null
  const now = Date.now()
  const rows = buildScheduledPushes(events, commitments, recurring)
  try {
    // The change made here goes to the account's other push devices: a task
    // moved or checked off on the computer changes the phone's reminders now,
    // not when the phone is next opened. Only the change travels. The rest of
    // another device's queue is its own, worked out from what it alone knows
    // (an arrival its location saw). The first time through there is nothing
    // to compare with, so nothing is sent.
    const others = (await pushDevices()).filter(d => d !== mine)
    if (others.length && lastRows) {
      const { changed, removed } = queueChanges(lastRows, rows, now)
      for (const dev of others) {
        for (let i = 0; i < removed.length; i += CHUNK) {
          const { error } = await supabase.from('scheduled_pushes').delete().eq('device_id', dev).in('tag', removed.slice(i, i + CHUNK))
          if (error) console.warn('[push] clearing another device\'s reminders failed:', error.message)
        }
        if (changed.length) {
          const { error } = await supabase.from('scheduled_pushes')
            .upsert(changed.map(r => ({ ...r, device_id: dev, sent: false })), { onConflict: 'device_id,tag' })
          if (error) console.warn('[push] queueing for another device failed:', error.message)
        }
      }
    }
    lastRows = rows
    if (!mine) return
    const own = rows.map(r => ({ ...r, device_id: mine, sent: false }))
    // Skip the whole delete+upsert when the queue we'd write is identical to the
    // one we last wrote. The App re-runs the reminder sync on every task/event/
    // meta edit, but most edits don't change the timed-reminder set at all
    // (checking off an un-timed task, editing notes, a foreground resync) —
    // rewriting a byte-identical queue only burns write IO. The operation is
    // idempotent (it always replaces the entire future queue), so skipping an
    // identical rewrite leaves the DB in exactly the same state.
    const sig = stableSignature(JSON.stringify(own))
    if (sig === lastQueueSig) return
    const nowISO = new Date(now).toISOString()
    // Clear the still-future queue for this device, then write the current set.
    // Past-but-undelivered rows are left alone so a just-due reminder isn't
    // dropped before the next Edge Function run picks it up.
    await supabase.from('scheduled_pushes')
      .delete().eq('device_id', mine).eq('sent', false).gt('at', nowISO)
    if (own.length) {
      const { error } = await supabase.from('scheduled_pushes')
        .upsert(own, { onConflict: 'device_id,tag' })
      // Don't record the signature on a failed write, so the next sync retries.
      if (error) { console.warn('[push] queue reminders failed:', error.message); return }
    }
    lastQueueSig = sig
  } catch (e) {
    console.warn('[push] syncScheduledPushes failed:', e)
  }
}

// ── What Focus is timing, known on every device ────────────────
// Today says which task Focus is timing (lib/notifications.js setUnderWay), so
// the alerts for it and for what comes after it wait. Your other devices have
// to hear it too: otherwise the computer reads the plan as it stands and, when
// something about those tasks changes (the morning moves), writes their alerts
// back onto the phone's queue above. So it is kept in the account as well
// (under_way), refreshed while it lasts and cleared when it ends; another
// device takes it in with pullUnderWay, with the stamp it was said at, so it
// lapses there the way it does here (HOLD_FOR_MS).
const UNDER_WAY_KEY = 'under_way'
let saidUnderWay = null
export function shareUnderWay(u) {
  setUnderWay(u)
  if (!supabase || !isUsingSupabase) return
  const next = u && u.id && u.date && Number.isFinite(u.start) ? { id: u.id, date: u.date, start: u.start, at: Date.now() } : null
  const was = saidUnderWay
  const same = (!next && !was) || (next && was && next.id === was.id && next.date === was.date && next.start === was.start && next.at - was.at < HOLD_FOR_MS / 3)
  if (same) return
  saidUnderWay = next
  // What this device said may have come back to it as another device's word
  // (the pull below); its own newer word replaces that at once.
  if (was) setUnderWayAfar(null)
  dbSet(UNDER_WAY_KEY, next).catch(() => {})
}
let underWaySeen = null
export async function pullUnderWay() {
  if (!supabase || !isUsingSupabase) return
  try {
    const res = await dbGetChanged(UNDER_WAY_KEY, underWaySeen)
    if (res.status === 'absent') setUnderWayAfar(null)
    if (res.status !== 'changed') return
    underWaySeen = res.updatedAt
    setUnderWayAfar(res.value && typeof res.value === 'object' ? res.value : null)
  } catch {}
}
