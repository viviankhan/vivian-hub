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
//   withLast({ meta, completions, dayNotes, medIds, log, commitments, names }) → meta,
//     with `last` on each such task or step: [{ from, at, other }], oldest first
//       from   the day it was recorded for
//       at     the day it was really done, which the next one counts from
//       other  done inside another task that day (added to it from the inventory),
//              or as the step or task of the same name
//     names: { taskId: title }, to tell a step and a task with the same name apart from strangers
//   lastRule(last, every, day) → true or false, or null for its usual days
//
// A step that repeats every few days (every other day) is counted this way too,
// from the day that rule was set, and so is a step added to another task from its
// inventory (stepList.js `guestId`): its tick is read from the host's inventory,
// so it still counts once the step itself is gone from the list. A step with the
// same name as a repeating task is the same thing as that task (Wind down's
// Shower and the Shower itself, 2026-12-28): done as either, both count from then.
//
// Weekly with no weekday picked is counted this way too. Vivian (2026-12-27):
// "not specifying a day should default to adding it on after a week since the
// last" one until it's done, "then remove, rinse, and repeat". So that one is due from a week after the last, every day until it's done (`waits`),
// and anything recorded before it was set still counts as the last time.
//
// The day it was really done: for a medication, the time you gave; else the day
// you ticked it (before 4 AM is still the night before), never before the day it
// was for. For anything else, the day it is ticked on.
// Pure: tests/fromLast.test.mjs.
const pad = (n) => String(n).padStart(2, '0')
const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const num = (day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000 }

const todayKey = () => dayOf(Date.now())

// Weekly, on no particular day: it waits until it's done.
export const waits = (t) => !!t?.fromLast && (t.freq || 'weekly') === 'weekly' && !t.days?.length
export function waitingOn(task, day, today = todayKey()) {
  const last = task.last || [], here = last.filter(x => x.from === day)
  if (here.length) return here.some(x => !x.other)
  if (day < task.fromLast) return false
  const every = everyDays(task), at = last.filter(x => x.from < day).map(x => x.at).sort().at(-1)
  const due = at ? num(at) + every : num(task.fromLast)
  if (day <= today) return num(day) >= due
  // A day to come: once, where it is next expected, then a week after that.
  const gap = num(day) - Math.max(due, num(today), task.startDate ? num(task.startDate) : 0)
  return gap >= 0 && gap % every === 0
}

