// src/lib/repeatRule.js
// Whether something that repeats lands on a day. One rule for a repeating task
// and for a step with its own repeat (stepList.js).
import { everyDays, lastRule, waits, waitingOn } from './fromLast.js'

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

// Weekday name ("monday"…) for a "YYYY-MM-DD" date. Noon avoids any DST edge.
export function dowName(dateStr) {
  return DAY_NAMES[new Date(dateStr + 'T12:00:00').getDay()]
}

// Noon Date for a "YYYY-MM-DD" string (DST-safe for day math).
function noon(dateStr) {
  return new Date(dateStr + 'T12:00:00')
}
// Sunday (noon) of the week containing d.
function weekStart(d) {
  const x = new Date(d)
  x.setHours(12, 0, 0, 0)
  x.setDate(x.getDate() - x.getDay())
  return x
}
function daysInMonth(year, monthIdx) {
  return new Date(year, monthIdx + 1, 0).getDate()
}

// Is this recurring template active on the given date? Handles the optional
// start/end range plus the frequency rule:
//   • daily   — every `interval` days from the start date
//   • weekly  — on the chosen weekdays, every `interval` weeks (default; also
//               the back-compat path for tasks with no freq set)
//   • monthly — on a day-of-month, every `interval` months
//   • yearly  — on the start date's month and day, every `interval` years
//               (birthdays, anniversaries); Feb 29 lands on Feb 28 otherwise
// interval defaults to 1 (every day/week/month); intervals > 1 anchor on the
// task's start date.
export function recurringActiveOn(task, dateStr) {
  if (task.startDate && dateStr < task.startDate) return false
  if (task.endDate && dateStr > task.endDate) return false

  // Counted from the last time it was done (lib/fromLast.js).
  if (waits(task)) return waitingOn(task, dateStr)
  const counted = task.last ? lastRule(task.last, everyDays(task), dateStr) : null
  if (counted != null) return counted

  const freq = task.freq || 'weekly'
  const interval = Math.max(1, Number(task.interval) || 1)
  const date = noon(dateStr)
  const anchor = task.startDate ? noon(task.startDate) : null

  if (freq === 'daily') {
    if (interval === 1 || !anchor) return true
    const diff = Math.round((date - anchor) / 86400000)
    return diff >= 0 && diff % interval === 0
  }

  if (freq === 'monthly') {
    const wantDay = Number(task.monthDay) || (anchor ? anchor.getDate() : date.getDate())
    const eff = Math.min(wantDay, daysInMonth(date.getFullYear(), date.getMonth()))
    if (date.getDate() !== eff) return false
    if (interval === 1 || !anchor) return true
    const diff = (date.getFullYear() * 12 + date.getMonth()) - (anchor.getFullYear() * 12 + anchor.getMonth())
    return diff >= 0 && diff % interval === 0
  }

  if (freq === 'yearly') {
    // Needs an anchor to know which day of the year; without a start date the
    // month/day stored alongside the rule stands in.
    const month = anchor ? anchor.getMonth() : (Number(task.month) || 1) - 1
    const wantDay = Number(task.monthDay) || (anchor ? anchor.getDate() : 1)
    if (date.getMonth() !== month) return false
    if (date.getDate() !== Math.min(wantDay, daysInMonth(date.getFullYear(), month))) return false
    if (interval === 1 || !anchor) return true
    const diff = date.getFullYear() - anchor.getFullYear()
    return diff >= 0 && diff % interval === 0
  }

  // weekly (default + legacy tasks)
  if (!(task.days || []).includes(dowName(dateStr))) return false
  if (interval === 1 || !anchor) return true
  const diff = Math.round((weekStart(date) - weekStart(anchor)) / (7 * 86400000))
  return diff >= 0 && diff % interval === 0
}
