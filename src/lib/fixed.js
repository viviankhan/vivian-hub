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
export function wakeShifts(tasks, wokeMin) {
  if (wokeMin == null) return {}
  const can = (tasks || []).filter(t => t.base != null && !t.moved && !isFixed(t))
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
// seminar. So every task that has been slid (by waking late or arriving
// late) is checked against the fixed things, and where it would now collide:
//   - what can be cut is cut for the day (a walk, breakfast, a chore);
//   - what can't (work, study, medication) steps to just after the fixed thing.
// "Can be cut" is anything that is not work-like and not medication. Tasks you
// have marked to keep (the Keep button on the day) are never cut; they step
// around instead.
//   shifts: { id: newStart }                (from wakeShifts / arrivalShifts)
//   tasks:  [{ id, dur, tag, med, isBlock, keep }]
//   fixed:  [{ start, end }]                today's fixed things
// → { shifts, cut: [ids] }
const NOT_CUTTABLE = new Set(['career', 'work', 'study', 'class', 'meeting', 'deadline', 'urgent', 'lab', 'bills', 'school', 'research'])
export function canBeCut(t) { return !!t && !t.isBlock && !t.med && !t.keep && !NOT_CUTTABLE.has(String(t.tag || '').toLowerCase()) }
export function behindPlan(shifts, tasks, fixed) {
  const out = { ...(shifts || {}) }, cut = []
  const F = (fixed || []).filter(f => f.end > f.start).sort((a, b) => a.start - b.start)
  if (!F.length) return { shifts: out, cut }
  for (const t of tasks || []) {
    if (out[t.id] == null || t.isBlock) continue
    const dur = Math.max(5, t.dur || 0)
    const hit = (s) => F.find(f => s < f.end && s + dur > f.start)
    let s = out[t.id], h = hit(s)
    if (!h) continue
    if (canBeCut(t)) { cut.push(t.id); delete out[t.id]; continue }
    for (let i = 0; h && i < F.length + 1; i++) { s = h.end; h = hit(s) }
    out[t.id] = s
  }
  return { shifts: out, cut }
}
