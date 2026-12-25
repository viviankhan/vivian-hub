// src/lib/timeOff.js
// Days you aren't at work (Vivian, Dec 24: "Bloom should auto log it for major
// holidays and ask otherwise if X day is a day off, and if so what for").
//   • A major holiday, once an hour into Work the check-ins have you elsewhere
//     the whole time. Never from the date alone (Vivian: "until the person is
//     exhibiting behaviors indicative that they're off work").
//   • Time off you added (Events → Time off), or said yes to, is too.
//   • Any other workday the check-ins have you elsewhere the whole time and never
//     at work: when your calendar, the date or being far from work says why,
//     it's logged as off without asking (Vivian: "the app should recognize
//     these things accurately and be logging off the information it has on me").
//     Only when nothing says why does Bloom ask, once.
// On a day off the repeating Work block, its commutes, After Work, and
// anything repeating at your work place are hidden, the same way as a repeat
// you took off for one day. Nothing is deleted, meds are never touched, and a
// day you put back stays put back (its skip is saved as `false`).
// Pure except for the small shared copy at the end: tests/timeOff.test.mjs.
import { occKey, recurringActiveOn, splitTimePrefix } from './occurrences.js'
import { distanceMeters } from './geofence.js'

const MIN = 60000, DAY = 86400000
export const TIME_OFF = {
  waitMins: 120,      // how far into Work before its absence means anything
  covered: 0.8,       // how much of that the check-ins have to account for
  heardWithin: 72,    // hours: with nothing from the phone for longer, unknown
  backDays: 14,       // how far back days are read
  holidayWaitMins: 60, // the same wait on a major holiday
  awayKm: 80,         // every place this far from work is being away
  awayWaitMins: 15,   // from that far, Work can't be about to start
  nearMeters: 400,    // this close to work counts as there
  defaultDur: 480,
}
const pad = (n) => String(n).padStart(2, '0')
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const nextKey = (key) => { const [y, m, d] = key.split('-').map(Number); return keyOf(new Date(y, m - 1, d + 1, 12)) }
const atMins = (key, mins) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 0, mins).getTime() }
const parts = (t) => splitTimePrefix(t.label ?? t.text ?? '')
const hasSpot = (l) => !!l && Number.isFinite(l.lat) && Number.isFinite(l.lng)

const isWork = (t) => /^\s*work\s*$/i.test(parts(t).title) || (!!t.block && /^\s*work\b(?!\s*(out|ing\s*out|shop))/i.test(parts(t).title))
const isAfterWork = (t) => /^\s*after\s*-?\s*work\s*$/i.test(parts(t).title)
const isCommute = (t) => /^\s*(bus|commute|train|subway)\b|\b(drive|ride|walk|bike)\s+(home|to\s+work)\b/i.test(parts(t).title)

// The repeating rows that only make sense on a work day.
//   keepIds: After Work blocks with your own tasks arranged inside them stay.
//   isMed:   a dose is never taken off, whatever it is called or wherever it is.
export function workRows(tasks = [], { keepIds = new Set(), isMed = () => false } = {}) {
  const works = (tasks || []).filter(t => t && isWork(t) && !isMed(t.id))
  if (!works.length) return { works, rows: [] }
  const spots = works.map(t => t.location).filter(hasSpot)
  const rows = tasks.filter(t => t && !isMed(t.id) && !keepIds.has(t.id) && (works.includes(t) || isAfterWork(t) || isCommute(t) ||
    (hasSpot(t.location) && spots.some(p => distanceMeters(p, t.location) <= 75))))
  return { works, rows }
}

// Do the check-ins have you at work at any point that day?
function wasThere(date, work, stops, now) {
  if (!hasSpot(work?.location)) return false
  const near = Math.max(TIME_OFF.nearMeters, Number(work.location.radius) || 0)
  const dayFrom = atMins(date, 0), dayTo = atMins(nextKey(date), 0)
  return (stops || []).some(s => s && Number.isFinite(s.lat) && s.start < dayTo && Math.min(s.end ?? now, now) > dayFrom && distanceMeters(s, work.location) <= near)
}

