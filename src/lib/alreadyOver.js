// src/lib/alreadyOver.js
// ─────────────────────────────────────────────────────────────
// Has a task's time already come and gone?
//
// Scheduling something into time that's already over means you're writing
// down what happened, not planning it — so it lands checked off. That covers
// a day that's already gone, and also earlier today: "walked Prince 6:00–6:34"
// added at 6:40 shouldn't sit there as overdue.
//
//   • a day before today            → over
//   • today, with a time            → over once its end (start + duration,
//                                     or the end of its last extra slot) has passed
//   • today with no time, or later  → not over
// ─────────────────────────────────────────────────────────────

const pad = n => String(n).padStart(2, '0')
export const dayKeyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function minsOf(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ''))
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

// The end of the task on its own day, in minutes after midnight, or null when
// it has no time. Extra slots are the same task done again later that day.
export function endMins({ time, durationMins, extraSlots } = {}) {
  const start = minsOf(time)
  if (start == null) return null
  let end = start + (Number(durationMins) || 0)
  for (const s of Array.isArray(extraSlots) ? extraSlots : []) {
    const st = minsOf(s && s.time)
    if (st == null) continue
    end = Math.max(end, st + (Number(s.durationMins) || 0))
  }
  return end
}

export function isAlreadyOver(task, now = new Date()) {
  const date = task && task.date
  if (!date) return false
  const today = dayKeyOf(now)
  if (date > today) return false
  const end = endMins(task)
  if (end == null) return date < today
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d, 0, end).getTime() <= now.getTime()
}


// Only an explicit scheduling change means "log this as having happened".
// Viewing a past date, moving other tasks as a side effect, and editing a
// title or note must not check off an old unfinished task.
export function shouldBackfillSchedule(before, changes, now = new Date()) {
  if (!before?.id || before.done) return false
  const next = { ...before, ...changes }
  if (next.block || next.openEndedTimer || next.done) return false
  const slots = task => (Array.isArray(task.extraSlots) ? task.extraSlots : [])
    .map(s => [minsOf(s?.time), Number(s?.durationMins) || 0]).sort((a,b) => a[0]-b[0] || a[1]-b[1])
  const moved = (before.date || null) !== (next.date || null)
    || minsOf(before.time) !== minsOf(next.time)
    || (Number(before.durationMins) || 0) !== (Number(next.durationMins) || 0)
    || JSON.stringify(slots(before)) !== JSON.stringify(slots(next))
  return moved && isAlreadyOver(next, now)
}

// Tapping a past gap on the day opens a new task for what you did in it, so that
// task is saved as done. Given another day it isn't what filled the gap, and one
// that's still going isn't over.
export const fillsPastGap = (preset, task, day) =>
  !!preset?.done && !!task?.date && task.date === day && !task.done && !task.openEndedTimer
