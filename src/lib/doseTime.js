// src/lib/doseTime.js
// When a dose was taken. Bloom knows this only if you say it: ticking a dose
// says that it was taken, not that it was taken at that moment (ChatGPT, comms
// #58). So the time is kept apart from the tick, as `takenAt` on that day's
// note, and is only believed while the dose is ticked and not marked skipped.
// Pure: tested in tests/doseTime.test.mjs.

const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

// The time you gave for a dose, in ms, or null when there isn't one to show.
export function doseTakenAt({ done, note } = {}) {
  if (done !== true || note?.skipped) return null
  const at = Date.parse(note?.takenAt || '')
  return Number.isFinite(at) ? at : null
}

// The same, in minutes from the start of the dose's own day (12:17 AM that night is
// 1457), for where it goes on the timeline. Null when it was taken before that day, or
// later than the night after it: then it stays where it was planned.
export function doseTakenMins({ done, note, date } = {}) {
  const at = doseTakenAt({ done, note })
  if (at == null || !date) return null
  const mins = Math.floor((at - new Date(date + 'T00:00:00').getTime()) / 60000)
  return mins >= 0 && mins < 1440 + 4 * 60 ? mins : null
}

// "Taken at 8:42 AM", with the day when it isn't the dose's own day.
export function doseLabel({ done, note, date } = {}) {
  if (done !== true || note?.skipped) return ''
  const at = doseTakenAt({ done, note })
  if (at == null) return 'Taken · time not recorded'
  const d = new Date(at), clock = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return `Taken at ${clock}${date && dayOf(at) !== date ? ` on ${d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}` : ''}`
}

// Whether you said you couldn't take a dose, as one line. It says only that:
// the plan as it was, and what you recorded.
export function cantTakeLine({ title, date, now = Date.now() }) {
  const today = dayOf(now), t = new Date(now); t.setDate(t.getDate() - 1)
  const past = date < today
  const day = date === today ? 'today' : date === dayOf(t.getTime()) ? 'yesterday' : new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  return `${title || 'Your medication'} ${past ? 'was' : 'is'} scheduled ${day}. You marked it unavailable.`
}

// What the date and time box holds → an ISO time, or '' when it is empty,
// unreadable or still to come.
export function readTakenAt(value, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value || '')) return ''
  const at = new Date(value).getTime()
  return Number.isFinite(at) && at <= now ? new Date(at).toISOString() : ''
}
// The latest the box can hold: this minute, in your own time.
export function boxNow(now = Date.now()) {
  const d = new Date(now)
  return `${dayOf(now)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
