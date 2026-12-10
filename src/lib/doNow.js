// src/lib/doNow.js
// ─────────────────────────────────────────────────────────────
// "Do this now": the one thing to do at this moment, worked out from today's
// timed tasks and their checklists, so nothing has to be decided.
//
// The day is read as one line. Tasks are taken in the order they start; two
// that overlap are done one after the other, the earlier-starting first. A task
// with a checklist is done a step at a time.
//
//   items: [{ key, title, start, dur, done, steps: [{ id, text, done }], fixed }]
//          (fixed: a set time that doesn't move, like a meeting)
//          start and dur in minutes from midnight; done tasks and time blocks
//          are left out by the caller or by `done`.
//
// Pure: no clock, no storage. tests/doNow.test.mjs.
// ─────────────────────────────────────────────────────────────
import { startShares, usualTime, FALLBACK_MS } from './stepTimer.js'

const MIN = 60000
// A task stays "now" this long after its time is up, if it still isn't ticked.
// After that it counts as missed, so one unticked task can't hold up the day.
export const GRACE_MINS = 30

const endOf = (it) => it.start + Math.max(0, it.dur || 0)
const openSteps = (it, skipped) => (it.steps || []).filter(s => s && (s.text || '').trim() && !s.done && !skipped.has(`${it.key}/${s.id}`))

// The day in the order it is done: open, timed tasks by start time; same start,
// the longer one first (it is usually the one the shorter sits inside).
export function dayLine(items) {
  return (items || [])
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => it && !it.done && Number.isFinite(it.start))
    .sort((a, b) => a.it.start - b.it.start || (b.it.dur || 0) - (a.it.dur || 0) || a.i - b.i)
    .map(({ it }) => it)
}

// What to do now.
//   nowMins: minutes since midnight.
//   opts.skipped: Set of task keys and "taskKey/stepId" keys put aside today.
//   opts.early:   Set of task keys started before their time.
// → {
//     mode: 'do' | 'wait' | 'clear',
//     item, step,           the task and (if it has a checklist) the step to do
//     stepIndex, stepCount, which step of how many still open
//     then,                 { kind: 'step', step } | { kind: 'task', item } | null
//     upcoming,             (mode 'wait') the next task, not started yet
//     missed,               tasks whose time ended over GRACE_MINS ago, unticked
//   }
export function whatNow(items, nowMins, opts = {}) {
  const skipped = opts.skipped instanceof Set ? opts.skipped : new Set(opts.skipped || [])
  const early = opts.early instanceof Set ? opts.early : new Set(opts.early || [])
  const line = dayLine(items).filter(it => !skipped.has(it.key))
  const missed = line.filter(it => !early.has(it.key) && endOf(it) + GRACE_MINS <= nowMins)
  const live = line.filter(it => !missed.includes(it))
  // Of the tasks whose time has come, the earliest is done first, unless one
  // at a fixed time (a meeting, a class) has started: that one comes first, and
  // what was left resumes after it.
  const started = live.filter(it => it.start <= nowMins || early.has(it.key))
  const current = started.find(it => it.fixed && it.start <= nowMins && endOf(it) > nowMins) || started[0] || null
  if (!current) {
    const upcoming = live[0] || null
    return { mode: upcoming ? 'wait' : 'clear', item: null, step: null, stepIndex: 0, stepCount: 0, then: null, upcoming, missed }
  }
  const steps = openSteps(current, skipped)
  const step = steps[0] || null
  const after = live.find(it => it !== current) || null
  const then = steps[1] ? { kind: 'step', step: steps[1] }
    : after ? { kind: 'task', item: after } : null
  const all = (current.steps || []).filter(s => s && (s.text || '').trim())
  return {
    mode: 'do', item: current, step,
    stepIndex: step ? all.length - steps.length + 1 : 0, stepCount: all.length,
    then, upcoming: null, missed,
  }
}

// How long the step about to start gets, in ms: its share of the time left in
// its task, the shares going by what each open step usually takes (an even
// split where there is no record). When the task's time is already used up,
// the step gets what it usually takes, or FALLBACK_MS.
//   leftMs: time left in the task when the step starts.
export function stepAllot({ steps, stepId, leftMs, runs = [], task }) {
  const list = (steps || []).filter(s => s && (s.text || '').trim())
  if (!list.some(s => s.id === stepId)) return null
  const items = list.map(s => ({ id: s.id, usualMs: usualTime(runs, { task, step: s.id, text: s.text })?.ms }))
  const total = Number.isFinite(leftMs) && leftMs >= MIN ? leftMs : null
  const shares = startShares(items, total)
  const ms = shares[stepId]
  return Number.isFinite(ms) && ms > 0 ? Math.round(ms) : FALLBACK_MS
}

// Minutes as "45 min" or "1 h 10 min".
export function minsWords(m) {
  const n = Math.max(0, Math.round(m))
  if (n < 60) return `${n} min`
  const h = Math.floor(n / 60), r = n % 60
  return r ? `${h} h ${r} min` : `${h} h`
}

// Each step's planned minutes, for the checklist on the day: the task's length
// shared out by what each step usually takes (even split with no record).
//   → { [stepId]: minutes }
export function stepPlanMins({ steps, durMins, runs = [], task }) {
  const list = (steps || []).filter(s => s && (s.text || '').trim())
  if (!list.length) return {}
  const items = list.map(s => ({ id: s.id, usualMs: usualTime(runs, { task, step: s.id, text: s.text })?.ms }))
  const shares = startShares(items, Number.isFinite(durMins) && durMins > 0 ? durMins * MIN : null)
  const out = {}
  for (const s of list) out[s.id] = Math.max(1, Math.round((shares[s.id] || FALLBACK_MS) / MIN))
  return out
}
