// What was skipped, moved to another day, taken off a day or deleted, day by day,
// and how many days in a row that went on.
//
// Vivian (2026-12-27): "Correlations between skipped and rescheduled tasks and mood is important too",
// "A streak of deleted/missed tasks can be very informative".
//
//   slippedDays({ log, dayNotes, exceptions, commitments, recurring, entries, from, today })
//     → { date: { n, row } }   n how many, row how many days in a row it has been so
//
// Only what you said or did: a circle left empty is never counted (lib/notDone.js).
// Left out: duplicates and tests you cleared away, a repeat that ended or was only
// changed for the day, and a block, since what's in it is counted by itself.
// A day with nothing recorded at all is not known, and isn't here.
//
// It is for finding patterns. It is never shown as a count of what went wrong.
// Pure: tests/slipped.test.mjs.
import { saidNotDone } from './notDone.js'

const low = (s) => String(s || '').toLowerCase().trim()
const TIDY = /duplicate|\btests?\b|no class|already (did|done|took)|\btook\b|entered twice|wrong (day|date)/i
const next = (d) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }

export function slippedDays({ log = [], dayNotes = {}, exceptions = {}, commitments = [], recurring = [], entries = [], from = '', today = '9999' } = {}) {
  const by = new Map(), rec = new Map((recurring || []).map(t => [t.id, t]))
  const add = (date, what) => { if (date && date >= from && date <= today) by.set(date, (by.get(date) || new Set()).add(what)) }
  // The same thing said in two places is one: its name, on its day.
  for (const e of log || []) {
    const [, how, rest] = /^(rescheduled|skipped|deleted|removed): (.*)$/is.exec(String(e?.label || '')) || []
    if (how && !TIDY.test(rest)) add(e.date, low(rest.replace(/^\s*\d{1,2}:\d{2}\s*(am|pm)?\s*[—–-]\s*/i, '').split(/ — | → /)[0]))
  }
  for (const n of Object.values(dayNotes || {})) if (saidNotDone(n) || n?.didntHappen) add(n.date, low(n.title) || n.taskId)
  const swapped = new Set((commitments || []).map(c => `${c.date}|${low(c.text || c.title)}`))
  for (const [key, off] of Object.entries(exceptions || {})) {
    const at = key.lastIndexOf('@'), date = key.slice(at + 1), t = rec.get(key.slice(0, at)), name = low(t?.title || t?.text || t?.label)
    if (!off || at < 1 || t?.block || (name && swapped.has(`${date}|${name}`))) continue
    add(date, name || key.slice(0, at))
  }
  const known = new Set([...by.keys(), ...(entries || []).map(e => e?.date).filter(d => d && d >= from && d <= today)]), days = [...known].sort(), out = {}
  let row = 0
  for (let d = days[0]; d && d <= days.at(-1); d = next(d)) { const n = by.get(d)?.size || 0; row = n ? row + 1 : 0; if (known.has(d)) out[d] = { n, row } }
  return out
}
