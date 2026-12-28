// src/lib/notifications.js
// ─────────────────────────────────────────────────────────────
// Reminders for what's coming up.
//
// Bloom already knows your Commitments (dated / timed to-dos) and Events
// (multi-day spans). This turns those into notifications: "tomorrow" and
// "in 1 hour" nudges before each one starts.
//
// How it fires:
//   • Where the browser supports the Notification Triggers API (Chrome/Android
//     and installed PWAs), each upcoming reminder is handed to the OS ahead of
//     time, so it fires at the right moment even if Bloom has been fully closed
//     for days — you no longer have to open the app for a reminder to arrive.
//   • Everywhere else we fall back to the older scheme: a timer fires each
//     reminder while Bloom is open, and on (re)open we "catch up" — anything
//     whose reminder time passed while the app was closed, but whose event is
//     still upcoming, fires right away so you don't miss it.
//   • With background push on (src/lib/push.js), the cloud queue shows every
//     reminder at its moment, open or closed, and the two paths above stay
//     quiet on that device. On Dec 28 "Process last week's flow data starting
//     now" came twice at 9:34: once from the timer here, once as the push.
// Catch-up never announces a moment that is already gone, though: a heads-up is
// only caught up while the thing it points at is still ahead, and an alert for
// the moment itself (a task ending) only within a short grace window. A
// reminder that can't arrive near its own time doesn't arrive at all.
// Each reminder is remembered as "fired" in localStorage so you only ever get
// it once.
// ─────────────────────────────────────────────────────────────

const FIRED_KEY = 'vivian_fired_reminders'
const SETTINGS_KEY = 'vivian_notif_settings'
// Background push is on for this device (src/lib/push.js keeps the flag). The
// cloud queue then shows every reminder at its moment, so Bloom's own timers and
// catch-up stay quiet here: each would otherwise arrive twice.
export const BG_PUSH_KEY = 'vivian_bg_push_enabled'
export function cloudDelivers() { try { return localStorage.getItem(BG_PUSH_KEY) === '1' } catch { return false } }

// The app is served from a sub-path (Vite `base`, e.g. "/bloom/"). Use it
// for the service worker URL and for links opened from a notification.
const BASE = import.meta.env.BASE_URL || '/'

import { playSound } from './sounds.js'
import { MED_CHECK_GRACE_MIN } from './medCheck.js'

// The lead times a user can choose from, in minutes before an item starts.
// Editable in Settings → Reminders; the chosen set is stored per-device.
export const LEAD_OPTIONS = [
  { mins: 0,        label: 'Starting now' },
  { mins: 5,        label: '5 min'  },
  { mins: 15,       label: '15 min' },
  { mins: 45,       label: '45 min' },
  { mins: 60,       label: '1 hour' },
  { mins: 24 * 60,  label: '1 day'  },
  { mins: 7 * 24 * 60, label: '1 week' },
]
// What's on by default (preserves the original "a day + an hour before").
const DEFAULT_LEADS = [24 * 60, 60]

// The resolved default lead-minute list (the user's Settings choice, or the
// built-in default). Exported so the add sheet can *show* what "Default" means
// instead of the opaque word "Default".
export function getDefaultLeads() {
  const raw = getSettings().leads
  return Array.isArray(raw) && raw.length ? raw : DEFAULT_LEADS
}
// A short human label for one lead time in minutes ("1 day", "45 min"). The
// special value 'end' means "when the task ends" rather than a lead before it.
export function leadLabel(mins) {
  if (mins === 'end') return 'when it ends'
  const opt = LEAD_OPTIONS.find(o => o.mins === mins)
  if (opt) return opt.label
  if (mins % (24 * 60) === 0) { const d = mins / (24 * 60); return `${d} day${d > 1 ? 's' : ''}` }
  if (mins % 60 === 0) { const h = mins / 60; return `${h} hr` }
  return `${mins} min`
}
// Turn a set of lead-minute values into a natural phrase, keeping the
// "before" timings together and folding in the "starting now" (0-minute)
// lead as "right when it starts" so nothing reads as "Starting now before".
// e.g. "1 day & 1 hour before", "right when it starts",
// "1 hour before & right when it starts".
export function leadsPhrase(leads, joiner = ' & ') {
  if (!Array.isArray(leads) || !leads.length) return 'No alerts'
  const nums = leads.filter(m => m !== 'end').sort((a, b) => b - a)
  const before = nums.filter(m => m > 0).map(leadLabel)
  const atStart = nums.some(m => m <= 0)
  const atEnd = leads.includes('end')
  const parts = []
  if (before.length) parts.push(before.join(joiner) + ' before')
  if (atStart) parts.push('right when it starts')
  if (atEnd) parts.push('when it ends')
  return parts.join(' & ')
}
// The default lead times as a single readable phrase, e.g. "1 day & 1 hour before".
export function defaultLeadsLabel() {
  return leadsPhrase(getDefaultLeads())
}

