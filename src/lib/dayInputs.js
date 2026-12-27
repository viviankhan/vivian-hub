// Records Bloom already keeps, as one number for each day, for lib/scientist.js to
// set beside mood, energy and the rest. Vivian (2026-12-27): "Look at all the information inputs".
//
//   conditionDays({ episodes, effects, checkins })      { sore, well, each, names, looks }: 1 a day with a hard one / a good one, 0 a day you logged without.
//                                                       "good is as informative as bad" (Vivian, 2026-12-27)
//   awayMinutes(stops, home)                            minutes away from home, 8 AM to 10 PM
//   bookedMinutes(commitments)                          minutes booked at a set time, besides what repeats
//   playCounts(plays)                                   songs a day; a day with none isn't known, not quiet
//
// A day that can't be told is left out, never counted as 0. Pure: tests/dayInputs.test.mjs.
import { isGoodState } from './wellness.js'
import { isHomeStop } from './homeSpot.js'

const HOUR = 3600000, LONG = 20 * HOUR
const keyOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const midnight = (key) => new Date(key + 'T00:00:00').getTime()

export function conditionDays({ episodes = [], effects = [], checkins = [], now = Date.now() } = {}) {
  const fx = new Map((effects || []).map(f => [f.id, f])), out = { sore: {}, well: {}, each: {}, names: {}, looks: {} }, ids = new Map(), known = (k) => { out.sore[k] ??= 0; out.well[k] ??= 0 }
  for (const c of checkins || []) { const t = Date.parse(c?.ts); if (Number.isFinite(t)) known(keyOf(t)) }
  for (const e of episodes || []) {
    const f = fx.get(e?.effectId), s = Date.parse(e?.start)
    if (!f || !Number.isFinite(s)) continue
    const kind = isGoodState(f) ? 'well' : f.kind !== 'mental' ? 'sore' : null
    // Past 16 hours it was most likely left on, as in strata (lib/scientist.js).
    const end = Math.max(s, Math.min(e.end ? Date.parse(e.end) || s : now, s + 16 * HOUR))
    for (const k of [keyOf(s), keyOf(end)]) {
      known(k); if (kind) out[kind][k] = 1
      // Each by itself too. Two with the same name are one.
      const name = String(f.name || '').trim().toLowerCase(), id = ids.get(name) || ids.set(name, f.id).get(name)
      ;(out.each[id] ??= {})[k] = 1; out.names[id] = f.name; out.looks[id] = { kind: 'symptom', icon: f.icon || 'pulse', color: f.color || '#B5838D' }
    }
  }
  return out
}

const total = (spans) => { let sum = 0, end = -Infinity; for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) { const s = Math.max(a, end); if (b > s) { sum += b - s; end = b } } return sum }
export function awayMinutes(stops = [], home = null, { now = Date.now() } = {}) {
  const by = new Map(), out = {}
  if (!home && !(stops || []).some(s => isHomeStop(s, null))) return out
  for (const s of stops || []) {
    if (!Number.isFinite(s?.start)) continue
    const end = Number.isFinite(s.end) ? s.end : now, at = !s.trip && isHomeStop(s, home)
    // A very long stop may be a phone gone quiet: it only counts at home, on days the phone checked in.
    const sure = end - s.start < LONG ? null : at ? new Set(s.days || []) : new Set()
    for (let a = s.start; a < end;) {
      const k = keyOf(a), d = new Date(midnight(k)); d.setDate(d.getDate() + 1)
      const from = new Date(k + 'T08:00:00').getTime(), to = new Date(k + 'T22:00:00').getTime(), x = Math.max(a, from), y = Math.min(end, d.getTime(), to)
      if (y > x && (!sure || sure.has(k))) { const v = by.get(k) || { all: [], away: [], len: to - from }; v.all.push([x, y]); if (!at) v.away.push([x, y]); by.set(k, v) }
      a = d.getTime()
    }
  }
  for (const [k, v] of by) if (k < keyOf(now) && total(v.all) >= .8 * v.len) out[k] = Math.round(total(v.away) / 60000)
  return out
}

const RESTING = /\b(sleep|bedtime|wind down)\b/i
// What repeats is left out: it fills most days the same, so it can't tell one from another.
export function bookedMinutes(commitments = []) {
  const by = {}, out = {}
  for (const c of commitments || []) {
    const n = Math.min(720, Number(c?.durationMins) || 0), start = Date.parse(`${c?.date}T${String(c?.time || '').slice(0, 5)}`), made = Date.parse(c?.createdAt || '') || Number(c?.createdAt) || 0
    // Not a place the phone noted, nor something put in once it had happened: neither was booked.
    if (!n || !Number.isFinite(start) || String(c.id).startsWith('c-pl-') || made > start || RESTING.test(String(c.title || c.text || ''))) continue
    ;(by[c.date] = by[c.date] || []).push([start, Math.min(start + n * 60000, midnight(c.date) + 24 * HOUR)])
  }
  // What's inside something else, or beside it, is the same hour once.
  for (const [d, spans] of Object.entries(by)) out[d] = Math.round(total(spans) / 60000)
  return out
}

export function playCounts(plays = []) {
  const out = {}
  for (const p of plays || []) if (Number.isFinite(p?.at)) out[keyOf(p.at)] = (out[keyOf(p.at)] || 0) + 1
  return out
}
