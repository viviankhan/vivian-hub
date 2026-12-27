// src/lib/usage.js
// ─────────────────────────────────────────────────────────────
// Phone use, recorded without you doing anything: a Shortcuts automation on
// the phone tells Bloom each time one of the apps you chose is opened (and,
// if you set that up too, left). See components/PlaceHookSetup.jsx.
//
// Signals arrive as place_events rows, kind 'signal', task_id:
//   'open:Instagram' · 'close:Instagram' · 'open' · 'close' · 'active'
// ('active' is the older nameless "an app was opened").
//
//   appSessions(events)  → [{ app, s, e, exact }]   one per open
//   usageByDay(sessions) → { 'YYYY-MM-DD': { opens, mins, firstMs, lastMs, nightMins, apps: [{ app, opens, mins }] } }
//
// A session ends at its app's own "close" (even if other apps opened over it:
// picture-in-picture), else at the next open of anything,
// else after GUESS_MIN — and never runs past CAP_MIN without a close, since
// a phone left on a table is not use. Without "close" signals the minutes
// are an estimate; the opens and the times are exact either way.
// Pure: tested in tests/mindWatch.test.mjs.
// ─────────────────────────────────────────────────────────────
import { dayKeyOf, atHour } from './sleep.js'

const MIN = 60000
export const GUESS_MIN = 3     // an open with nothing after it
export const CAP_MIN = 30      // the longest stretch counted without a close
const CAP_CLOSED_MIN = 180     // …and with one (a film, a long call)

export function parseSignal(taskId) {
  const m = /^(open|close|active)(?::(.*))?$/.exec(String(taskId || ''))
  return m ? { what: m[1] === 'active' ? 'open' : m[1], app: (m[2] || '').trim() } : null
}

// The shortcut links for ordinary apps don't say "opened" or "closed"; each
// one just fires when either happens, and the server guesses which by taking
// turns. That guess goes wrong the moment one signal is missed, or when you
// switch apps and the new app's "opened" lands a few milliseconds before the
// old one's "closed" (the old app then reads as opening AGAIN). So the labels
// on those are not trusted. Reading the signals in order, with the app
// currently in front tracked here:
//   a signal from the app in front           → it closed
//   a signal from the app that was in front
//   until under two seconds ago               → its late "closed"
//   a signal from any other app               → it opened, and is now in front
// Video apps are left alone: they have separate opened and closed links, and
// keep playing under other apps.
function relabel(rows) {
  let front = null, prev = null, switched = 0
  const seen = new Set()
  for (const r of rows) {
    if (!r.app || isVideoApp(r.app)) continue
    // The first we hear of an app, a "closed" is taken at its word: there is
    // nothing yet to say otherwise.
    const first = !seen.has(r.app); seen.add(r.app)
    if (first && r.what === 'close' && r.app !== front) continue
    if (r.app === front) { r.what = 'close'; prev = front; front = null; switched = r.t; continue }
    if (r.app === prev && r.t - switched <= 2000) { r.what = 'close'; prev = null; continue }
    r.what = 'open'; prev = front; front = r.app; switched = r.t
  }
}

// <front-app>
// The app you are in at `now`, or '' when that can't be told. rows: the last few
// hours of signals, [{ task_id, at }]. "Opened" and "closed" are worked out as in
// relabel above, not taken from the label. An app nothing has been heard from in
// a long while may have missed its "closed", so it isn't named. Apps that are
// meant to be on at night, or while driving, are never named.
const FRONT_VIDEO = /crunchyroll|netflix|prime video|youtube|hulu|disney|max\b|twitch|tiktok|plex|vlc|tubi|peacock|paramount/i
const FRONT_LEAVE = /spotify|music|podcast|audible|calm|headspace|sleep|clock|alarm|maps|waze|phone|facetime|bloom/i
export function frontApp(rows, now) {
  const list = (rows || []).map((r) => ({ id: String(r.task_id || ''), t: Date.parse(r.at) })).filter((r) => r.t <= now).sort((a, b) => a.t - b.t)
  let front = null, prev = null, video = null, switched = 0
  const seen = new Set()
  for (const { id, t } of list) {
    if (id === 'asleep') { front = null; video = null; continue }
    const m = /^(open|close):(.+)$/.exec(id)
    if (!m) continue
    const app = m[2].trim()
    if (FRONT_VIDEO.test(app)) { video = m[1] === 'open' ? { app, t } : video && video.app === app ? null : video; if (m[1] === 'open') front = null; continue }
    const first = !seen.has(app)
    seen.add(app)
    if (first && m[1] === 'close') continue
    if (front && front.app === app) { prev = front; front = null; switched = t; continue }
    if (prev && prev.app === app && t - switched <= 2000) { prev = null; continue }
    prev = front; front = { app, t }; switched = t
  }
  const at = front && now - front.t < 90 * 60000 ? front : video && now - video.t < 180 * 60000 ? video : null
  return at && !FRONT_LEAVE.test(at.app) ? at.app : ''
}
// </front-app>