// Resolve the saved lead list into schedulable entries. An 'end' entry becomes
// an end-of-task alert (fires at start + duration); the rest are leads before.
function activeLeads() {
  return getDefaultLeads().map(m => m === 'end' ? { end: true, key: 'end' } : { mins: m, key: `m${m}` })
}

// ── Per-item reminder overrides ────────────────────────────────
// A single item (one commitment/event) can opt out of the global lead times
// and use its own. Stored locally, keyed by the item's id — consistent with
// the rest of the reminder system, which is entirely device-local (so this
// needs no database column). An empty array means "no reminders for this one";
// null / missing means "use the global defaults".
const ITEM_REMINDERS_KEY = 'vivian_item_reminders'
export function getItemReminders(id) {
  if (!id) return null
  try {
    const map = JSON.parse(localStorage.getItem(ITEM_REMINDERS_KEY) || '{}')
    return Array.isArray(map[id]) ? map[id] : null
  } catch { return null }
}
export function setItemReminders(id, mins) {
  if (!id) return
  try {
    const map = JSON.parse(localStorage.getItem(ITEM_REMINDERS_KEY) || '{}')
    if (mins == null) delete map[id]
    else map[id] = mins
    localStorage.setItem(ITEM_REMINDERS_KEY, JSON.stringify(map))
  } catch {}
}
// ── Per-item alert sound ───────────────────────────────────────
// Device-local, keyed by item id (like the reminder overrides above). A web
// app can't set the OS push sound, so this only drives the in-app chime that
// plays when a reminder fires while Bloom is open.
const ITEM_SOUNDS_KEY = 'vivian_item_sounds'
export function getItemSound(id) {
  if (!id) return null
  try {
    const map = JSON.parse(localStorage.getItem(ITEM_SOUNDS_KEY) || '{}')
    return map[id] || null
  } catch { return null }
}
export function setItemSound(id, sound) {
  if (!id) return
  try {
    const map = JSON.parse(localStorage.getItem(ITEM_SOUNDS_KEY) || '{}')
    if (!sound) delete map[id]
    else map[id] = sound
    localStorage.setItem(ITEM_SOUNDS_KEY, JSON.stringify(map))
  } catch {}
}

// Leads for a specific item: its override if set, otherwise the global list.
// An 'end' entry becomes an end-of-task alert (fires at start + duration).
function leadsForItem(id, globalLeads) {
  const override = getItemReminders(id)
  if (override) return override.map(m => m === 'end' ? { end: true, key: 'end' } : { mins: m, key: `m${m}` })
  return globalLeads
}

// Reminders more than this far in the future aren't scheduled with a live
// timer (setTimeout gets unreliable over long spans and the tab rarely stays
// open that long). They still fire via catch-up whenever the app is reopened.
const MAX_TIMER_MS = 6 * 60 * 60 * 1000 // 6 hours

// How late a reminder that marks a moment already passed may still arrive.
// Catch-up exists so a reminder isn't lost when Bloom was closed at its moment,
// but an alert only means something near the moment it names: "finishing now"
// hours after the task finished is a notification for a time you didn't ask to
// be notified at. Anything later than this is recorded as handled and stays
// quiet. Wide enough to cover a timer that drifted while the device slept
// through the moment, narrow enough that whatever does fire still reads as now.
const LATE_GRACE_MS = 10 * 60 * 1000 // 10 minutes

// How long a "already fired" record is kept after its reminder leaves the live
// set. Completing a task, hiding an occurrence for the day, or a sync that
// briefly lands without it all drop a reminder out of the set — and forgetting
// that it had fired is how the same alert arrives a second time when the item
// comes back. Long enough that a returning item stays quiet; the record is
// still dropped eventually so the map can't grow forever.
const FIRED_RETENTION_MS = 30 * 24 * 60 * 60 * 1000 // 30 days

let timers = []
let swRegistration = null

// ── Background scheduling (Notification Triggers API) ──────────
// Where supported, a notification can be handed to the OS with a TimestampTrigger
// so it fires at its moment even when the app is fully closed — no push server,
// no open tab required. This is what makes reminders arrive when you haven't
// opened Bloom recently. Feature-detected; everything degrades to the timer +
// catch-up path when it's missing (Safari/iOS, Firefox).
export function triggersSupported() {
  return typeof window !== 'undefined' &&
    'Notification' in window &&
    'showTrigger' in Notification.prototype &&
    typeof window.TimestampTrigger !== 'undefined'
}
// Tags we've scheduled as OS triggers this session, so a later sync can cancel
// any that no longer correspond to a live reminder (deleted/rescheduled items).
const scheduledTriggerTags = new Set()

