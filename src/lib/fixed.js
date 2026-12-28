// src/lib/fixed.js
// A fixed thing keeps its time when you shift your day: a class, a meeting,
// an appointment. Everything else moves with you.
//
import { travelBetween, TRAVEL_MINS } from './placeClash.js'

// The task's own "Fixed time" switch decides (fixed: true / false). Where you
// have never touched it, class, meeting, deadline and urgent things count as
// fixed, the way they always have.
export const FIXED_BY_DEFAULT = new Set(['class', 'meeting', 'deadline', 'urgent'])
export function isFixed(item) {
  if (!item) return false
  if (item.fixed === true) return true
  if (item.fixed === false) return false
  return FIXED_BY_DEFAULT.has(item.tag ?? item.cat ?? '')
}

// Context clues that a new thing happens at a set time someone else chose.
// Used when a task arrives without the switch set (the assistant, an import,
// the one-time stamp of what was already on the calendar). Returns true, or
// undefined when there is nothing to go on (so it stays movable, and the
// switch in the editor has the last word either way).
const FIXED_WORDS = /\b(class|lecture|seminar|course|lab meeting|meeting|appointment|appt|consultation|consult|interview|exam|midterm|final|quiz|orientation|reception|ceremony|conference|webinar|training|workshop|rounds|clinic|shift|flight|reservation|booking|deadline|due|defen[cs]e|presentation|rehearsal|recital|session|cti)\b/i
export function guessFixed({ title = '', text = '', label = '', tag = '', cat = '', cats = [] } = {}) {
  if ([tag, cat, ...(cats || [])].some(c => FIXED_BY_DEFAULT.has(c))) return true
  return FIXED_WORDS.test(`${title} ${text} ${label}`) ? true : undefined
}
// What the assistant said wins; else the clues.
export function fixedFor(action) {
  if (typeof action?.fixed === 'boolean') return action.fixed
  return guessFixed({ title: action?.title, cats: action?.categoryIds || [], cat: action?.cat })
}

// You slept past the start of your day. Given when the phone was first picked
// up (wokeMin, minutes into the day), what should slide later, and by how
// much? Everything not fixed and not ticked by hand, from the first task you
// slept through onward, moves by the gap between that task's start and when
// you woke (rounded up to 5 min). Nothing happens for a gap under 15 minutes,
// or when no task had already ended by the time you woke.
// items: [{ id, mins, dur, fixed/tag, byHand, isBlock }]
export function wakeShiftPlan(items, wokeMin) {
  const movable = (items || []).filter(t => t.mins != null && !isFixed(t) && !t.byHand)
  const slept = movable.filter(t => !t.isBlock && t.mins + (t.dur || 0) <= wokeMin).sort((a, b) => a.mins - b.mins)
  if (!slept.length) return null
  const first = slept[0]
  const delta = Math.ceil((wokeMin - first.mins) / 5) * 5
  if (delta < 15) return null
  return { pivotId: first.id, delta, ids: movable.filter(t => t.mins >= first.mins).map(t => t.id) }
}

// Arrived late at a place: what was planned inside that block starts from when
// you got there, each one later by the same amount.
//   late:  [{ id, planned, end, delta }]  blocks reached `delta` min after `planned`
//   tasks: [{ id, base, moved, fixed/tag }]  base = planned start (min); moved = already moved by hand today
// Returns { taskId: newStart }. Fixed things and hand-moved ones are left out.
export function arrivalShifts(late, tasks) {
  const out = {}
  for (const t of tasks || []) {
    if (t.base == null || t.moved || isFixed(t)) continue
    const b = (late || []).find(l => l.id !== t.id && t.base >= l.planned && t.base < l.end)
    if (b) out[t.id] = t.base + b.delta
  }
  return out
}

// Slept in, worked out fresh each time rather than applied once: given when
// the phone was first picked up (wokeMin), every task and block that isn't
// fixed and hasn't been moved by hand slides later by the gap between the
// first thing you slept through and when you woke (rounded up to 5 min).
// Because nothing is saved, it is the same on every device, it needs no
// "apply", and moving any one thing yourself simply takes that thing out.
//   tasks: [{ id, base, dur, moved, fixed/tag, isBlock }]
// Returns { id: newStart }. Empty when you were up in time (under 15 min
// late), when nothing had ended before you woke, or when the gap is over four
// hours (a phone left untouched is not a lie-in).
// Sleep keeps its time, so what leads up to it (the night routine, meds, Wind
// down) does too: a late morning doesn't push it onto Sleep.
export const BEDTIME_FROM = 21 * 60
export function wakeShifts(tasks, wokeMin) {
  if (wokeMin == null) return {}
  const can = (tasks || []).filter(t => t.base != null && !t.moved && !isFixed(t) && t.base < BEDTIME_FROM)
  const slept = can.filter(t => !t.isBlock && t.base + (t.dur || 0) <= wokeMin)
  if (!slept.length) return {}
  const first = Math.min(...slept.map(t => t.base))
  const delta = Math.ceil((wokeMin - first) / 5) * 5
  if (delta < 15 || delta > 240) return {}
  const out = {}
  for (const t of can) {
    // A container may open before its first task. Move its whole band rather
    // than separating the wake-up task from the routine it belongs to.
    if (t.base >= first || (t.isBlock && first < t.base + (t.dur || 0))) out[t.id] = t.base + delta
  }
  return out
}

