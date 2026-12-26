// src/lib/medCheck.js
// ─────────────────────────────────────────────────────────────
// A dose you haven't checked off isn't assumed taken. Once its time has gone
// by (plus a little grace), Bloom asks. Taken ticks it, and you can add when
// (lib/doseTime.js); Missed marks it missed; Start now and Reschedule leave it
// open (below). Yesterday's unanswered doses are asked about too, so a night you
// forgot doesn't quietly count either way; older days are left alone.
//
// Pure: tested in tests/medCheck.test.mjs.
// ─────────────────────────────────────────────────────────────

// How long after a dose's time Bloom waits before asking (and when the
// "Did you take it?" push goes out).
export const MED_CHECK_GRACE_MIN = 30

const pad = (n) => String(n).padStart(2, '0')
export const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const toMs = (date, time) => {
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = time ? time.split(':').map(Number) : [23, 59]
  return new Date(y, m - 1, d, h, min).getTime()
}

// doses: [{ id, title, date, time ('HH:MM' or null) }] — med occurrences for
//        yesterday and today.
// answered(date, id) → true when you said something about the dose: taken,
//        skipped or couldn't take it (lib/doseRecords.js).
// snoozed: { 'date_id': untilMs } — just un-ticked, so another line is asking.
// A dose you started or moved carries startedMs or movedMs: it stays that day's
// dose, and is asked about from then on, a day after the new time too.
// Returns the doses to ask about, oldest first.

// How long the card waits after you un-tick a dose: an hour.
export const askAgainAt = (now = Date.now()) => now + 60 * 60000

// The latest a dose can be moved to: a minute before the next one of the same
// medication, or the end of tomorrow when the days between aren't even.
export function latestMove(dose, now = Date.now()) {
  if (!dose?.intervalDays || !Number.isFinite(dose.dueMs)) { const d = new Date(now); d.setDate(d.getDate() + 1); d.setHours(23, 59, 0, 0); return d.getTime() }
  const d = new Date(dose.dueMs); d.setDate(d.getDate() + dose.intervalDays); return d.getTime() - 60000
}

// ── "Please take your meds" ───────────────────────────────────
// Vivian (2026-12-26): Bloom should know she hasn't taken them, and move them to
// when she next opens it, saying "please take your meds, X".
//
// When a dose is asked about, in minutes: its planned time, or the time you
// moved it to yourself. A time Bloom moved it to doesn't count, or moving it
// would put off the asking. `shifts` is the day's moved times; Bloom's own move
// leaves medwas:<id> (the time before) and medto:<id> beside it.
export const plannedMins = (id, shifts = {}, time = null) => {
  const own = shifts[id] === shifts['medto:' + id] ? shifts['medwas:' + id] : shifts[id]
  if (Number.isFinite(own)) return own
  const [h, m] = String(time || '').split(':').map(Number)
  return time && Number.isFinite(h) ? h * 60 + (m || 0) : null
}
// The day's times with a dose moved to `mins`, and with it put back (for good, that day).
export const moveDose = (shifts, id, was, mins) => ({ ...shifts, [id]: mins, ['medwas:' + id]: was, ['medto:' + id]: mins })
export function putDoseBack(shifts, id) {
  const next = { ...shifts, [id]: shifts['medwas:' + id], ['medstay:' + id]: 1 }
  delete next['medwas:' + id]; delete next['medto:' + id]
  return next
}
// Meds reminded about at a place wait while you're known to be somewhere else,
// but no longer than this past their time.
export const AWAY_WAIT_MIN = 120
// Is it a dose to take now, not one to look back on? Today's, or after midnight
// last evening's. A step of a medication already ticked is only asked about.
export function takeNow(dose, now = Date.now()) {
  if (!dose || dose.taskTicked) return false
  return !dose.yesterday || (!!dose.time && new Date(now).getHours() < 5 && now - dose.dueMs < 6 * 3600000)
}

export function pendingMedChecks({ doses = [], answered = () => false, snoozed = {}, now = Date.now(), graceMin = MED_CHECK_GRACE_MIN }) {
  const today = dayKey(now)
  const yesterday = dayKey(new Date(now).setHours(12) - 86400000)
  const near = (ms) => Number.isFinite(ms) && [today, yesterday].includes(dayKey(ms))
  return doses
    .filter(d => d && d.id && (d.date === today || d.date === yesterday || near(d.movedMs) || near(d.startedMs)))
    .filter(d => !answered(d.date, d.id))
    .filter(d => !(d.movedMs > now))
    .filter(d => d.movedMs || d.startedMs || !(snoozed[`${d.date}_${d.id}`] > now))
    // Today: once its time + grace has passed. An untimed dose is asked
    // about the next day, as yesterday's.
    .filter(d => d.movedMs || d.startedMs || d.date === yesterday || (d.time && now >= toMs(d.date, d.time) + Math.max(graceMin, d.away ? AWAY_WAIT_MIN : 0) * 60000))
    .map(d => ({ ...d, dueMs: toMs(d.date, d.time), yesterday: d.date === yesterday }))
    .sort((a, b) => a.dueMs - b.dueMs)
}
