// src/lib/doseRecords.js
// ─────────────────────────────────────────────────────────────
// Every scheduled dose in a stretch of days, and what you said about it. One
// answer per dose, read here by everything that needs it, so the medication
// card, Health and Insights can't disagree.
//
//   doseRecords({ recurring, exceptions, completions, dayNotes, medIds, from, to, now })
//     recurring   repeating tasks, already joined with their meta
//     from, to    'YYYY-MM-DD', both included, by this device's calendar
//   → oldest first: { key, taskId, stepId, title, date, time, dueMs, intervalDays,
//       status, reason, takenAtMs, delayedMs, taskTicked }
//
// status, always from your own taps, never from the clock or a place:
//   taken        ticked. takenAtMs is when, only if you gave a time.
//   skipped      you said you skipped it.
//   unavailable  you couldn't take it (`reason` 'notWithMe', 'other' or null).
//                It stays open: if you take it later, the same dose becomes
//                taken, with its real time and the reason kept.
//   notYet       its time hasn't come (an untimed dose: its day isn't over).
//   unanswered   its time has gone by and you haven't said. Not a missed dose.
//
// A step of a medication with days of its own (a weekly one inside "Morning
// meds") is a dose of its own. Ticking the task doesn't say you took it: it
// stays unanswered, with taskTicked true. Other steps are part of the task's.
//
// delayedMs is takenAtMs − dueMs when both are known. A late dose never moves
// the ones after it.
//
// Not covered: a hold from a doctor (nothing records one); medications that
// are one-off tasks; nested steps; and what the schedule used to be. The days
// come from the schedule as it is now, with its start, end and `from` dates,
// so changing a weekday changes which past days count as due.
//
// Pure: tested in tests/doseRecords.test.mjs.
// ─────────────────────────────────────────────────────────────
import { occKey, recurringActiveOn, splitTimePrefix } from './occurrences.js'
import { stepOnDay } from './stepList.js'
import { doseTakenAt } from './doseTime.js'

const pad = (n) => String(n).padStart(2, '0')
const nextDay = (key) => { const [y, m, d] = key.split('-').map(Number), x = new Date(y, m - 1, d + 1, 12); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` }
const dayNumber = (key) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000 }
const atTime = (key, h, min) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, h, min).getTime() }

export const UNAVAILABLE_REASONS = ['notWithMe', 'other']

// The id a dose is ticked and noted under: the task's own, or its step's.
export const doseId = (taskId, stepId = null) => stepId ? `${taskId}~${stepId}` : taskId

// Is this step a dose of its own? Only when it has days of its own that
// aren't simply the task's days.
export function isOwnDose(task, step) {
  const days = step?.days
  if (!step?.id || !String(step.text || '').trim() || step.only) return false
  if (!Array.isArray(days) || !days.length || new Set(days).size >= 7) return false
  const taskDays = (task?.freq || 'weekly') === 'weekly' ? task?.days || [] : null
  return !(taskDays?.length && taskDays.every(d => days.includes(d)))
}
export const ownDoseSteps = (task) => (Array.isArray(task?.subtasks) ? task.subtasks : []).filter(s => isOwnDose(task, s))

// What you said about a dose, or null. An un-tick by itself says nothing.
export function doseAnswer({ done, note } = {}) {
  if (note?.skipped) return 'skipped'
  if (done === true) return 'taken'
  return note?.unavailable ? 'unavailable' : null
}

// Days between doses when they are evenly spaced, else null.
function spacing(task, step, from) {
  const open = { ...task, endDate: null }
  let day = [task.startDate, step?.from].filter(Boolean).sort().at(-1) || from, last = null, gap = null, same = 0
  for (let i = 0; i < 800 && same < 4; i++, day = nextDay(day)) {
    if (!recurringActiveOn(open, day) || (step && !stepOnDay(step, day))) continue
    if (last != null) {
      const g = dayNumber(day) - last
      if (gap != null && g !== gap) return null
      gap = g; same++
    }
    last = dayNumber(day)
  }
  return same >= 2 ? gap : null
}

export function doseRecords({ recurring = [], exceptions = {}, completions = {}, dayNotes = {}, medIds = {}, from, to, now = Date.now() } = {}) {
  const out = []
  if (!from || !to) return out
  for (const task of recurring || []) {
    if (!task?.id || !medIds?.[task.id] || task.block) continue
    const { time: labelTime, title } = splitTimePrefix(task.label != null ? task.label : task.text || '')
    // Reminded on arrival: it is due when you get there, so it has no clock time.
    const time = task.location?.remindOnArrival ? null : labelTime
    for (const step of [null, ...ownDoseSteps(task)]) {
      const id = doseId(task.id, step?.id), every = spacing(task, step, from)
      for (let date = from; date <= to; date = nextDay(date)) {
        if (!recurringActiveOn(task, date) || (step && !stepOnDay(step, date)) || exceptions?.[occKey(task.id, date)]) continue
        const key = `${date}_${id}`, done = completions?.[key], note = dayNotes?.[key]
        const dueMs = time ? atTime(date, ...time.split(':').map(Number)) : null
        const answer = doseAnswer({ done, note })
        const takenAtMs = doseTakenAt({ done, note })
        out.push({
          key, taskId: task.id, stepId: step?.id || null, title: step ? step.text.trim() : title || 'Medication',
          date, time, dueMs, intervalDays: every,
          status: answer || (now < (dueMs ?? atTime(nextDay(date), 0, 0)) ? 'notYet' : 'unanswered'),
          reason: (answer === 'unavailable' || answer === 'taken') && UNAVAILABLE_REASONS.includes(note?.unavailableReason) ? note.unavailableReason : null,
          takenAtMs, delayedMs: takenAtMs != null && dueMs != null ? takenAtMs - dueMs : null,
          taskTicked: completions?.[`${date}_${task.id}`] === true,
        })
      }
    }
  }
  const at = (d) => d.dueMs ?? atTime(d.date, 23, 59)
  return out.sort((a, b) => at(a) - at(b))
}
