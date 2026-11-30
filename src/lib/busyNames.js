// src/lib/busyNames.js
// ─────────────────────────────────────────────────────────────
// Names for blocks from a free/busy-only calendar feed.
//
// Vivian's Mayo Outlook calendar is published as free/busy only, so its .ics
// feed gives every event a status ("Busy", "Tentative", "Free") instead of a
// title. This map puts the real names back on the matching blocks, from her
// Outlook week of Nov 30 to Dec 4, 2026, by weekday (repeating) or date (one-off)
// and start/end time.
//
// It only renames a block whose label is one of those statuses, so events that
// already carry a title (the Family calendar, anything shared with details)
// are never touched. A block that matches nothing stays as it is.
// ─────────────────────────────────────────────────────────────

const STATUS = new Set(['busy', 'tentative', 'free'])

// weekday: 0 Sun … 6 Sat (repeats every week); date: 'YYYY-MM-DD' (that day only).
// start/end: 'HH:MM', 24-hour, Rochester time. status: only match these feed labels.
export const BUSY_NAMES = [
  { weekday: 2, start: '14:00', end: '16:00', name: 'Immunology Class' },
  { weekday: 4, start: '14:00', end: '16:00', name: 'Immunology Class' },
  { date: '2026-12-01', start: '09:00', end: '10:30', name: 'Mouse Handling and Blood Collection Training' },
  { date: '2026-12-01', start: '13:00', end: '14:00', status: ['busy', 'tentative'], name: 'Immunology WIP Seminar Series' },
  { date: '2026-12-01', start: '13:00', end: '14:00', status: ['free'], name: 'Canceled: Current Topics in Immunology Journal Club' },
  { date: '2026-12-02', start: '16:00', end: '17:00', name: 'CLL lab meeting' },
  { date: '2026-12-03', start: '12:00', end: '13:00', name: 'Canceled: Immunology Grand Rounds' },
]

const SLACK = 10 // minutes either way, for feeds that round or trim times

const mins = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '')
  return m ? +m[1] * 60 + +m[2] : null
}
const near = (a, b) => a != null && b != null && Math.abs(a - b) <= SLACK
const weekdayOf = (ymd) => {
  const [y, m, d] = (ymd || '').split('-').map(Number)
  return y ? new Date(y, m - 1, d, 12).getDay() : null
}

// The name for one parsed feed event, or null to keep its own label.
export function busyNameFor(e, rules = BUSY_NAMES) {
  if (!e || e.allDay) return null
  const status = String(e.summary || 'Busy').trim().toLowerCase()
  if (!STATUS.has(status)) return null
  const s = mins(e.startTime), en = mins(e.endTime)
  const wd = weekdayOf(e.startDate)
  for (const r of rules) {
    if (r.date ? r.date !== e.startDate : r.weekday !== wd) continue
    if (r.status && !r.status.includes(status)) continue
    if (!near(s, mins(r.start))) continue
    if (en != null && !near(en, mins(r.end))) continue
    return r.name
  }
  return null
}
