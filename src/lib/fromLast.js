// src/lib/fromLast.js
// Things that repeat from the last time they were done. Vivian (2026-12-26), of
// the weekly dose and the shower every other day: "if recorded early, the timer
// resets if recorded late; the timer moves to the new date".
//
// A repeating task, or a step kept for one weekday, turns it on with `fromLast`,
// the day it starts counting this way; days before it are left as they were.
// Nothing is saved when it moves: it is worked out from what is recorded, so
// taking a tick off, or Undo, puts the days back by itself.
//
//   withLast({ meta, completions, dayNotes, medIds, log, commitments }) → meta,
//     with `last` on each such task or step: [{ from, at, other }], oldest first
//       from   the day it was recorded for
//       at     the day it was really done, which the next one counts from
//       other  done inside another task that day (added to it from the inventory)
//   lastRule(last, every, day) → true or false, or null for its usual days
//
// The day it was really done: for a medication, the time you gave; else the day
// you ticked it (before 4 AM is still the night before), never before the day it
// was for. For anything else, the day it is ticked on.
// Pure: tests/fromLast.test.mjs.
const pad = (n) => String(n).padStart(2, '0')
const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const num = (day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000 }

// Days from one to the next: every N days or weeks for a task, a week for a step
// on one weekday. 0 when there is no single number, and then it isn't counted.
export function everyDays(task) {
  const n = Math.max(1, Number(task?.interval) || 1)
  if (task?.freq === 'daily') return n
  return (task?.freq || 'weekly') === 'weekly' && task?.days?.length === 1 ? 7 * n : 0
}

export function lastRule(last, every, day) {
  if (!last?.length || !(every > 0)) return null
  const here = last.filter(x => x.from === day)
  if (here.length) return here.some(x => !x.other)
  // The latest of them, whatever order they were recorded in, so it is never sooner.
  const at = last.filter(x => x.from < day).map(x => x.at).sort().at(-1)
  if (!at) return null
  const gap = num(day) - num(at)
  return gap > 0 && gap % every === 0
}

export function withLast({ meta = {}, completions = {}, dayNotes = {}, medIds = {}, log = [], commitments = [] } = {}) {
  const want = []
  for (const [id, m] of Object.entries(meta || {})) {
    if (m?.fromLast) want.push({ id, key: id, since: m.fromLast, med: !!medIds?.[id] })
    for (const s of m?.subtasks || []) if (s?.fromLast && s.id) want.push({ id, step: s.id, key: `${id}~${s.id}`, since: s.fromLast, med: !!medIds?.[id] })
  }
  if (!want.length) return meta
  const tapped = {}
  for (const l of log || []) { const t = Date.parse(l?.ts || ''); if (l?.storageKey && Number.isFinite(t) && !(tapped[l.storageKey] > t)) tapped[l.storageKey] = t }
  // Steps that stand for one of these inside another task (`of`).
  const inside = []
  for (const [id, m] of Object.entries(meta)) for (const s of m?.subtasks || []) if (s?.of && s.only && completions[`${s.only}_${id}~${s.id}`] === true) inside.push([s.of, s.only])
  for (const c of commitments || []) for (const s of c?.subtasks || []) if (s?.of && s.done && c.date) inside.push([s.of, c.date])
  const out = { ...meta }
  for (const w of want) {
    const last = []
    for (const [k, done] of Object.entries(completions || {})) {
      const from = k.slice(0, 10)
      if (done !== true || k.slice(11) !== w.key || k[10] !== '_' || from < w.since || dayNotes?.[k]?.skipped) continue
      let at = from
      if (w.med) {
        const gave = Date.parse(dayNotes?.[k]?.takenAt || ''), tap = tapped[k]
        if (Number.isFinite(gave)) at = dayOf(gave)
        else if (tap) { const d = dayOf(tap - 4 * 3600000); if (d > from) at = d }
      }
      last.push({ from, at })
    }
    if (!w.step) for (const [of, day] of inside) if (of === w.id && day >= w.since && !last.some(x => x.from === day)) last.push({ from: day, at: day, other: true })
    last.sort((a, b) => a.from.localeCompare(b.from))
    if (!last.length) continue
    out[w.id] = w.step ? { ...out[w.id], subtasks: out[w.id].subtasks.map(s => s.id === w.step ? { ...s, last } : s) } : { ...out[w.id], last }
  }
  return out
}