// Was the phone somewhere else for this day's Work? { from, to, place } or null.
// `place` is a name only when one named place covers the whole stretch.
export function elsewhereAllWork({ date, work, stops = [], now = Date.now(), startMins = null, waitMins = TIME_OFF.waitMins }) {
  if (!hasSpot(work?.location)) return null
  const time = parts(work).time
  const start = startMins ?? (time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : null)
  if (start == null) return null
  const from = atMins(date, start), to = Math.min(now, from + (work.durationMins || TIME_OFF.defaultDur) * MIN)
  if (to - from < Math.min(waitMins, TIME_OFF.awayWaitMins) * MIN) return null
  if (wasThere(date, work, stops, now)) return null
  let mins = 0, heard = -Infinity, away = true
  const names = new Set(), spans = []
  for (const s of stops) {
    if (!s || !Number.isFinite(s.start) || !Number.isFinite(s.lat)) continue
    const end = Math.min(s.end ?? now, now)
    if (s.start <= to) heard = Math.max(heard, s.start, Number.isFinite(s.end) ? Math.min(s.end, to) : (s.seenAt ?? s.start))
    const a = Math.max(s.start, from), b = Math.min(end, to)
    if (b > a && distanceMeters(s, work.location) < TIME_OFF.awayKm * 1000) away = false
    if (b > a) { spans.push([a, b]); names.add(s.key && !s.trip ? String(s.name || '').split(',')[0].trim() : '') }
  }
  spans.sort((x, y) => x[0] - y[0])
  let reach = from
  for (const [a, b] of spans) { if (b > reach) { mins += b - Math.max(a, reach); reach = b } }
  if (mins < TIME_OFF.covered * (to - from) || heard < from - TIME_OFF.heardWithin * 3600000) return null
  if (to - from < (away ? TIME_OFF.awayWaitMins : waitMins) * MIN) return null
  const [only] = names
  return { from, to, place: names.size === 1 ? only : '', away }
}

// ── Holidays ──
// Worked out from the date, so nothing is looked up online. The major ones are
// the six most US workplaces close for; the others only name a day you say was off.
const nth = (y, m, dow, n) => { const d = new Date(y, m, 1, 12); return keyOf(new Date(y, m, 1 + ((dow - d.getDay() + 7) % 7) + (n - 1) * 7, 12)) }
const lastMonday = (y, m) => { const d = new Date(y, m + 1, 0, 12); return keyOf(new Date(y, m, d.getDate() - ((d.getDay() + 6) % 7), 12)) }
const byYear = new Map()
function holidaysOf(y) {
  if (byYear.has(y)) return byYear.get(y)
  const out = {}
  const put = (key, name, major = false) => { if (!out[key] || (major && !out[key].major)) out[key] = { name, major } }
  // On a Saturday it's taken on Friday, on a Sunday on Monday.
  const fixed = (yy, m, d, name) => {
    const x = new Date(yy, m, d, 12), wd = x.getDay()
    put(keyOf(x), name, true)
    if (wd === 6 || wd === 0) put(keyOf(new Date(yy, m, d + (wd === 6 ? -1 : 1), 12)), `${name} (observed)`, true)
  }
  fixed(y, 0, 1, 'New Year’s Day'); fixed(y + 1, 0, 1, 'New Year’s Day'); fixed(y, 6, 4, 'Independence Day'); fixed(y, 11, 25, 'Christmas')
  const thanks = nth(y, 10, 4, 4)
  put(lastMonday(y, 4), 'Memorial Day', true); put(nth(y, 8, 1, 1), 'Labor Day', true); put(thanks, 'Thanksgiving', true)
  put(nth(y, 0, 1, 3), 'Martin Luther King Jr. Day'); put(nth(y, 1, 1, 3), 'Presidents’ Day'); put(`${y}-06-19`, 'Juneteenth')
  put(nth(y, 9, 1, 2), 'Columbus Day / Indigenous Peoples’ Day'); put(`${y}-11-11`, 'Veterans Day')
  put(nextKey(thanks), 'Day after Thanksgiving'); put(`${y}-12-24`, 'Christmas Eve'); put(`${y}-12-31`, 'New Year’s Eve')
  byYear.set(y, out)
  return out
}
export const holidayOn = (date) => holidaysOf(Number(date.slice(0, 4)))[date] || null

// What a day off was for, from what is already there: your calendar, the
// date, or being far from work the whole time. '' when none of them say.
const OFF_WORDS = /\b(vacation|holiday|trip|travel|break|pto|day off|days off|time off|out of office|leave)\b/i
export function reasonFor(date, { events = [], away = false } = {}) {
  const ev = (events || []).find(e => e && !e.time && OFF_WORDS.test(e.title || e.label || e.text || '') &&
    (e.startDate || e.date) <= date && (e.endDate || e.startDate || e.date) >= date)
  return (ev && String(ev.title || ev.label || ev.text).trim()) || holidayOn(date)?.name || (away ? 'Away' : '')
}

