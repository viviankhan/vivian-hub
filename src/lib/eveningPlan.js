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
import { shuffleP } from './scientist.js'
import { ratedLate } from './study.js'
const addDay = (key, n) => {
  const [y, m, d] = String(key).split('-').map(Number)
  const t = new Date(y, m - 1, d + n, 12)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}

// Each day's check-ins in one reading: the average mood and energy (1–5). One rated at
// 12:30 AM carries the new date but comes before that night's sleep, so nothing rated late
// at night is set beside the night or the busy day before it (ratedLate, lib/study.js).
export function dayReadings(checkins = []) {
  const by = {}
  for (const c of checkins || []) {
    if (!c || !c.date || ratedLate(c)) continue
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
// How much sleep you need: your own setting, until your nights say otherwise.
// They do when better days came after longer nights by half an hour or more, with
// enough of each kind, and by more than chance would give (shuffleP, the test
// Insights uses). Then it's the middle night before a better day, kept between 7
// and 9½ hours. Sleeping little before most days isn't needing little, so short
// nights alone never bring it down.
// → { mins, nights, fallback }  fallback: it's the setting
export const NEED = { each: 7, gap: 30, least: 420, most: 570, chance: 0.05 }
export function learnedSleep({ nights = [], checkins = [], fallbackHours = 8 } = {}) {
  const read = dayReadings(checkins), rows = []
  for (const n of nights || []) {
    if (!n || !n.date || !Number.isFinite(n.sleepMins) || n.sleepMins < 180) continue
    const date = addDay(n.date, 1), r = read[date]
    if (r && r.mood != null) rows.push({ date, slept: n.sleepMins, fine: fineDay(r), mood: r.mood, prev: read[n.date]?.mood ?? null })
  }
  const mid = (xs) => { const v = [...xs].sort((a, b) => a - b), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2 }
  const fine = rows.filter(r => r.fine).map(r => r.slept), rest = rows.filter(r => !r.fine).map(r => r.slept)
  const setting = { mins: Math.round(fallbackHours * 60), nights: fine.length, fallback: true }
  if (fine.length < NEED.each || rest.length < NEED.each || mid(fine) - mid(rest) < NEED.gap) return setting
  const usual = mid(rows.map(r => r.slept))
  const p = shuffleP(rows.map(r => ({ date: r.date, x: r.slept >= usual ? 1 : 0, v: r.slept, y: r.mood, prev: r.prev, weekend: [0, 6].includes(new Date(r.date + 'T12:00:00').getDay()) })))
  if (!(p < NEED.chance)) return setting
  return { mins: Math.min(NEED.most, Math.max(NEED.least, Math.ceil(mid(fine) / 15) * 15)), nights: fine.length, fallback: false }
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

