// src/lib/workHours.js
// ─────────────────────────────────────────────────────────────
// Your hours at work, from the iPhone check-ins. Bloom already knows where
// your Work block happens (the place you set on it, with Start on arrival)
// and when the phone reported you there, so each day's time at work can be
// counted without a clock-out button:
//
//   Tue Dec 8   at the Guggenheim Building 9:45 AM – 4:37 PM   6h 52m
//
// That time goes toward the goal that lives in the work day (in Goals, the one
// marked atWork: the MBL/CLL project). Lab steps you ticked are already
// counted toward it, so a day's work entry only adds what they don't cover.
//
//   workPlacesOf(recurringTasks, commitmentMeta) → [{ lat, lng, name }]
//   workStays(stops, places, { from, to, now })  → [{ date, s, e, mins }]
//   workEntries(stays, { already })               → time entries for Insights
//
// Pure: tests/workHours.test.mjs.
// ─────────────────────────────────────────────────────────────
import { distanceMeters } from './geofence.js'

const MIN = 60000
// A check-in stop at a named place carries that place's own position, so
// "at the work place" is a near-exact match (lib/offWork.js uses the same).
const SAME_SPOT_M = 75
const pad = (n) => String(n).padStart(2, '0')
const dayKeyOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const startOfDay = (key) => new Date(key + 'T00:00:00').getTime()
const hm = (m) => (m < 60 ? `${m}m` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h`)

// Where your Work blocks happen: blocks with a place and Start on arrival.
export function workPlacesOf(recurringTasks = [], commitmentMeta = {}) {
  const out = []
  const add = (loc) => {
    if (!loc || !Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) return
    if (out.some(p => distanceMeters(p, loc) <= SAME_SPOT_M)) return
    out.push({ lat: loc.lat, lng: loc.lng, name: String(loc.name || '').split(',')[0].trim() })
  }
  for (const t of recurringTasks || []) if (t && t.block && t.location?.autoStart) add(t.location)
  for (const m of Object.values(commitmentMeta || {})) if (m && m.block && m.location?.autoStart) add(m.location)
  return out
}

// Each stretch the check-ins put you at a work place, cut to the day it falls
// on (a stay past midnight is two). A stay still going counts up to `now`.
export function workStays(stops = [], places = [], { from = -Infinity, to = Infinity, now = Date.now() } = {}) {
  const ps = (places || []).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng))
  if (!ps.length) return []
  const out = []
  for (const s of stops || []) {
    if (!s || !s.key || !Number.isFinite(s.start)) continue
    if (!ps.some(p => distanceMeters(s, p) <= SAME_SPOT_M)) continue
    let a = Math.max(s.start, from)
    const b = Math.min(s.end ?? now, now, to)
    while (a < b) {
      const key = dayKeyOf(a)
      const dayEnd = startOfDay(key) + 86400000
      const e = Math.min(b, dayEnd)
      const mins = Math.round((e - a) / MIN)
      if (mins > 0) out.push({ date: key, s: a, e, mins })
      a = e
    }
  }
  return out.sort((x, y) => x.s - y.s)
}

// The stays as time entries for Insights, one per day. `already` is the
// minutes each day that are already counted toward the same goal (lab steps
// you ticked, time you logged): the day's work entry adds only the rest, so
// a ticked "Stain (part 1)" isn't counted twice.
//   stays:   workStays() output
//   already: { 'YYYY-MM-DD': minutes }
//   title:   the entry's title
//   goal:    the id of the goal the hours count toward (lib/compass.js)
export function workEntries(stays = [], { already = {}, title = 'Time at work', goal = null } = {}) {
  const byDay = new Map()
  for (const x of stays || []) {
    const d = byDay.get(x.date) || { date: x.date, mins: 0, s: x.s, e: x.e }
    d.mins += x.mins; d.s = Math.min(d.s, x.s); d.e = Math.max(d.e, x.e)
    byDay.set(x.date, d)
  }
  return [...byDay.values()]
    .map(d => ({ ...d, add: Math.max(0, d.mins - (Number(already[d.date]) || 0)) }))
    .filter(d => d.add > 0)
    .map(d => ({ date: d.date, mins: d.add, cat: '', title, desc: `${hm(d.mins)} at work, from the check-ins`, goal, kind: 'work', startMs: d.s, endMs: d.e, atWorkMins: d.mins }))
}
