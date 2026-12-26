// src/lib/notDone.js
// A task's circle says one of three things (Vivian, 2026-12-26):
//   filled in   done
//   a dash      "Didn't get to it": you know about it, and it didn't get done
//   empty       nothing said. "Either forgot or not on Bloom", so it is never
//               counted or shown as missed.
//
// Missed, skipped, canceled and not done are all the second one, wherever
// you say it: the circle, a task's menu, "Did it happen?", the location
// question, the medication card. "Every iteration of 'missed'/skipped/other
// way of saying the same damn thing … should be considered the same way when
// noted as so by the user." Anything new that needs it uses these, never words
// of its own.
//
// It is kept in that day's note for the task (lib/lifelog.js): `notDone: true`,
// or `skipped: true` for a medication, whose answers live together. Notes from
// before this may also say `didntHappen` ("Cancel task"); it means the same now.
// Pure, so it is unit-tested.
export const NOT_DONE_LABEL = 'Didn’t get to it'
export const CLEAR_LABEL = 'Clear “Didn’t get to it”'

// Did you say so, for the day this note is for?
export const saidNotDone = (note) => note?.notDone === true || note?.skipped === true

// A dose you couldn't take stays open and keeps its own words: it can still be
// taken later, and why is kept with it (lib/doseRecords.js).
const DOSE_LABELS = { 'dose-cant': 'Can’t take it', 'dose-couldnt': 'Couldn’t take it' }
export const notDoneLabel = (state) => DOSE_LABELS[state] || NOT_DONE_LABEL

// What a row on a day shows:
//   'marked'    — you said you didn't get to it
//   'dose-…'    — a medication you couldn't take
//   null        — nothing to say (done, nothing said, or a block)
export function notDoneState({ marked = false, done = false, block = false, openTimer = false, pastDay = false, dose = null } = {}) {
  if (block || done || openTimer) return null
  if (marked || dose?.answer === 'skipped') return 'marked'
  if (dose?.answer === 'unavailable') return pastDay ? 'dose-couldnt' : 'dose-cant'
  return null
}

// A task you didn't get to carries that to everything below it with no answer
// of its own: its steps, the steps inside those, and what is held inside it.
// "Anything that's tapped with the minus like that should obviously populate
// anything below it that isn't already marked some how" (Vivian, 2026-12-26).
// Any step can have its own dash too, by two taps on it, and carries it to the
// steps inside it. It is read from what is above, never written on each one, so taking it off the task
// takes it off them too, and ticking one of them just ticks it. A medication
// is left as it is: only you say whether a dose was taken.
export const missedBelow = (parentMissed, { done = false, dose = false } = {}) => !!parentMissed && !done && !dose

// What a folded block says for what is in it, once its time is over. The clock
// alone never makes it done (Vivian, 2026-12-26: Morning said "done" after she
// marked what was in it as not gotten to).
//   'missed'  you said so of the block, or of everything in it
//   'done'    its time is over and nothing in it is missed or still open
//   null      some of each, or still open: only its time is shown
// inside: [{ done, missed }]
export function blockSays({ said = false, over = false, inside = [] } = {}) {
  if (said || (inside.length > 0 && inside.every(x => x.missed && !x.done))) return 'missed'
  return over && inside.every(x => x.done) ? 'done' : null
}

// What a tap on the circle turns it into. One tap is done, or off again. Two
// taps are "didn't get to it", or off again.
export const tapTo = (state) => (state === 'done' ? 'empty' : 'done')
export const doubleTapTo = (state) => (state === 'missed' ? 'empty' : 'missed')