async function scheduleTriggeredReminder(reminder) {
  if (!swRegistration) return
  try {
    await swRegistration.showNotification(headingFor(reminder, reminder.at), {
      body: reminder.body,
      tag: reminder.id,
      data: { url: reminder.url },
      icon: BASE + 'icon-192.png',
      badge: BASE + 'icon-192.png',
      requireInteraction: false,
      showTrigger: new window.TimestampTrigger(reminder.at),
    })
    scheduledTriggerTags.add(reminder.id)
  } catch (e) {
    // A browser can advertise the API but reject a specific trigger; fall back
    // to the timer path for anything due soon.
    console.warn('[notifications] trigger schedule failed:', e)
  }
}

// Cancel any OS-scheduled (not-yet-fired) reminders whose tag is no longer live
// — e.g. the item was deleted, retimed, or completed since we scheduled it.
async function reconcileTriggered(liveTags) {
  if (!swRegistration || !swRegistration.getNotifications) return
  try {
    const pending = await swRegistration.getNotifications({ includeTriggered: true })
    for (const n of pending) {
      if (n.tag && scheduledTriggerTags.has(n.tag) && !liveTags.has(n.tag)) {
        n.close()
        scheduledTriggerTags.delete(n.tag)
      }
    }
  } catch {}
}

// ── Settings (persisted) ───────────────────────────────────────
// Two halves with different scopes:
//   • `enabled` is device-local (it tracks this device's notification
//     permission/opt-in) and stays in SETTINGS_KEY.
//   • `leads` (the default-alert set) is a shared preference and lives in its
//     own DEFAULT_ALERTS_KEY, which prefs.js syncs across devices — so the
//     alerts you set on one device follow you to the others.
const DEFAULT_ALERTS_KEY = 'bloom_default_alerts'

function readLeads() {
  try {
    const raw = JSON.parse(localStorage.getItem(DEFAULT_ALERTS_KEY) || 'null')
    if (Array.isArray(raw)) return raw
  } catch {}
  // Back-compat: leads used to live inside the settings blob. Migrate the value
  // into its own (synced) key so an existing user's alerts start following them.
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')
    if (s && Array.isArray(s.leads)) {
      try { localStorage.setItem(DEFAULT_ALERTS_KEY, JSON.stringify(s.leads)) } catch {}
      return s.leads
    }
  } catch {}
  return DEFAULT_LEADS
}

export function getSettings() {
  let enabled = false
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')
    if (s && typeof s.enabled === 'boolean') enabled = s.enabled
  } catch {}
  return { enabled, leads: readLeads() }
}
export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch }
  // enabled → device-local; leads → the synced key.
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ enabled: next.enabled })) } catch {}
  if ('leads' in patch) {
    try { localStorage.setItem(DEFAULT_ALERTS_KEY, JSON.stringify(next.leads)) } catch {}
    try { window.dispatchEvent(new Event('bloom-default-alerts')) } catch {}
  }
  return next
}

// ── Capability + permission ─────────────────────────────────────
export function notificationsSupported() {
  return typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator
}

export function permissionState() {
  if (!('Notification' in window)) return 'unsupported'
  return Notification.permission // 'granted' | 'denied' | 'default'
}

export async function requestPermission() {
  if (!('Notification' in window)) return 'unsupported'
  try {
    const res = await Notification.requestPermission()
    return res
  } catch {
    return Notification.permission
  }
}

