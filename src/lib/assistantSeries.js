// src/lib/assistantSeries.js
// ─────────────────────────────────────────────────────────────
// Lets the assistant see and change repeating tasks one day at a time.
//
// Repeating tasks live as templates (recurring_tasks), not as rows per day, so
// the assistant used to be shown only one-off tasks — and a week of lab work
// set up as a series ("9:30 AM — Run flow, round 1" every Wednesday) was
// invisible to it. Asked to move this week's experiments, it had nothing to
// move.
//
// Now each day a series lands on in the next two weeks goes to the assistant
// as its own task, with an id naming the series and the day ("occ:<id>@<date>").
// Moving or cancelling one does what the edit sheet's "this occurrence" does:
// the series is skipped on that day and, for a move, a one-off copy goes on
// the new day. Every other day of the series is left alone.
// ─────────────────────────────────────────────────────────────

import { recurringActiveOn, recurringOccurrence, recursDaily, occKey } from './occurrences.js'

export const OCC_PREFIX = 'occ:'
export const SERIES_DAYS_BACK = 1
export const SERIES_DAYS_AHEAD = 14

export function occTaskId(recurringId, date) { return `${OCC_PREFIX}${recurringId}@${date}` }

// "occ:<id>@YYYY-MM-DD" → { recurringId, date }, or null for any other id.
export function parseOccTaskId(id) {
  const m = String(id || '').match(/^occ:(.+)@(\d{4}-\d{2}-\d{2})$/)
  return m ? { recurringId: m[1], date: m[2] } : null
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// One assistant task per day each repeating task lands on, from yesterday
// through two weeks out. Left out: everyday habits (they'd crowd the list and
// nobody reschedules "every day" one day at a time by asking), time blocks
// (containers, not tasks), and days already skipped.
export function seriesTasksForAssistant(recurringTasks, exceptions = {}, today, { back = SERIES_DAYS_BACK, ahead = SERIES_DAYS_AHEAD, isDone = null } = {}) {
  const rows = (recurringTasks || []).filter(t => t && t.id && !t.block && !recursDaily(t))
  const out = []
  for (let i = -back; i < ahead; i++) {
    const date = addDays(today, i)
    for (const t of rows) {
      if (!recurringActiveOn(t, date) || exceptions[occKey(t.id, date)]) continue
      const o = recurringOccurrence(t, date)
      if (!o.title) continue
      out.push({
        id: occTaskId(t.id, date),
        title: o.title,
        date,
        time: o._time || '',
        ...(o.cat ? { categoryIds: [o.cat] } : {}),
        ...(o._dur ? { durationMins: o._dur } : {}),
        ...(typeof o.fixed === 'boolean' ? { fixed: o.fixed } : {}),
        ...(o.note ? { note: String(o.note).slice(0, 160) } : {}),
        repeats: true,
        done: !!(isDone && isDone(t.id, date)),
        subtasks: [],
      })
    }
  }
  return out
}

// What a confirmed action on one day of a series does, as plain data:
// { skip: [{ recurringId, date }], add: commitment | null }. Null when the
// action isn't about a series day, or the series is gone.
//   reschedule → skip the day it was on, add a one-off copy on the new day and
//                time (and skip the series on the new day too if it already
//                lands there, so the copy doesn't sit next to a duplicate).
//   skip       → skip that day; nothing added.
export function seriesActionEffect(action, recurringTasks, exceptions = {}, { now = Date.now() } = {}) {
  const ref = parseOccTaskId(action && action.taskId)
  if (!ref) return null
  const tmpl = (recurringTasks || []).find(t => t && t.id === ref.recurringId)
  if (!tmpl) return null
  if (action.kind === 'skip') return { skip: [ref], add: null }
  if (action.kind !== 'reschedule') return null
  const o = recurringOccurrence(tmpl, ref.date)
  const date = action.date || ref.date
  const time = action.time || o._time || null
  const skip = [ref]
  if (date !== ref.date && recurringActiveOn(tmpl, date) && !exceptions[occKey(tmpl.id, date)]) skip.push({ recurringId: tmpl.id, date })
  return {
    skip,
    add: {
      // The same id the edit sheet gives a detached day, so moving it again
      // later updates this copy instead of making another.
      id: 'occ-' + tmpl.id + '-' + ref.date,
      text: o.title,
      date,
      time,
      durationMins: action.durationMins || o._dur || null,
      cat: o.cat || null,
      cats: o.cat ? [o.cat] : [],
      color: o.color || null,
      icon: o.icon || null,
      description: o.note || '',
      // Keeps arriving-starts-it and what sits inside it, like the edit sheet's
      // "this occurrence" does.
      location: o.location || null,
      during: Array.isArray(o.during) ? o.during : [],
      subtasks: (o.subtasks || []).map(s => ({ ...s, done: false })),
      ...(typeof o.fixed === 'boolean' ? { fixed: o.fixed } : {}),
      done: false,
      person: null,
      prepMin: null,
      createdAt: new Date(now).toISOString(),
    },
  }
}
