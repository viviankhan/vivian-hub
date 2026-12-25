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

export const NOT_DONE_LABEL = 'Didn’t get to it'
// Answering "Did … happen?" with "It didn’t happen" is kept in the same note
// with `didntHappen: true` beside `notDone`. It says only that: a chat that
// fell through isn't something you failed to get to (lib/taskOutcomes.js).
export const DIDNT_HAPPEN_LABEL = 'Didn’t happen'
export const saidDidntHappen = (note) => note?.notDone === true && note.didntHappen === true
export const notDoneLabel = (state) => (state === 'didnt-happen' ? DIDNT_HAPPEN_LABEL : NOT_DONE_LABEL)

// What a timed row on a day shows:
//   'marked'    — you said you didn't get to it
//   'didnt-happen' — you said it didn't happen
//   'unchecked' — its day is over (or its time is, and you un-ticked it) and it
//                 isn't ticked
//   null        — nothing to say (done, still ahead, no time, a block, a timer
//                 still running, or a day that hasn't come yet)
export function notDoneState({
  marked = false, didntHappen = false, done = false, timed = true, block = false, openTimer = false,
  pastDay = false, today = false, endMins = null, now = null, hasRecord = false,
} = {}) {
  if (!timed || block) return null
  if (marked) return (pastDay || today) ? (didntHappen ? 'didnt-happen' : 'marked') : null
  if (done || openTimer) return null
  if (pastDay) return 'unchecked'
  // Today: the row keeps its "overdue" and slide-later behavior until you
  // either mark it or un-tick it after its time has gone by.
  if (today && hasRecord && Number.isFinite(endMins) && Number.isFinite(now) && endMins <= now) return 'unchecked'
  return null
}