// ── Service worker registration ─────────────────────────────────
// Also drives auto-update: when a new build is deployed, the new service
// worker installs, activates (it calls skipWaiting), and takes control —
// which fires `controllerchange`, and we reload once so the running app
// swaps to the new bundle. Without this, an installed PWA (especially on
// iOS) can keep showing a stale version after a deploy.
let reloadingForUpdate = false
// Registration is now kicked off at startup (main.jsx) so the offline shell is
// cached whether or not anyone is signed in, and it's still called from the
// notifications panel. Memoized so the second caller joins the first rather
// than stacking a duplicate set of update listeners and heartbeats.
let registerPromise = null
// `midway` says whether something is open on screen that a reload would lose.
export function registerServiceWorker(midway = () => false) {
  if (!registerPromise) registerPromise = doRegisterServiceWorker(midway)
  return registerPromise
}
async function doRegisterServiceWorker(midway) {
  if (!('serviceWorker' in navigator)) return null
  try {
    // Whether this page was already controlled by a worker when it loaded. On a
    // brand-new visit it isn't (controller is null); the first worker to claim
    // the page then fires controllerchange, and we must NOT reload for that —
    // only for a *later* worker swap, which is a genuine deploy update.
    const hadController = !!navigator.serviceWorker.controller

    swRegistration = await navigator.serviceWorker.register(BASE + 'sw.js', { scope: BASE })

    // Reload once when a new deploy's worker takes control of an already
    // controlled page (so the running app swaps onto the fresh bundle).
    // …but never out from under someone who is typing. A reload wipes whatever
    // is in a text box (a half-written thought was lost exactly this way), so
    // while a field has the cursor the update waits: it lands the moment the
    // field is left, the app is put down, or nothing has been typed for a while.
    // With a sheet open (a mood being logged, folders being made) it waits until
    // the sheet is closed, however long that is.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadingForUpdate || !hadController) return
      reloadingForUpdate = true
      const typing = () => {
        const el = document.activeElement
        return !!el && (el.tagName === 'TEXTAREA' || el.isContentEditable || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit)$/i.test(el.type || '')) || el.isContentEditable)
      }
      const go = () => window.location.reload()
      if (!typing() && !midway()) { go(); return }
      let lastKey = Date.now()
      const onKey = () => { lastKey = Date.now() }
      document.addEventListener('input', onKey, true)
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && !midway()) go() })
      const t = setInterval(() => { if (!midway() && (!typing() || Date.now() - lastKey > 120000)) { clearInterval(t); go() } }, 3000)
    })

    // A freshly-found worker sits in "waiting" until it takes control. It's set
    // to skipWaiting on install, but nudge any worker that's already waiting (or
    // becomes ready) so a deploy is picked up without waiting for a natural
    // navigation — this is the difference between "the update shows up on its
    // own" and "the app looks stuck on the old version".
    const promote = (worker) => { try { worker && worker.postMessage({ type: 'skip-waiting' }) } catch {} }
    if (swRegistration.waiting) promote(swRegistration.waiting)
    swRegistration.addEventListener('updatefound', () => {
      const installing = swRegistration.installing
      if (!installing) return
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) promote(installing)
      })
    })

    // Check for a new build now, when the app returns to the foreground (how
    // you'd normally reopen an installed PWA), and on a slow heartbeat so a
    // deploy lands even in a long-lived open tab.
    const checkForUpdate = () => { swRegistration && swRegistration.update().catch(() => {}) }
    checkForUpdate()
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForUpdate()
    })
    setInterval(checkForUpdate, 60 * 1000)

    // Make sure it's active before we try to message it.
    await navigator.serviceWorker.ready
    return swRegistration
  } catch (e) {
    console.warn('[notifications] SW registration failed:', e)
    return null
  }
}

// ── Fired-reminder bookkeeping ─────────────────────────────────
function loadFired() {
  try { return JSON.parse(localStorage.getItem(FIRED_KEY)) || {} } catch { return {} }
}
function saveFired(map) {
  try { localStorage.setItem(FIRED_KEY, JSON.stringify(map)) } catch {}
}

// ── Reminders that aren't a task ───────────────────────────────
// A part of Bloom with a moment of its own to announce (goodnight, five
// minutes before bedtime) hands its reminders in here, ready-made:
//   [{ id, name, body, at (ms), url }]
// They ride along with the rest: fired while Bloom is open, handed to the OS
// or the cloud queue when it can be closed. With no start to count down to,
// one that is missed is not caught up later.
export const EXTRA_REMINDERS_EVENT = 'bloom-extra-reminders'
const extraReminders = new Map()
export function setExtraReminders(source, list) {
  const next = (list || []).filter(r => r && r.id && Number.isFinite(r.at))
  const sig = JSON.stringify(next)
  if (sig === JSON.stringify(extraReminders.get(source) || [])) return
  if (next.length) extraReminders.set(source, next); else extraReminders.delete(source)
  try { window.dispatchEvent(new Event(EXTRA_REMINDERS_EVENT)) } catch {}
}

