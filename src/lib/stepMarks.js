// src/lib/stepMarks.js
// "Didn't get to it" on the steps of one task, for one day: the one place every
// screen with steps on it asks (the day, the Calendar, a task's own page, Focus).
// "IT SHOULD WORK EVERYWHERE BRO. Why is this even segmented by ANYTHING"
// (Vivian, 2026-12-26). So a new screen with steps uses this and TaskCheck.jsx.
//
//   of(path, done, up)   → { missed, held }: shows a dash; the dash is from what
//                          it is in, not its own (lib/notDone.js missedBelow)
//   set(path, text, on)  says it, or takes it off
//
// path: the step's id, or '<step>/<step inside it>'.
// up:   { stepDone, above }: is the step it sits in ticked; is anything else it
//       is in marked.
import { isMedSync, snapshot } from './lifelog.js'
import { noteKey } from './lifelogPure.js'
import { ownDoseSteps } from './doseRecords.js'
import { missedBelow, saidNotDone } from './notDone.js'

export function stepMarks(task, date, { above = false, save } = {}) {
  if (!task || !date || !save) return null
  const doses = new Set(isMedSync(task.id) ? ownDoseSteps(task).map(s => s.id) : [])
  const said = (path) => saidNotDone((snapshot().dayNotes || {})[noteKey(date, `${task.id}~${path}`)])
  return {
    of: (path, done, up = {}) => {
      if (done) return { missed: false, held: false }
      const own = said(path), step = String(path).split('/')[0]
      const held = !own && missedBelow(above || up.above || (step !== path && !up.stepDone && said(step)), { dose: doses.has(path) })
      return { missed: own || held, held }
    },
    set: (path, text, on = true) => save({ id: `${task.id}~${path}`, date, title: text || 'Step', cat: task.tag || task.cat || '' }, on),
  }
}