// Moved times that can't be true any more are dropped before the day is drawn.
// A morning of repeated shifts leaves times pinned in impossible places, and a
// pinned time is treated as "you put it there", which then blocks the rules
// that would have fixed it. So, of the day's moved times:
//   - a task pinned to END before you woke is not kept (nothing happens while
//     you are asleep);
//   - a block you arrived at (Work) pinned to start LATER than you got there
//     is not kept (you were there);
//   - a task planned inside a block you reached late, pinned to before you
//     got there, is not kept (work tasks don't happen before work).
// Dropping one hands that task back to the sleep-in and late-arrival rules.
//   moves: { id: mins }   tasks: [{ id, base, dur, isBlock, arrived (mins|null) }]
//   wokeMin: minutes | null
// Returns the moves worth keeping (a new object).
export function saneMoves(moves, tasks, wokeMin) {
  const out = { ...(moves || {}) }
  const list = tasks || []
  const lateBlocks = list.filter(t => t.isBlock && t.arrived != null && t.base != null && t.arrived - t.base >= 10)
  for (const t of list) {
    const m = out[t.id]
    if (m == null) continue
    if (t.isBlock) { if (t.arrived != null && m > t.arrived) delete out[t.id]; continue }
    if (wokeMin != null && m + (t.dur || 0) <= wokeMin) { delete out[t.id]; continue }
    const b = t.base == null ? null : lateBlocks.find(l => l.id !== t.id && t.base >= l.base && t.base < l.base + (l.dur || 0))
    if (b && m < b.arrived) delete out[t.id]
  }
  return out
}

// Running behind, with something fixed ahead. Sliding the day later is not
// enough on its own: an hour late, the 9:30 task lands on top of the 10:00
// seminar. So a task that was slid (by waking or arriving late) onto something
// fixed goes to just after it, one after another, in their order. Nothing is
// ever taken off the day for this. Vivian (2026-12-26): "Everything is supposed
// to shift based on where I am, not fucking disappear".
//   shifts: { id: newStart }                (from wakeShifts / arrivalShifts)
//   tasks:  [{ id, dur, isBlock }]
//   fixed:  [{ start, end }]                today's fixed things
// → { id: newStart }
export function stepAround(shifts, tasks, fixed) {
  const out = { ...(shifts || {}) }
  const busy = (fixed || []).filter(f => f.end > f.start).sort((a, b) => a.start - b.start)
  if (!busy.length) return out
  const slid = (tasks || []).filter(t => out[t.id] != null && !t.isBlock).sort((a, b) => out[a.id] - out[b.id])
  for (const t of slid) {
    const dur = Math.max(5, t.dur || 0), hit = (s) => busy.find(f => s < f.end && s + dur > f.start)
    let s = out[t.id], h = hit(s)
    if (!h) continue
    for (let i = 0; h && i < 100; i++) { s = h.end; h = hit(s) }
    out[t.id] = s
    busy.push({ start: s, end: s + dur }); busy.sort((a, b) => a.start - b.start)
  }
  return out
}

// ── Around an appointment ──
// Vivian (2026-12-28), of a long flexible task and a doctor's appointment: it
// "cannot coexist with a doctor appointment. It needs to have something that
// lets it smartly split up with room to spare if the user would like that to
// happen. Context cues help for whether that should be asked." The same day a
// three-hour task had slid four minutes onto a fixed appointment, with no
// travel time left: "A flexible task should end before a fixed one."
//
// So a flexible task that runs into something fixed ends before it, with time
// to get there, and the rest of it comes right after, with time to get back.
// The cues settle it, so nothing is asked: a long task of your own (an hour or
// more, with half an hour of it before) can be split; a trip, a meal, a dose, a
// hands-on lab step, a block, or something with someone can't, and goes whole
// to after it, as before. What was split is said in one line, with Undo
// (components/FitNote.jsx), and is kept as the day's moves (lib/fitDay.js).
// "With room to spare": a quarter hour each side at least, also when no place is known.
export const SPLIT = { least: 60, before: 30, after: 5, room: 15 }
export const splitRoom = (from, to) => Math.max(SPLIT.room, roomBetween(from, to))

// Minutes to leave between a task and something fixed: the trip between their
// places when both are known; the usual trip when only the fixed thing is
// somewhere (you're where the day has you, it's elsewhere); none otherwise.
export function roomBetween(from, to) {
  if (!to) return 0
  if (!from) return to.kind === 'lab' ? 0 : TRAVEL_MINS
  return travelBetween(from, to)
}

// item: { start (or mins), dur, isBlock, trip, busy, meal, person, med, split }
// wall: { mins, dur }   room: minutes kept on each side (roomBetween)
// → { before: { start, dur }, after: { start, dur }, room } or null when it
//   can't be split, or isn't running into the wall at all.
export function splitAround(item, wall, room = 0) {
  if (!item || !wall || !(item.dur >= SPLIT.least)) return null
  if (item.isBlock || item.trip || item.busy || item.meal || item.person || item.med || item.split === false) return null
  const start = Number.isFinite(item.start) ? item.start : item.mins
  if (!Number.isFinite(start) || !Number.isFinite(wall.mins)) return null
  const end = start + item.dur, wallEnd = wall.mins + Math.max(0, wall.dur || 0)
  if (!(start < wall.mins && end > wall.mins)) return null
  const pad = Math.max(0, room || 0), before = wall.mins - pad - start
  if (before < SPLIT.before) return null
  return { before: { start, dur: before }, after: { start: wallEnd + pad, dur: Math.max(SPLIT.after, item.dur - before) }, room: pad }
}