// ── You're in the middle of something ──────────────────────────
// Vivian (2026-12-28), of "Walk Prince starting now" and "Rise and Shine
// finishing now" on her phone while Focus had her on Dental hygiene with four
// steps to go: "I'm still clearly not able to do that or wanting to do that
// yet". Bloom could see that. So while Focus is timing a task (Today says so
// here: { id, date, start }), nothing is said about it, or about what comes
// after it that day and isn't pinned: their times are moving with it (lib/
// slideDay.js runsIntoTargets), and an alert for a moved time is noise. The
// alerts come once it's done, at the times things have then. Today says it
// again every few minutes while it's still so; after HOLD_FOR_MS without a word
// (Bloom put away mid-task) the hold lapses, and the plan speaks again.
export const HOLD_FOR_MS = 15 * 60 * 1000
let underWay = null        // what Today on this device says
let underWayAfar = null    // what another device said (src/lib/push.js pullUnderWay)
export function setUnderWay(u) {
  const next = u && u.id && u.date && Number.isFinite(u.start) ? { id: u.id, date: u.date, start: u.start, at: Date.now() } : null
  const same = (!next && !underWay) || (next && underWay && next.id === underWay.id && next.date === underWay.date && next.start === underWay.start && Date.now() - underWay.at < HOLD_FOR_MS / 3)
  underWay = next
  if (same) return
  try { window.dispatchEvent(new Event(EXTRA_REMINDERS_EVENT)) } catch {}
}
// The same, heard from another device, with the stamp it was said at: the
// phone is timing Rise and Shine, so the computer holds those alerts too, and
// doesn't put them back on the phone when the morning moves (src/lib/push.js).
// It lapses on its own, as the phone's does, once that device stops saying so.
export function setUnderWayAfar(u) {
  const next = u && u.id && u.date && Number.isFinite(u.start) && Number.isFinite(u.at) ? { id: u.id, date: u.date, start: u.start, at: u.at } : null
  const same = JSON.stringify(next) === JSON.stringify(underWayAfar)
  underWayAfar = next
  if (same) return
  try { window.dispatchEvent(new Event(EXTRA_REMINDERS_EVENT)) } catch {}
}
// The hold in force right now, said here or on another device, while it's fresh.
export function underWayNow(now = Date.now()) {
  const fresh = (u) => u && now - u.at < HOLD_FOR_MS ? u : null
  return fresh(underWay) || fresh(underWayAfar)
}
// Does the task you're in hold this one's alerts for now? Itself, and anything
// on the same day after its start that doesn't keep its time.
function heldBack({ id, date, time, fixed }, now) {
  const u = underWayNow(now)
  if (!u || date !== u.date) return false
  if (id === u.id) return true
  if (fixed || !time) return false
  const [h, m] = String(time).split(':').map(Number)
  return Number.isFinite(h) && h * 60 + (m || 0) > u.start
}

// ── Turn commitments + events + recurring into concrete reminders ──
// Returns [{ id, title, body, at (ms epoch), startMs, url }]
function buildReminders(events = [], commitments = [], recurring = []) {
  const out = []
  const now = Date.now()

  const globalLeads = activeLeads()
  // `leadId` (when given) picks per-item reminder overrides while `id` stays
  // the unique fired-bookkeeping key — recurring occurrences share a template's
  // lead settings but need a per-date id so each day fires once.
  const push = (item, startMs, name, body, durMins) => {
    for (const lead of leadsForItem(item.leadId || item.id, globalLeads)) {
      if (lead.end) {
        // End-of-task alert — fires when the task's window closes. Needs a known
        // duration; skip silently for items without one.
        if (!durMins) continue
        out.push({
          id: `${item.id}:end`,
          name, kind: 'end',
          body: 'Time to wrap up.',
          at: startMs + durMins * 60 * 1000,
          startMs, leadKey: 'end', url: BASE,
        })
        continue
      }
      const at = startMs - lead.mins * 60 * 1000
      out.push({
        id: `${item.id}:${lead.key}`,
        name,          // heading is built at fire time from how far off the start is
        kind: 'start',
        body,
        at,
        startMs,
        leadKey: lead.key,
        url: BASE,
      })
    }
    void now
  }

  // Commitments: date (+ optional time). No time → treat as 9:00 AM.
  for (const c of commitments) {
    if (!c || c.done || !c.date) continue
    if (heldBack(c, now)) continue                // you're in the middle of this, or of what comes before it
    const startMs = toEpoch(c.date, c.time)
    if (startMs == null) continue
    const timeLabel = c.time ? ` at ${fmt12(c.time)}` : ''
    push(c, startMs, c.text || 'Commitment', `${dateLabel(c.date)}${timeLabel}`, c.durationMins)
  }

  // Events: multi-day. Remind before the start. All-day → 9:00 AM.
  for (const ev of events) {
    if (!ev || !ev.startDate) continue
    const t = ev.allDay ? null : ev.startTime
    const startMs = toEpoch(ev.startDate, t)
    if (startMs == null) continue
    const timeLabel = t ? ` at ${fmt12(t)}` : ''
    push(ev, startMs, ev.label || 'Event', `${dateLabel(ev.startDate)}${timeLabel}`)
  }

  // Recurring occurrences: pre-expanded by App into concrete {id, leadId, date,
  // time, text} for the days ahead. Only timed ones remind. `id` already
  // carries the date so today's and tomorrow's fire independently.
  for (const r of recurring) {
    if (!r || !r.date || !r.time) continue
    if (heldBack({ id: r.leadId || r.id, date: r.date, time: r.time, fixed: r.fixed }, now)) continue
    const startMs = toEpoch(r.date, r.time)
    if (startMs == null) continue
    // "Remind me when I get there, or at its time if I'm already there": no
    // lead alerts. Two linked entries for the cloud queue instead — one at its
    // time that only goes out if you're at the place, one that waits for you
    // to arrive there (from `notBefore` to the end of the day). Whichever fires
    // first retires the other (send-reminders / place-hook, by `grp`).
    if (r.arrive?.place) {
      const placeName = String(r.arrive.place.name || 'there').split(',')[0].trim()
      const from = toEpoch(r.date, r.arrive.notBefore || r.time) ?? startMs
      const until = toEpoch(r.date, '23:59') + 59 * 1000
      const place = { lat: r.arrive.place.lat, lng: r.arrive.place.lng, radius: r.arrive.place.radius || null, name: placeName }
      out.push({ id: `${r.id}:at`, trigger: true, kind: 'time', name: r.text || 'Task', body: `You're at ${placeName}.`, at: startMs, until: null, place, grp: r.id, url: BASE })
      out.push({ id: `${r.id}:arrive`, trigger: true, kind: 'arrive', name: r.text || 'Task', body: `You just got to ${placeName}.`, at: Math.min(from, startMs), until, place, grp: r.id, url: BASE })
      continue
    }
    push({ id: r.id, leadId: r.leadId }, startMs, r.text || 'Task', `${dateLabel(r.date)} at ${fmt12(r.time)}`, r.durationMins)
    // A med with no answer yet: "Did you take it?" a little after its time.
    // Answering in Bloom drops it (App only flags unanswered doses).
    if (r.medCheck) {
      out.push({
        id: `${r.id}:medcheck`,
        name: `Did you take ${r.text || 'your meds'}?`,
        kind: 'medcheck',
        body: 'Tap to answer in Bloom.',
        at: startMs + MED_CHECK_GRACE_MIN * 60 * 1000,
        startMs, leadKey: 'medcheck', url: BASE,
      })
    }
  }

  for (const list of extraReminders.values()) for (const r of list) out.push({ id: r.id, name: r.name, body: r.body || '', at: r.at, kind: r.trigger ? 'time' : 'moment', url: r.url || BASE, ...(r.trigger ? { trigger: true, place: null, grp: null } : {}) })

  return out
}

