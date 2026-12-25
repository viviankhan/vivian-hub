// src/lib/autoBlocks.js
// ─────────────────────────────────────────────────────────────
// Events that hold other events become time blocks on their own.
//
// When something is scheduled inside a longer event (lunch at 12:30 during a
// 12–2 study session), the longer one is treated as a time block for the day,
// so what sits inside it nests in it — and a block inside that nests again,
// Russian-doll style. It's worked out fresh from the day's schedule each time
// rather than saved, so it undoes itself the moment the inner event moves out
// or is deleted, and the event itself is never rewritten.
//
// Steps of a routine (Sleep Tight at 10:30 in the night routine) sit out of
// this both ways: they're filed under their routine, not nested by time, so one
// landing inside an evening event would turn it into a block with nothing
// visible in it.
//
// A repeating task with steps of its own (Rise and Shine) never holds another
// task: its steps are what is in it, and only you put one there. A shower at
// 8:10 is its own row, not something that happens during the routine.
// ─────────────────────────────────────────────────────────────

import { seriesOf } from './stepTimer.js'

// Whether a task is a routine with steps of its own: a repeating task, or a
// one-day copy of one, that has a checklist.
export const hasOwnSteps = (id, steps, repeating = false) =>
  (repeating || seriesOf(id) !== String(id)) && (steps || []).some(s => (s?.text || '').trim())

// items: [{ id, start (minutes), dur (minutes, 0 for a point in time), block, inRoutine, ownSteps, place }]
// place: where it happens, when that is known (lib/placeClash.js). Coffee at
// Bravo never holds a step at the lab: the two can't happen together, so they
// stay side by side and the timeline flags them.
// Something inside two events that only partly overlap counts for one of
// them, not both (see below).
// Returns the ids of the plain events (not already blocks) that wholly contain
// a strictly shorter event, or that are still going when a block starts. Two
// events of the same length never swallow each other; otherwise one that only
// partly overlaps another is left alone.
// The shortest event that can hold another one.
export const MIN_CONTAINER_MINS = 30

export function autoBlockIds(items) {
  const timed = (items || []).filter(x => x && x.id != null && Number.isFinite(x.start) && !x.inRoutine)
  // A quick task (check email, 15 min) never becomes a container: something
  // at the same time is just next to it, not inside it.
  const can = timed.filter(c => !c.block && !c.ownSteps && (c.dur || 0) >= MIN_CONTAINER_MINS)
  const holds = (c, x) => {
    const cDur = c.dur || 0, xDur = x.dur || 0, cEnd = c.start + cDur
    if (c.place && x.place && c.place !== x.place) return false
    return x.id !== c.id && xDur < cDur && x.start >= c.start && x.start < cEnd && x.start + xDur <= cEnd
  }
  const out = new Set()
  // Something inside two events that only partly overlap (check email at 12
  // during both a reception 11–3 and a lab run 12–5) belongs to the one it is
  // closest to: the one that started most recently, then the shorter. Only
  // that one becomes its container. The other stays an event, so the two are
  // drawn overlapping rather than one boxed inside the other.
  // A time block counts here too: a task inside After Work that also falls in
  // a drive which started earlier belongs to After Work, so the drive stays a
  // task (its pill drawn behind the block) instead of an empty container.
  const blocks = timed.filter(c => c.block && (c.dur || 0) > 0)
  for (const x of timed) {
    const around = [...can, ...blocks].filter(c => holds(c, x))
    if (!around.length) continue
    around.sort((a, b) => b.start - a.start || (a.dur || 0) - (b.dur || 0))
    if (!around[0].block) out.add(around[0].id)
  }
  for (const c of can) {
    if (out.has(c.id)) continue
    const cDur = c.dur || 0, cEnd = c.start + cDur
    // An event that wholly holds another event is its container, whatever is
    // inside that one (Russian dolls).
    if (can.some(x => holds(c, x))) { out.add(c.id); continue }
    // A block that starts while this is still going is swallowed by it
    // (staining that runs into After Work), however long the block runs.
    // …when most of that block falls inside this (a real run-over), not
    // when a block merely begins before this ends.
    if (timed.some(x => !!x.block && x.start > c.start && x.start < cEnd && (x.start + (x.dur || 0) - cEnd) < cDur)) out.add(c.id)
  }
  return out
}
