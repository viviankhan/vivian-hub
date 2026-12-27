// src/lib/jumpWay.js
// Where the small button that shows while you scroll takes you (ScrollJump.jsx).
// Vivian (2026-12-27): "Scrolling down above the current time jumps toward the
// time. Below the time jumps to the bottom. Up towards the time jumps to now.
// Above the now scrolling up jumps to the top."
//   y, max   where the page is, and the furthest it goes
//   now      where the page would be with now in the middle; null when the page has no now
//   away     Today is showing another day, so down goes back to today's now
//   ends     whether down can mean the bottom (Today only)
export const NEAR = 48   // this close to now counts as being there

export function jumpWay({ down, y, max, now = null, away = false, ends = false }) {
  // Now can be too near an end of the page to sit in the middle.
  const gap = now == null ? 0 : Math.max(0, Math.min(max, now)) - y
  if (down) {
    if (away || gap > NEAR) return 'now'
    return ends && y < max - 1 ? 'bottom' : null
  }
  if (gap < -NEAR) return 'now'
  return y > 0 ? 'top' : null
}