// ── Concrete future reminders, for background push ─────────────
// Same reminders `syncReminders` would fire, but shaped for server-side
// delivery: only the still-future ones, each with a fixed title/body computed
// now (the OS shows exactly this text later). src/lib/push.js queues these into
// Supabase so the send-reminders Edge Function can deliver them even when Bloom
// is closed. Independent of the local 'fired' bookkeeping — the server tracks
// its own 'sent' flag per device.
export function buildScheduledPushes(events, commitments, recurring = []) {
  const now = Date.now()
  return buildReminders(events, commitments, recurring)
    .filter(r => r.at > now)
    .map(r => ({
      tag: r.id,
      at: new Date(r.at).toISOString(),
      title: r.trigger ? r.name : headingFor(r, r.at),
      body: r.body || '',
      url: r.url || BASE,
      // An arrival reminder (see buildReminders): its kind, the place it
      // waits for, how long it waits, and the pair it belongs to.
      kind: r.trigger ? r.kind : 'time',
      until: r.until ? new Date(r.until).toISOString() : null,
      place: r.trigger ? r.place : null,
      grp: r.trigger ? r.grp : null,
    }))
}

// What changed in the queue since this device last worked it out: rows that are
// new or now say something else (a task moved, its length or words changed), and
// the tags of rows that are gone while their moment was still ahead (checked
// off, taken off the day, held while Focus times what's before it). One whose
// moment simply went by is not a change. src/lib/push.js sends these to the
// account's other push devices, so a move on the computer reaches the phone.
export function queueChanges(before, after, now = Date.now()) {
  const was = new Map((before || []).map(r => [r.tag, r]))
  const is = new Map((after || []).map(r => [r.tag, r]))
  const same = (a, b) => a.at === b.at && a.title === b.title && a.body === b.body && a.url === b.url && a.kind === b.kind
    && (a.until ?? null) === (b.until ?? null) && (a.grp ?? null) === (b.grp ?? null) && JSON.stringify(a.place ?? null) === JSON.stringify(b.place ?? null)
  const changed = [...is.values()].filter(r => !was.has(r.tag) || !same(was.get(r.tag), r))
  const removed = [...was.values()].filter(r => !is.has(r.tag) && Date.parse(r.at) > now).map(r => r.tag)
  return { changed, removed }
}

