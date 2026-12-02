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
  if (date < today) return true
  if (date > today) return false
  const end = endMins(task)
  return end != null && end <= now.getHours() * 60 + now.getMinutes()
}
