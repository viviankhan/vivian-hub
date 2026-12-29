// src/lib/nextTo.js
// "Start after last" and "End before next", under the time boxes in a task's sheet: when
// the thing before this one ends, and when the thing after it starts.
//
// App.jsx says what is on a day (setDayRows), so every task's sheet can ask, on any page.
//   row: { id, title, start, end, block, host }
// Minutes count from midnight of the day asked about, so one from the night before starts
// below 0. `end` is null while something is still running with no end. `host`: the
// block it is a component of, so a block never lines up with its own components.
let rowsFor = null
export const setDayRows = fn => { rowsFor = fn }
export const dayRows = date => (date && rowsFor?.(date)) || []

const DAY = 24 * 60
const LATE = 4 * 60   // what starts by 4 AM still counts as the same night

// A moment as minutes from midnight of `date`, by the clock (so a clock change can't shift it).
export function minsOn(date, ms) {
  const at = new Date(ms), noon = new Date(date + 'T12:00:00')
  const days = Math.round((new Date(at.getFullYear(), at.getMonth(), at.getDate(), 12) - noon) / 86400000)
  return days * DAY + at.getHours() * 60 + at.getMinutes()
}

// id: the task being edited, or null for a new one. at: its start, or where to look from when it has none.
// until: its end, when it has one.
export function besideTask(rows, { id = null, at, until = null }) {
  if (!Number.isFinite(at)) return { last: null, next: null }
  // A new task has no id, and a task outside any block has no host: those two blanks aren't a match.
  const own = r => id != null && (r.id === id || r.host === id)
  const others = (rows || []).filter(r => r && !own(r) && Number.isFinite(r.start))
  let last = null, next = null
  for (const r of others) {
    if (r.start < at) {
      // Still going with no end, or this one sits inside it (Work around lunch): not before it.
      if (r.end == null || r.end < 0 || r.end >= DAY) continue
      if (r.end > at && (r.block || r.end >= (until ?? at))) continue
      if (!last || r.end > last.end) last = r
    } else if (r.start > at && r.start < DAY + LATE && (!next || r.start < next.start)) next = r
  }
  return { last, next }
}