// Is a reminder whose moment has already passed still worth firing now?
//
// A lead reminder points forward, so it keeps its worth for as long as the thing
// it points at hasn't happened: opening Bloom two hours late still gets you
// "Dinner in 4 hours", with the heading recomputed from the real gap. Once the
// item has started there's nothing left to look ahead to, so it stays quiet.
//
// An end-of-task alert points at a moment that has arrived — it IS the end — so
// it's only honest while that moment is fresh. Past the grace window, "finishing
// now" would be announcing something that finished long ago, which is precisely
// the reminder arriving at a time nobody asked to be reminded at.
function stillWorthFiring(reminder, now) {
  // Like an end alert, "Did you take it?" is about a moment that has come.
  if (reminder.kind === 'end' || reminder.kind === 'medcheck' || reminder.kind === 'moment') return now - reminder.at <= LATE_GRACE_MS
  return reminder.startMs > now
}

// ── The main entry point ────────────────────────────────────────
// Call on app load and whenever events/commitments change. Fires anything
// due now (catch-up) and sets live timers for anything due soon.
export function syncReminders(events, commitments, recurring = []) {
  clearTimers()
  const settings = getSettings()
  // Turned off (or not permitted): also drop any OS-scheduled triggers so
  // reminders stop arriving in the background too.
  if (!settings.enabled || permissionState() !== 'granted') {
    if (triggersSupported() && swRegistration) reconcileTriggered(new Set())
    return
  }

  // Arrival reminders depend on where you are, which only the cloud hears
  // about (place-hook); the app doesn't fire them on the clock.
  const reminders = buildReminders(events, commitments, recurring).filter(r => !r.trigger)
  const fired = loadFired()
  const now = Date.now()
  let firedChanged = false

  // Prune fired entries for reminders that no longer exist (deleted items), so
  // the map doesn't grow forever — but only once they're old enough that the
  // reminder can't plausibly come back. An item that's completed, skipped for
  // the day, or missing for one sync leaves the live set too, and dropping its
  // record there is what lets an already-delivered alert fire again the moment
  // the item returns.
  const liveIds = new Set(reminders.map(r => r.id))
  for (const [key, when] of Object.entries(fired)) {
    if (liveIds.has(key)) continue
    if (typeof when === 'number' && now - when < FIRED_RETENTION_MS) continue
    delete fired[key]; firedChanged = true
  }

  // With background push on, the cloud queue (src/lib/push.js) shows each
  // reminder at its moment, open or closed: no timer, trigger or catch-up here,
  // or it arrives twice. Each is still noted as handled.
  const cloud = cloudDelivers()
  // Prefer OS-scheduled triggers when the browser supports them: they fire even
  // when Bloom is fully closed. The live-timer + catch-up path is the fallback.
  const useTriggers = !cloud && triggersSupported() && !!swRegistration
  const liveTags = new Set()

  // Two leads for one thing whose moments have both passed ("in 15 min" and
  // "in 5 min", with it 4 minutes off) would both catch up as "in 4 min". Only
  // the latest of them is said; the rest are recorded as handled.
  const itemOf = (r) => String(r.id).slice(0, String(r.id).lastIndexOf(':'))
  const lastLead = {}
  for (const r of reminders) {
    if (r.kind !== 'start' || r.at > now || fired[r.id]) continue
    const k = itemOf(r)
    if (!(lastLead[k] >= r.at)) lastLead[k] = r.at
  }

  for (const r of reminders) {
    if (r.at > now) {
      // Future reminder.
      if (cloud) continue
      if (useTriggers) {
        // Hand it to the OS (idempotent by tag — rescheduling just replaces).
        liveTags.add(r.id)
        scheduleTriggeredReminder(r)
      } else if (!fired[r.id]) {
        const delay = r.at - now
        if (delay <= MAX_TIMER_MS) {
          // Due soon — schedule a live timer while the app stays open.
          const t = setTimeout(() => {
            // A parked timer can come back long after the moment it was set for
            // (a device that slept through it), so judge it when it actually
            // goes off: on time it fires, late it has to still be worth saying.
            const at = Date.now()
            if (at - r.at <= LATE_GRACE_MS || stillWorthFiring(r, at)) fire(r)
            const f = loadFired(); f[r.id] = Date.now(); saveFired(f)
          }, delay)
          timers.push(t)
        }
        // else: too far out — will be caught on a future open.
      }
      continue
    }

    // r.at <= now: the reminder's moment has passed. Catch it up if it's still
    // worth saying, otherwise just record it as handled and stay quiet. With
    // triggers the OS already fired it (or will, if it's still queued), so it's
    // only marked handled here so the catch-up path doesn't double it.
    if (!fired[r.id]) {
      if (!cloud && !useTriggers && stillWorthFiring(r, now) && (r.kind !== 'start' || lastLead[itemOf(r)] === r.at)) fire(r)
      fired[r.id] = now
      firedChanged = true
    }
  }

  if (useTriggers) reconcileTriggered(liveTags)
  else if (cloud && triggersSupported() && swRegistration) reconcileTriggered(new Set())
  if (firedChanged) saveFired(fired)
}