// <drifting>
// Whether to ask if you're doing it, `since` being when it was time for something
// away from the phone. true: you've been going between apps up to a few minutes
// ago, or you opened one and are still in it. A show's name: it has been on by
// itself since. That's most likely you doing it with a show on, so it only counts
// once SHOW_MS has gone by. Music is never asked about.
const SHOW_MS = 25 * 60000
export function drifting(rows, since, now) {
  const used = []
  let show = null
  for (const r of [...(rows || [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
    const t = Date.parse(r.at)
    if (t > now) continue
    if (r.task_id === 'asleep') { if (t >= since) return false; show = null; continue }
    const m = /^(open|close):(.+)$/.exec(String(r.task_id || ''))
    if (!m || FRONT_LEAVE.test(m[2])) continue
    const app = m[2].trim()
    // A moment after it opens, the app you came from says it closed.
    if (FRONT_VIDEO.test(app)) show = m[1] === 'open' ? { app, t } : show && show.app !== app ? show : null
    else if (show && t - show.t > 2000) show = null
    if (t >= since && (!used.length || t - used[used.length - 1].t > 2000)) used.push({ app, t })
  }
  if (show && now - show.t < 180 * 60000) return now - since >= SHOW_MS ? show.app : false
  if (used.length >= 3 && now - used[used.length - 1].t <= 5 * 60000) return true
  const app = frontApp(rows, now)
  return !!app && !FRONT_VIDEO.test(app) && used.some((u) => u.app === app)
}
// </drifting>

export function appSessions(events) {
  const rows = (events || [])
    .filter(ev => ev && ev.kind === 'signal')
    .map(ev => {
      const signal = parseSignal(ev.task_id)
      return { ...signal, t: Date.parse(ev.at), reportedClose: signal?.what === 'close' }
    })
    .filter(r => r.what && Number.isFinite(r.t))
    .sort((a, b) => a.t - b.t)
  relabel(rows)
  const out = []
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    if (r.what !== 'open') continue
    let end = null, exact = false, reportedClose = false
    // An app that reports its own "closed" runs until then, even while other
    // apps open over it: a show playing picture-in-picture is still on. So
    // look first for this app's own next event; only without a close of its
    // own does the next app opening end it.
    // That is for video only. Any other app is over the moment a different
    // app opens: a phone shows one thing at a time. Without this, one missed
    // or flipped signal (the links alternate open/close, so a single miss
    // inverts them) left LinkedIn "open" for two hours under everything else.
    if (r.app && isVideoApp(r.app)) {
      for (let j = i + 1; j < rows.length; j++) {
        const n = rows[j]
        if (n.app !== r.app) continue
        if (n.what === 'close' && n.t - r.t <= CAP_CLOSED_MIN * MIN) { end = n.t; exact = true; reportedClose = !!n.app && n.app === r.app && n.reportedClose }
        break
      }
    }
    for (let j = i + 1; end == null && j < rows.length; j++) {
      const n = rows[j]
      if (n.what === 'close' && (n.app === r.app || !n.app || !r.app)) { end = n.t; exact = true; reportedClose = !!n.app && n.app === r.app && n.reportedClose; break }
      // The same app "opening" again a moment later is the flipped half of a pair, not a new app.
      if (n.what === 'open' && (n.app !== r.app || !r.app)) { end = n.t; break }
      if (n.what === 'open' && n.app === r.app) { end = n.t; break }
    }
    const cap = (exact ? CAP_CLOSED_MIN : CAP_MIN) * MIN
    if (end == null) end = r.t + GUESS_MIN * MIN
    else if (end - r.t > cap) { end = r.t + (exact ? cap : GUESS_MIN * MIN); exact = false }
    out.push({ app: r.app, s: r.t, e: Math.max(end, r.t), exact, ...(exact && reportedClose ? { reportedClose: true } : {}) })
  }
  return out
}

export function usageByDay(sessions) {
  const days = {}
  for (const x of sessions || []) {
    const key = dayKeyOf(x.s)
    const d = days[key] || (days[key] = { opens: 0, ms: 0, nightMs: 0, firstMs: x.s, lastMs: x.e, apps: new Map(), exact: true })
    const len = x.e - x.s
    d.opens++; d.ms += len
    d.firstMs = Math.min(d.firstMs, x.s); d.lastMs = Math.max(d.lastMs, x.e)
    if (!x.exact) d.exact = false
    // Midnight to 5 AM: the hours that say most about a night.
    d.nightMs += Math.max(0, Math.min(x.e, atHour(key, 5)) - Math.max(x.s, atHour(key, 0)))
    const name = x.app || 'Phone'
    const a = d.apps.get(name) || { app: name, opens: 0, ms: 0 }
    a.opens++; a.ms += len
    d.apps.set(name, a)
  }
  const out = {}
  for (const [key, d] of Object.entries(days)) {
    out[key] = {
      opens: d.opens, mins: Math.round(d.ms / MIN), nightMins: Math.round(d.nightMs / MIN), firstMs: d.firstMs, lastMs: d.lastMs, exact: d.exact,
      apps: [...d.apps.values()].map(a => ({ app: a.app, opens: a.opens, mins: Math.round(a.ms / MIN) })).sort((a, b) => b.mins - a.mins || b.opens - a.opens),
    }
  }
  return out
}

// Your usual day's minutes: the median of the other days that have any.
export function usualMins(byDay, exceptKey = '') {
  const xs = Object.entries(byDay || {}).filter(([k, d]) => k !== exceptKey && d.opens > 0).map(([, d]) => d.mins).sort((a, b) => a - b)
  if (xs.length < 3) return null
  const mid = Math.floor(xs.length / 2)
  return xs.length % 2 ? xs[mid] : Math.round((xs[mid - 1] + xs[mid]) / 2)
}

// ── For showing a day ───────────────────────────────────────────
// Video apps: time in them is watching. (Also what lib/phase.js counts as
// passive screen time.)
export const VIDEO_APP = /crunchyroll|netflix|prime video|youtube|hulu|disney|max\b|twitch|tiktok|plex|vlc|tubi|peacock|paramount/i
// Music, maps, the clock: on while you do something else.
export const isAlwaysOn = (name) => FRONT_LEAVE.test(String(name || ''))
export const isVideoApp = (name) => VIDEO_APP.test(String(name || ''))

// A steady colour for a name: a shade between the theme's own two colours, so
// they change with the theme. The same app or song is the same shade every day,
// and white letters can be read on each.
const SHADES = [0, 14, 28, 42, 54, 66]
export function themeShade(name) {
  let h = 0
  for (const c of String(name || '')) h = (h * 31 + c.charCodeAt(0)) % 9973
  return `color-mix(in srgb, var(--teal) ${SHADES[h % SHADES.length]}%, var(--forest))`
}
export const appColor = (name) => themeShade(name || 'Phone')

// The sessions that touch one day, cut to it, oldest first:
//   [{ app, s, e, exact }]   plus dayStart/dayEnd for drawing a 24-hour strip.
export function sessionsOnDay(sessions, key) {
  const a = atHour(key, 0), b = atHour(key, 24)
  const rows = (sessions || []).filter(x => x.e > a && x.s < b).map(x => ({ app: x.app || 'Phone', s: Math.max(x.s, a), e: Math.min(x.e, b), exact: x.exact }))
  return { rows: rows.sort((x, y) => x.s - y.s), dayStart: a, dayEnd: b }
}

// Minutes with the phone in use, counting overlapping stretches (a show
// playing under another app) once.
export function unionMins(rows) {
  let total = 0, end = -Infinity
  for (const r of [...(rows || [])].sort((x, y) => x.s - y.s)) {
    if (r.e <= end) continue
    total += r.e - Math.max(r.s, end)
    end = r.e
  }
  return Math.round(total / MIN)
}

// One day, summed: { mins (overlap counted once), opens, videoMins, nightMins, apps: [{ app, mins, opens }] }
export function daySummary(sessions, key) {
  const { rows, dayStart } = sessionsOnDay(sessions, key)
  if (!rows.length) return null
  const by = new Map()
  for (const r of rows) {
    const a = by.get(r.app) || { app: r.app, ms: 0, opens: 0 }
    a.ms += r.e - r.s; a.opens++
    by.set(r.app, a)
  }
  const five = dayStart + 5 * 3600000
  return {
    mins: unionMins(rows), opens: rows.length,
    videoMins: unionMins(rows.filter(r => isVideoApp(r.app))),
    nightMins: unionMins(rows.filter(r => r.s < five).map(r => ({ ...r, e: Math.min(r.e, five) }))),
    firstMs: rows[0].s, lastMs: Math.max(...rows.map(r => r.e)),
    apps: [...by.values()].map(a => ({ app: a.app, mins: Math.round(a.ms / MIN), opens: a.opens })).sort((x, y) => y.mins - x.mins || y.opens - x.opens),
  }
}

// When the phone was first picked up on a day: the earliest app stretch
// between 3 AM and 2 PM. Before that you were asleep (or at least not up and
// about), so nothing scheduled earlier gets ticked by the clock on your
// behalf. null when the phone recorded nothing that morning.
export function firstUseOn(sessions, dayStartMs) {
  const lo = dayStartMs + 3 * 3600000, hi = dayStartMs + 14 * 3600000
  let first = null
  for (const x of sessions || []) if (x.s >= lo && x.s < hi && (first == null || x.s < first)) first = x.s
  return first
}
