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