// Build the notification heading from how far the start is at fire time, so a
// catch-up reminder that pops late — or one pre-scheduled with a trigger —
// still reads accurately. `atMs` is when it fires (defaults to now).
function headingFor(reminder, atMs = Date.now()) {
  // End-of-task alert reads as the task finishing right now.
  if (reminder.kind === 'end') return `${reminder.name} finishing now`
  if (reminder.kind === 'medcheck') return reminder.name
  if (!reminder.startMs) return reminder.name || 'Bloom'
  const mins = Math.round((reminder.startMs - atMs) / 60000)
  // At (or past) the start — the start alert reads as the task starting now.
  if (mins <= 0) return `${reminder.name} starting now`
  // Lead reminders read as "<task> in 15 min" / "<task> tomorrow".
  let when
  if (mins < 60)          when = `in ${mins} min`
  else if (mins < 120)    when = 'in 1 hour'
  else if (mins < 24 * 60) when = `in ${Math.round(mins / 60)} hours`
  else if (mins < 48 * 60) when = 'tomorrow'
  else                    when = `in ${Math.round(mins / 60 / 24)} days`
  return `${reminder.name} ${when}`
}

// Called once when the user first turns reminders on: mark every reminder
// whose moment has already passed as "handled", so enabling doesn't replay a
// backlog of notifications for items already on the calendar. Anything still
// in the future fires normally from here on.
export function primeBaseline(events, commitments, recurring = []) {
  const reminders = buildReminders(events, commitments, recurring)
  const fired = loadFired()
  const now = Date.now()
  for (const r of reminders) {
    if (r.at <= now) fired[r.id] = now
  }
  saveFired(fired)
}

function fire(reminder) {
  const title = reminder.name && reminder.startMs === undefined
    ? reminder.name           // pre-formatted (e.g. the test notification)
    : headingFor(reminder)
  const options = {
    body: reminder.body,
    tag: reminder.id,        // collapse duplicates
    data: { url: reminder.url },
    requireInteraction: false,
  }
  // Prefer the service worker (shows even when the tab is backgrounded).
  if (swRegistration && swRegistration.active) {
    swRegistration.active.postMessage({ type: 'show-notification', title, options })
  } else if (navigator.serviceWorker && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({ type: 'show-notification', title, options })
  } else if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification(title, options) } catch {}
  }

  // If Bloom is open in the foreground, play this item's chosen alert sound.
  // (The OS controls the sound of the push notification itself.)
  try {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      const itemId = String(reminder.id || '').split(':')[0]
      const s = getItemSound(itemId)
      if (s && s !== 'none') playSound(s)
    }
  } catch {}
}

// Announce that a location-tagged task auto-started because you arrived. Fires
// only when notifications are permitted (it's a nudge, not a scheduled remind).
export function notifyArrival(name) {
  if (permissionState() !== 'granted') return
  fire({
    id: 'arrive:' + Date.now(),
    name: `Started: ${name || 'task'}`,
    body: "You've arrived — Bloom started this task's progress.",
    url: BASE,
  })
}

// The AI assistant finished reading something you queued. Tapping it opens the
// queue (Today reads ?assistant=queue). Only when notifications are permitted.
export function notifyAssistantReady({ id, label, count }) {
  if (permissionState() !== 'granted') return
  fire({
    id: 'assistant:' + (id || Date.now()),
    name: 'Suggestions ready',
    body: `${count ? `${count} suggestion${count > 1 ? 's' : ''}` : 'Your plan'} for “${label || 'your upload'}” — tap to review.`,
    url: BASE + '?assistant=queue',
  })
}

// Fire a one-off test notification so the user can confirm it works.
export function sendTestNotification() {
  fire({
    id: 'test:' + Date.now(),
    name: 'Bloom reminders are on',
    body: "You'll get a nudge the day before and an hour before what's coming up.",
    url: BASE,
  })
}

function clearTimers() {
  timers.forEach(t => clearTimeout(t))
  timers = []
}

// ── Small date helpers ──────────────────────────────────────────
function toEpoch(dateStr, timeStr) {
  if (!dateStr) return null
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return null
  let hh = 9, mm = 0 // default reminder anchor for untimed items: 9:00 AM
  if (timeStr) {
    const parts = timeStr.split(':').map(Number)
    hh = parts[0]; mm = parts[1] || 0
  }
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime()
}

function fmt12(t) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}

function dateLabel(dateStr) {
  const d = new Date(dateStr + 'T12:00:00')
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}
