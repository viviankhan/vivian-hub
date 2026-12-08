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
// ─────────────────────────────────────────────────────────────

// items: [{ id, start (minutes), dur (minutes, 0 for a point in time), block, inRoutine }]
// Returns the ids of the plain events (not already blocks) that wholly contain
// a strictly shorter event, or that are still going when a block starts. Two
// events of the same length never swallow each other; otherwise one that only
// partly overlaps another is left alone.
// The shortest event that can hold another one.
export const MIN_CONTAINER_MINS = 30

export function autoBlockIds(items) {
  const timed = (items || []).filter(x => x && x.id != null && Number.isFinite(x.start) && !x.inRoutine)
  const out = new Set()
  for (const c of timed) {
    const cDur = c.dur || 0
    // A quick task (check email, 15 min) never becomes a container: something
    // at the same time is just next to it, not inside it.
    if (c.block || cDur < MIN_CONTAINER_MINS) continue
    const cEnd = c.start + cDur
    const holds = timed.some(x => {
      if (x.id === c.id) return false
      const xDur = x.dur || 0
      if (xDur < cDur && x.start >= c.start && x.start < cEnd && x.start + xDur <= cEnd) return true
      // A block that starts while this is still going is swallowed by it
      // (staining that runs into After Work), however long the block runs.
      // …when most of that block falls inside this (a real run-over), not
      // when a block merely begins before this ends.
      return !!x.block && x.start > c.start && x.start < cEnd && (x.start + xDur - cEnd) < cDur
    })
    if (holds) out.add(c.id)
  }
  return out
}
