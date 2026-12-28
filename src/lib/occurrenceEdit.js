import { splitTimePrefix } from './occurrences.js'
import { stepOnDay, inDayOrder } from './stepList.js'
import { suggestGlyph } from './glyphs.jsx'

// The steps a series shows on one day, as compared below. Ticks aren't part of
// it: a series' steps are ticked per day, not in its editor.
const stepsOn = (list, day) => JSON.stringify(inDayOrder(list || [], day)
  .filter(s => stepOnDay(s, day))
  .map(s => [s.id, s.text || '', s.days?.length ? s.days : null, s.repeat || null]))

// `labelGuessed`: the label is Bloom's guess for a task without one, which is
// not a change you made.
export function occurrenceOnlyMovedTime(tmpl, occ, reminderMins, { labelGuessed = false } = {}) {
  if (reminderMins != null) return false                 // a per-day alert needs a real item id
  // Time blocks don't read the day-local time override (they're rendered from a
  // separate list), and an "end time" change wouldn't fit a start-only override
  // anyway — so a single-day block edit must detach, never day-move.
  if (occ.block || tmpl.block) return false
  const baseTitle = splitTimePrefix(tmpl.label ?? tmpl.text ?? '').title
  const baseIcon  = tmpl.icon || suggestGlyph(baseTitle) || ''
  const label     = tmpl.cat || tmpl.tag
  const sameCats  = JSON.stringify(occ.cats || []) === JSON.stringify(label ? [label] : []) || (labelGuessed && !label)
  const locOf = (l) => (l && typeof l.lat === 'number') ? { lat:+l.lat.toFixed(6), lng:+l.lng.toFixed(6), name:(l.name||'') } : null
  const sameLoc = JSON.stringify(locOf(occ.location)) === JSON.stringify(locOf(tmpl.location))
  return (
    (occ.text || '') === baseTitle &&
    (occ.description || '') === (tmpl.note || '') &&
    (occ.durationMins || null) === (tmpl.durationMins || null) &&
    (occ.color || '') === (tmpl.color || '') &&
    (occ.icon || '') === baseIcon &&
    !!occ.block === !!tmpl.block &&
    (occ.fixed ?? null) === (tmpl.fixed ?? null) &&
    !!occ.autoComplete === !!tmpl.autoComplete &&
    (occ.routine || null) === (tmpl.routine || null) &&
    JSON.stringify(occ.during || []) === JSON.stringify(tmpl.during || []) &&
    Object.keys(occ.recordValues || {}).length === 0 &&
    stepsOn((occ.subtasks || []).map(s => ({ ...s, last: tmpl.subtasks?.find(x => x.id === s.id)?.last })), occ.date) === stepsOn(tmpl.subtasks, occ.date) &&
    sameCats && sameLoc
  )
}
