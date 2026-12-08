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

export function appSessions(events) {
  const rows = (events || [])
    .filter(ev => ev && ev.kind === 'signal')
    .map(ev => ({ ...parseSignal(ev.task_id), t: Date.parse(ev.at) }))
    .filter(r => r.what && Number.isFinite(r.t))
    .sort((a, b) => a.t - b.t)
  const out = []
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    if (r.what !== 'open') continue
    let end = null, exact = false
    // An app that reports its own "closed" runs until then, even while other
    // apps open over it: a show playing picture-in-picture is still on. So
    // look first for this app's own next event; only without a close of its
    // own does the next app opening end it.
    if (r.app) {
      for (let j = i + 1; j < rows.length; j++) {
        const n = rows[j]
        if (n.app !== r.app) continue
        if (n.what === 'close' && n.t - r.t <= CAP_CLOSED_MIN * MIN) { end = n.t; exact = true }
        break
      }
    }
    for (let j = i + 1; end == null && j < rows.length; j++) {
      const n = rows[j]
      if (n.what === 'close' && (n.app === r.app || !n.app || !r.app)) { end = n.t; exact = true; break }
      if (n.what === 'open') { end = n.t; break }
    }
    const cap = (exact ? CAP_CLOSED_MIN : CAP_MIN) * MIN
    if (end == null) end = r.t + GUESS_MIN * MIN
    else if (end - r.t > cap) { end = r.t + (exact ? cap : GUESS_MIN * MIN); exact = false }
    out.push({ app: r.app, s: r.t, e: Math.max(end, r.t), exact })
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