// Days from one to the next: every N days or weeks for a task, a week for a step
// on one weekday. 0 when there is no single number, and then it isn't counted.
export function everyDays(task) {
  const n = Math.max(1, Number(task?.interval) || 1)
  if (task?.freq === 'daily') return n
  if (waits(task)) return 7 * n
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

// Every few days, by its own rule: counted from the last time like the task would be.
const spaced = (s) => s?.repeat?.freq === 'daily' && (Number(s.repeat.interval) || 1) > 1
export const sameName = (a, b) => !!a && !!b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase()

// A task that is also a step of another one is on the day once, as that step.
// Vivian (2027-01-01): "Why tf did have shower and then shower again in the
// checklist of wind down". Counted together they are always due on the same day,
// so the Shower task and Wind down's Shower were both there. Each such task gets
// `heldIn`, where it is a step; occurrences.js leaves it out on the days it is.
// Only the pairs that count as one above: the step is the task's own from the
// inventory (`of`), or has its name and is counted from the last time too.
// Never a medication, or anything inside one.
//   copies: a repeating task changed for one day keeps its steps in its own copy.
export function withHeld(rows, { commitments = [], medIds = {}, nameOf = (t) => t.label } = {}) {
  return rows.map(t => {
    if (!t.fromLast || t.block || medIds[t.id]) return t
    const heldIn = []
    for (const host of rows) {
      if (host.id === t.id || medIds[host.id]) continue
      const steps = (host.subtasks || []).filter(s => s?.of === t.id || ((s?.fromLast || spaced(s)) && sameName(s.text, nameOf(t))))
      if (!steps.length) continue
      const copies = commitments.filter(c => c?.date && String(c.id).startsWith(`occ-${host.id}-`)
        && (c.subtasks || []).some(s => s?.of === t.id || steps.some(x => x.id === s?.id))).map(c => c.date)
      heldIn.push({ host, steps, copies })
    }
    return heldIn.length ? { ...t, heldIn } : t
  })
}

export function withLast({ meta = {}, completions = {}, dayNotes = {}, medIds = {}, log = [], commitments = [], names = {} } = {}) {
  const want = []
  for (const [id, m] of Object.entries(meta || {})) {
    if (m?.fromLast) want.push({ id, since: waits(m) ? '' : m.fromLast, med: !!medIds?.[id], ids: [id], text: names?.[id] })
    for (const s of m?.subtasks || []) if ((s?.fromLast || spaced(s)) && s.id) {
      // The same step in the series this one was split from: "this and future"
      // makes a new series, and the last dose is still the last dose.
      const ids = Object.keys(meta).filter(k => k === id || (meta[k]?.subtasks || []).some(x => x?.id === s.id && x.text === s.text))
      const rule = { ...(s.repeat || { days: s.days }), fromLast: s.fromLast }
      want.push({ id, step: s.id, since: waits(rule) ? '' : (s.fromLast || s.repeat?.since || ''), med: !!medIds?.[id], ids, text: s.text })
    }
  }
  if (!want.length) return meta
  // A task with a counted step's name, only to read when it was done (`quiet`: nothing is written on it).
  for (const w of want.filter(x => x.step)) for (const [id, title] of Object.entries(names || {}))
    if (sameName(title, w.text) && !want.some(x => !x.step && x.id === id)) want.push({ id, since: '', med: !!medIds?.[id], ids: [id], text: title, quiet: true })
  const tapped = {}
  for (const l of log || []) { const t = Date.parse(l?.ts || ''); if (l?.storageKey && Number.isFinite(t) && !(tapped[l.storageKey] > t)) tapped[l.storageKey] = t }
  // Steps that stand for one of these inside another task (`of`).
  const inside = []
  for (const [id, m] of Object.entries(meta)) for (const s of m?.subtasks || []) if (s?.of && s.only && completions[`${s.only}_${id}~${s.id}`] === true) inside.push([s.of, s.only])
  for (const c of commitments || []) for (const s of c?.subtasks || []) if (s?.of && s.done && c.date) inside.push([s.of, c.date])
  // A guest from the inventory, ticked: it counts whether or not the step is still in the list.
  for (const [k, done] of Object.entries(completions || {})) {
    const g = done === true && /^(\d{4}-\d{2}-\d{2})_(.+)~inv-(.+)-\d{4}-\d{2}-\d{2}$/.exec(k)
    const item = g && (meta[g[2]]?.inventory || []).find(x => x?.id === g[3])
    if (item?.of && !dayNotes?.[k]?.skipped) inside.push([item.of, g[1]])
  }
  // A repeating task changed for one day is a copy with its own id.
  const copies = (commitments || []).map(c => ({ c, of: /^occ-(.+)-\d{4}-\d{2}-\d{2}$/.exec(String(c?.id ?? ''))?.[1] })).filter(x => x.of && x.c.date)
  const gather = (w) => {
    const last = [], keys = new Set(w.ids.map(i => w.step ? `${i}~${w.step}` : i))
    for (const [k, done] of Object.entries(completions || {})) {
      const from = k.slice(0, 10)
      if (done !== true || !keys.has(k.slice(11)) || k[10] !== '_' || from < w.since || dayNotes?.[k]?.skipped) continue
      let at = from
      if (w.med) {
        const gave = Date.parse(dayNotes?.[k]?.takenAt || ''), tap = tapped[k]
        if (Number.isFinite(gave)) at = dayOf(gave)
        else if (tap) { const d = dayOf(tap - 4 * 3600000); if (d > from) at = d }
      }
      last.push({ from, at })
    }
    for (const { c, of } of copies) {
      if (!w.ids.includes(of) || c.date < w.since || last.some(x => x.from === c.date)) continue
      const key = w.step ? `${c.id}~${w.step}` : c.id
      const done = w.step ? (c.subtasks || []).some(x => x?.id === w.step && x.done) : c.done
      // The copy shows it that day, so the series doesn't have to.
      if (done || completions[key] === true || completions[`${c.date}_${key}`] === true) last.push({ from: c.date, at: c.date, other: true })
    }
    if (!w.step) for (const [of, day] of inside) if (of === w.id && day >= w.since && !last.some(x => x.from === day)) last.push({ from: day, at: day, other: true })
    return last
  }
  const lasts = want.map(gather)
  // A step and a task of the same name: done as either, and it was done.
  want.forEach((w, i) => {
    for (let j = 0; j < want.length; j++) {
      const k = want[j]
      if (j === i || !!w.step === !!k.step || !sameName(w.text, k.text)) continue
      for (const x of lasts[j]) if (x.from >= w.since && !lasts[i].some(y => y.from === x.from)) lasts[i].push({ from: x.from, at: x.at, other: true })
    }
  })
  const out = { ...meta }
  want.forEach((w, i) => {
    if (w.quiet) return
    const last = lasts[i].sort((a, b) => a.from.localeCompare(b.from))
    if (!last.length) return
    out[w.id] = w.step ? { ...out[w.id], subtasks: out[w.id].subtasks.map(s => s.id === w.step ? { ...s, last } : s) } : { ...out[w.id], last }
  })
  return out
}
