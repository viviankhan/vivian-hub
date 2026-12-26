// src/lib/notDone.js
// "I didn't get to it": a task that was on the plan for a day and didn't
// happen. Vivian (2026-12-15): Bloom needs "a ‘I didn’t get to the task’ in
// this menu so it can be recorded that it was scheduled and I did not complete
// it. Uncheck items should also be given that denomination."
//
// The mark itself is kept in that day's note for the task (lib/lifelog.js,
// `notDone: true`), next to the title, time and length it had that day, so
// the record still reads right if the task is renamed or deleted later.
// This file only decides what a row shows. Pure, so it is unit-tested.

// Two words for it everywhere it's asked, offered or shown (Vivian, 2026-12-26:
// "It's in way too many places. Missed task or cancel task is better").
// Anything new that needs this uses these, never words of its own.
export const MISSED_TASK = 'Missed task', CANCEL_TASK = 'Cancel task'
export const NOT_DONE_LABEL = 'Missed'
// A canceled one is kept in the same note, with `didntHappen: true` beside
// `notDone`. It isn't a miss: a chat that fell through isn't something you
// failed to get to (lib/taskOutcomes.js).
export const DIDNT_HAPPEN_LABEL = 'Canceled'
export const saidDidntHappen = (note) => note?.notDone === true && note.didntHappen === true
// A dose says what you recorded about it, or that you haven't: with no answer
// it isn't something you didn't get to.
const DOSE_LABELS = { 'dose-skipped': 'Skipped', 'dose-cant': 'Can’t take it', 'dose-couldnt': 'Couldn’t take it', 'dose-open': 'No answer yet' }
export const notDoneLabel = (state) => (state === 'didnt-happen' ? DIDNT_HAPPEN_LABEL : DOSE_LABELS[state] || NOT_DONE_LABEL)

// What a timed row on a day shows:
//   'marked'    — you said you didn't get to it
//   'didnt-happen' — you canceled it
//   'unchecked' — its day is over (or its time is, and you un-ticked it) and it
//                 isn't ticked
//   'dose-…'    — a medication: skipped, couldn't be taken, or no answer
//   null        — nothing to say (done, still ahead, no time, a block, a timer
//                 still running, or a day that hasn't come yet)
export function notDoneState({
  marked = false, didntHappen = false, done = false, timed = true, block = false, openTimer = false,
  pastDay = false, today = false, endMins = null, now = null, hasRecord = false,
  dose = null,   // a medication: { answer } from lib/doseRecords.js
} = {}) {
  if (!timed || block) return null
  if (marked) return (pastDay || today) ? (didntHappen ? 'didnt-happen' : 'marked') : null
  if (done || openTimer) return null
  if (dose) return dose.answer === 'skipped' ? 'dose-skipped' : dose.answer === 'unavailable' ? (pastDay ? 'dose-couldnt' : 'dose-cant') : pastDay ? 'dose-open' : null
  if (pastDay) return 'unchecked'
  // Today: the row keeps its "overdue" and slide-later behavior until you
  // either mark it or un-tick it after its time has gone by.
  if (today && hasRecord && Number.isFinite(endMins) && Number.isFinite(now) && endMins <= now) return 'unchecked'
  return null
}
