// src/lib/fixed.js
// A fixed thing keeps its time when you shift your day: a class, a meeting,
// an appointment. Everything else moves with you.
//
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