// Every day work is off, the repeats to hide, and the days to ask about.
//   vacations:  [{ label, startDate, endDate }]
//   exceptions: the saved skips; a key saved as false was put back by hand
//   recorded:   (id, date) → true when that day's row was ticked or started
//   startOf:    (id, date) → minutes, when a day's Work was moved
// Returns { days: { date: { why:'time off'|'noticed', label, ids, putBack } }, skips,
//           ask: null | { dates, ids:{ date: ids }, from, to, place } }
export function workOff({ tasks = [], vacations = [], exceptions = {}, stops = [], events = [], now = Date.now(), keepIds, isMed, recorded = () => false, startOf = () => null } = {}) {
  const { works, rows } = workRows(tasks, { keepIds, isMed })
  const days = {}, skips = {}
  if (!rows.length) return { days, skips, ask: null }
  const dueOn = (date) => works.filter(t => recurringActiveOn(t, date) && exceptions[occKey(t.id, date)] !== true)
  const idsOn = (date) => rows.filter(t => recurringActiveOn(t, date) && exceptions[occKey(t.id, date)] !== true && !recorded(t.id, date)).map(t => t.id)
  const isPutBack = (date, ids) => ids.some(id => exceptions[occKey(id, date)] === false)
  const add = (date, why) => {
    const due = days[date] ? [] : dueOn(date)
    // Worked anyway: it isn't a day off, whatever the calendar says.
    if (!due.length || due.some(t => recorded(t.id, date) || wasThere(date, t, stops, now))) return
    const ids = idsOn(date), putBack = isPutBack(date, ids)
    days[date] = { ...why, ids, putBack }
    if (!putBack) for (const id of ids) skips[occKey(id, date)] = true
  }
  for (const v of vacations || []) {
    if (!v?.startDate || !v?.endDate) continue
    for (let k = v.startDate, n = 0; k <= v.endDate && n < 400; k = nextKey(k), n++) add(k, { why: 'time off', label: v.label || 'Time off' })
  }
  const today = new Date(now)
  const dayAt = (i) => keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + i, 12))
  const found = []
  for (let i = 0; i < TIME_OFF.backDays; i++) {
    const date = dayAt(-i), due = days[date] ? [] : dueOn(date), ids = idsOn(date)
    if (!due.length || due.some(t => recorded(t.id, date)) || isPutBack(date, ids)) continue
    const major = holidayOn(date)?.major
    const seen = due.map(t => elsewhereAllWork({ date, work: t, stops, now, startMins: startOf(t.id, date), waitMins: major ? TIME_OFF.holidayWaitMins : TIME_OFF.waitMins }))
    if (!seen.every(Boolean)) continue
    const reason = major ? holidayOn(date).name : reasonFor(date, { events, away: seen[0].away })
    if (reason) add(date, { why: 'noticed', label: reason, from: seen[0].from, to: seen[0].to, place: seen[0].place, away: seen[0].away })
    else found.push({ date, ids, ...seen[0] })
  }
  if (!found.length) return { days, skips, ask: null }
  // One question for the lot, not one a day.
  const { from, to, place } = found[0]
  return { days, skips, ask: { dates: found.map(f => f.date).reverse(), ids: Object.fromEntries(found.map(f => [f.date, f.ids])), from, to, place } }
}

// The answer as time off: days with no other workday between them are one stretch.
export function daysToSpans(dates, said = '') {
  const out = []
  for (const date of [...dates].sort()) {
    const label = said || 'Time off', last = out[out.length - 1]
    let next = last && nextKey(last.endDate)
    while (next && next < date && [0, 6].includes(new Date(next + 'T12:00:00').getDay())) next = nextKey(next)
    if (last && last.label === label && next === date) last.endDate = date
    else out.push({ label, startDate: date, endDate: date })
  }
  return out
}

// The skips on top of the saved ones. A saved `false` (put back) always wins.
export const withWorkOff = (exceptions, skips) => Object.keys(skips || {}).length ? { ...skips, ...exceptions } : exceptions

// A shared copy for the screens that load their own records (lib/recallData.js).
let current = {}
export const setWorkOffSkips = (skips) => { current = skips || {} }
export const workOffSkips = () => current
