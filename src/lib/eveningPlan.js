// The evening plan Bloom offers on the bus home: what from tonight fits
// before you need to be asleep, going by your own records.
//
//   learnedSleep: how much sleep came before the days your check-ins read as
//     fine. Bloom plans bed so you get at least that much.
//   loadLink: whether your next-day mood and energy check-ins were lower after
//     your busiest days. If so, Bloom leaves a margin before bed.
//   planEvening: puts tonight's flexible items in order from when you get home
//     until bed (minus the margin), around what is pinned. The rest is offered
//     to move to Saved tasks. Nothing is moved here: Today shows the plan and
//     only your tap applies it.
//
// These are patterns in your own records, not judgments or diagnoses, and
// the card says so in those terms.

import { energyOf } from './energy.js'
const addDay = (key, n) => {
  const [y, m, d] = String(key).split('-').map(Number)
  const t = new Date(y, m - 1, d + n, 12)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}

// Each day's check-ins in one reading: the average mood and energy (1–5).
export function dayReadings(checkins = []) {
  const by = {}
  for (const c of checkins || []) {
    if (!c || !c.date) continue
    const r = by[c.date] || (by[c.date] = { mood: [], energy: [] })
    if (Number.isFinite(c.mood)) r.mood.push(c.mood)
    if (energyOf(c) != null) r.energy.push(energyOf(c))
  }
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
  const out = {}
  for (const [date, r] of Object.entries(by)) out[date] = { mood: avg(r.mood), energy: avg(r.energy) }
  return out
}

// A day reads as fine when its mood (and energy, if logged) average 3 or more.
const fineDay = (r) => !!r && r.mood != null && r.mood >= 3 && (r.energy == null || r.energy >= 3)

// nights: [{ date (the evening it began), sleepMins }]; checkins as stored.
// → { mins, nights, fallback } where mins is the sleep that came before most
//   of your fine days (the lower quarter of those nights, so 3 in 4 had at
//   least this). Too few nights to tell: the fallback (your setting).
export function learnedSleep({ nights = [], checkins = [], fallbackHours = 8, minNights = 5 } = {}) {
  const read = dayReadings(checkins)
  const before = []
  for (const n of nights || []) {
    if (!n || !n.date || !Number.isFinite(n.sleepMins) || n.sleepMins < 180) continue
    if (fineDay(read[addDay(n.date, 1)])) before.push(n.sleepMins)
  }
  if (before.length < minNights) return { mins: Math.round(fallbackHours * 60), nights: before.length, fallback: true }
  before.sort((a, b) => a - b)
  const q = before[Math.floor((before.length - 1) * 0.25)]
  return { mins: Math.ceil(q / 15) * 15, nights: before.length, fallback: false }
}

// days: { 'YYYY-MM-DD': number of things done that day }. Compares the next
// day's check-ins after your busiest third of days with the rest.
// → { lower: bool, busy: { mood, energy, n }, rest: { mood, energy, n } } | null
export function loadLink({ days = {}, checkins = [], minEach = 4, gap = 0.5 } = {}) {
  const read = dayReadings(checkins)
  const rows = Object.entries(days || {})
    .map(([date, done]) => ({ date, done, next: read[addDay(date, 1)] }))
    .filter(r => Number.isFinite(r.done) && r.next && r.next.mood != null)
  if (rows.length < minEach * 2) return null
  const sorted = [...rows].sort((a, b) => b.done - a.done)
  const cut = Math.max(minEach, Math.floor(sorted.length / 3))
  const busy = sorted.slice(0, cut), rest = sorted.slice(cut)
  // Every day alike, or too few left to compare with: nothing to say.
  if (rest.length < minEach || sorted[0].done === sorted[sorted.length - 1].done) return null
  const mean = (xs, k) => { const v = xs.map(x => x.next[k]).filter(Number.isFinite); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null }
  const b = { mood: mean(busy, 'mood'), energy: mean(busy, 'energy'), n: busy.length }
  const r = { mood: mean(rest, 'mood'), energy: mean(rest, 'energy'), n: rest.length }
  const lowerMood = b.mood != null && r.mood != null && r.mood - b.mood >= gap
  const lowerEnergy = b.energy != null && r.energy != null && r.energy - b.energy >= gap
  return { lower: lowerMood || lowerEnergy, busy: b, rest: r }
}

// How many things were done each day, from the completion records.
//   commitments: [{ id, date, done }]; todos: { key: bool } where a repeating
//   item's key is `${date}_${id}` and a one-off's is its id.
export function doneByDay({ commitments = [], todos = {}, from, to } = {}) {
  const out = {}
  const add = (date) => { if (date && (!from || date >= from) && (!to || date <= to)) out[date] = (out[date] || 0) + 1 }
  const byId = new Map((commitments || []).map(c => [String(c.id), c]))
  for (const c of commitments || []) if (c && c.done) add(c.date)
  for (const [k, v] of Object.entries(todos || {})) {
    if (!v) continue
    const m = /^(\d{4}-\d{2}-\d{2})_/.exec(k)
    if (m) add(m[1])
    else { const c = byId.get(k); if (c && !c.done) add(c.date) }
  }
  return out
}

// items: tonight's flexible things [{ id, dur, mins }] in the order planned.
// walls: pinned things [{ mins, dur }]. from: when you'll be home (minutes of
// the day). bedMins: when to be asleep (may be past midnight, > 1440).
// margin: minutes kept free before bed.
// → { keep: [{ id, start }], cut: [ids], until }
export function planEvening({ items = [], walls = [], from, bedMins, margin = 0 } = {}) {
  const until = Number.isFinite(bedMins) ? bedMins - margin : Infinity
  const ws = [...(walls || [])].filter(w => Number.isFinite(w.mins)).sort((a, b) => a.mins - b.mins)
  let at = from
  const keep = [], cut = []
  for (const t of [...(items || [])].sort((a, b) => (a.mins ?? 0) - (b.mins ?? 0))) {
    const dur = t.dur > 0 ? t.dur : 15
    let start = at
    for (const w of ws) {
      const we = w.mins + (w.dur || 0)
      if (start < we && start + dur > w.mins) start = we
    }
    if (start + dur > until) { cut.push(t.id); continue }
    keep.push({ id: t.id, start })
    at = start + dur
  }
  return { keep, cut, until }
}

