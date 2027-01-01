// src/lib/timeOff.js
// What kind of workday it is: at work, working remotely, or off.
// (Vivian, Dec 24: "It has to account for possible remote work days and those
// should be able to be discerned from clues like location, whether it's a
// holiday." and "the app should recognize these things accurately and be logging
// off the information it has on me.") Being somewhere else is only the first
// clue. When the check-ins have you away from work for the first hours of Work:
//   • Working remotely: you logged work, or used work apps (Outlook, Teams…)
//     about as much as you do on days at work. Work stays; the commute goes.
//   • Off: few signs of work, and a holiday, your calendar, or being far away
//     close to a holiday explains it. Never from the date alone. Until your
//     apps show no work or your calendar says so, it's called possible
//     (ChatGPT, comms #45): Work steps aside, and nothing is claimed.
//   • Neither is clear: Bloom asks once, for all such days together.
// What you add in Calendar → Events & time off, or answer, always wins; the newest does.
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
  backDays: 60,       // how far back days are read, so an unsettled one stays that way
  askDays: 14,        // how far back it still asks
  holidayWaitMins: 60, // the same wait on a major holiday
  awayKm: 80,         // every place this far from work is being away
  nearHoliday: 3,     // days either side of a major holiday
  workedMins: 60,     // logged work that makes it a workday, holiday or not
  someMins: 15,       // logged work that keeps a holiday from being called off
  usual: 0.5,         // work apps at half your usual or more: working
  little: 0.25,       // under a quarter of your usual: no sign of it
  glance: 20,         // minutes in work apps that are only a look at email
  refDays: 3,         // days at work needed before "usual" means anything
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
  if (to - from < waitMins * MIN) return null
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

const OFF_WORDS = /\b(vacation|holiday|trip|travel|break|pto|day off|days off|time off|out of office|leave)\b/i
// Words that settle it, and words that only hint: "Winter break" may be a day
// off, "Holiday work" isn't one (ChatGPT, comms #54).
const SURELY_OFF = /\b(vacation|pto|days? off|time off|out of (the )?office|ooo|on leave|annual leave|(lab|office|work|clinic|building|university|campus|school) (is )?closed|closure)\b/i
const NOT_OFF = /\b(holiday|vacation|break|travel|trip|leave) (work|shift|hours|cover\w*|plan\w*|ideas?|party|shopping|request\w*|photos?)\b|\b(work|lunch|coffee|tea|business) (trip|travel|break)\b/i
export const inCalendar = (date, events = [], words = SURELY_OFF) => {
  const ev = (events || []).find(e => e && !e.time && words.test(e.title || e.label || e.text || '') && !NOT_OFF.test(e.title || e.label || e.text || '') &&
    (e.startDate || e.date) <= date && (e.endDate || e.startDate || e.date) >= date)
  return (ev && String(ev.title || ev.label || ev.text).trim()) || ''
}
// What a day off was for, from your calendar or the date. '' when neither says.
export const reasonFor = (date, { events = [] } = {}) => inCalendar(date, events, OFF_WORDS) || holidayOn(date)?.name || ''

// ── Signs of working ──
export const WORK_APP = /\b(outlook|teams|slack|zoom|webex|excel|word|powerpoint|onenote|sharepoint)\b/i
const WORK_WORDS = /\b(work(?!\s*-?\s*(out|ing\s*out))|emails?|lab|meeting)\b/i
const REMOTE = /\b(remote(ly)?|wfh|work(ing)? from home)\b/i
// Time off whose name says it was remote work, not a day off. lib/dayInputs.js reads vacations by it too.
export const isRemoteLabel = (label) => REMOTE.test(String(label || ''))
// Minutes these cover, with time that overlaps counted once.
const minsIn = (spans, from, to) => {
  let sum = 0, reach = from
  for (const x of [...spans].sort((p, q) => p.s - q.s)) { const a = Math.max(x.s, reach), b = Math.min(x.e ?? x.s, to); if (b > a) { sum += b - a; reach = b } }
  return sum / MIN
}
const appMins = (sessions, from, to) => minsIn((sessions || []).filter(x => WORK_APP.test(x.app || '')), from, to)
// How much this stretch looks like work: 'working', 'none' or 'unsure'.
//   holiday: a holiday or your calendar already explains the day, so work apps, only a clue,
//            take twice as much. Work you logged counts the same any day.
//   logged: [{ title, cat, s, e }] things ticked or logged   cats: Work's own labels
export function workSigns({ date, from, to, sessions, logged = [], cats = new Set(), atWork = [], holiday = false }) {
  const mine = logged.filter(x => cats.has(x.cat) || WORK_WORDS.test(x.title || ''))
  // Hours logged without a start time still count for their day.
  const did = minsIn(mine.filter(x => Number.isFinite(x.s)), from, to) + mine.reduce((n, x) => n + (!Number.isFinite(x.s) && x.date === date ? x.mins || 0 : 0), 0)
  const app = appMins(sessions, from, to)
  // The same hours on days the check-ins had you at work.
  const shift = (d) => new Date(d + 'T12:00:00') - new Date(date + 'T12:00:00')
  // A day with no app recorded at all says nothing, so it isn't a zero.
  const recordedOn = (d) => (sessions || []).some(x => x.s < to + shift(d) && (x.e ?? x.s) > from + shift(d))
  const ref = atWork.filter(recordedOn).map(d => appMins(sessions, from + shift(d), to + shift(d))).sort((x, y) => x - y)
  const usual = ref.length >= TIME_OFF.refDays ? ref[ref.length >> 1] : 0
  // "No work apps" only means something when the phone was recorded through
  // these same hours, in both halves of them. Music at 5 AM doesn't say so.
  const mid = (from + to) / 2, seenIn = (a, b) => (sessions || []).some(x => x.s < b && (x.e ?? x.s) > a)
  const covered = seenIn(from, mid) && seenIn(mid, to)
  const share = usual >= 5 && (app > 0 || covered) ? app / usual : null
  const more = holiday ? 2 : 1
  const sign = did >= TIME_OFF.workedMins || (share != null && app >= TIME_OFF.glance * more && share >= TIME_OFF.usual * more) ? 'working'
    : did < 15 && covered && share != null && share < TIME_OFF.little ? 'none' : 'unsure'
  return { sign, by: did >= TIME_OFF.workedMins ? 'logged' : 'apps', did: Math.round(did), app: Math.round(app), usual: Math.round(usual) }
}
// "Not sure" to the question: Work stays, it isn't asked again, and later signs
// can still settle the day. ("At work" is saved as put back, which is final.)
export const unsureKey = (date) => occKey('work-unsure', date)
const closeToHoliday = (date) => {
  const [y, m, d] = date.split('-').map(Number)
  for (let i = -TIME_OFF.nearHoliday; i <= TIME_OFF.nearHoliday; i++) if (holidayOn(keyOf(new Date(y, m - 1, d + i, 12)))?.major) return true
  return false
}

// Every day that isn't a day at work, the repeats to hide, and what to ask.
//   vacations:  [{ id, label, startDate, endDate }]; one called "remote" or "WFH" is remote days
//   exceptions: the saved skips; a key saved as false was put back by hand
//   recorded:   (id, date) → true when that day's row was ticked or started
//   startOf:    (id, date) → minutes, when a day's Work was moved
//   sessions:   lib/usage.js appSessions()     logged: see workSigns
//   workElse:   (date) → true when Work is on that day some other way, as a task of its own
// Returns { days: { date: { mode:'off'|'remote', why:'told'|'noticed', label, ids, putBack,
//             maybe: not settled yet, near: you said so but your phone was near work } }, skips,
//           ask: null | { dates, ids:{ date: ids }, from, to, place } }
export function workOff({ tasks = [], vacations = [], exceptions = {}, stops = [], events = [], sessions = [], logged = [], now = Date.now(), keepIds, isMed, recorded = () => false, startOf = () => null, workElse = () => false } = {}) {
  const { works, rows } = workRows(tasks, { keepIds, isMed })
  const days = {}, skips = {}
  if (!rows.length) return { days, skips, ask: null }
  const dueOn = (date) => works.filter(t => recurringActiveOn(t, date) && exceptions[occKey(t.id, date)] !== true)
  const rowsOn = (date) => rows.filter(t => recurringActiveOn(t, date) && exceptions[occKey(t.id, date)] !== true && !recorded(t.id, date))
  const isPutBack = (date, ids) => ids.some(id => exceptions[occKey(id, date)] === false)
  const add = (date, mode, why) => {
    const due = days[date] ? [] : dueOn(date)
    // Work ticked off or started by hand: it's a day at work.
    if (!due.length || due.some(t => recorded(t.id, date))) return
    // Your phone near work doesn't undo what you said. The note mentions it.
    const near = due.some(t => wasThere(date, t, stops, now))
    if (near && why.why !== 'told') return
    const mine = rowsOn(date), ids = mine.map(t => t.id), putBack = isPutBack(date, ids)
    days[date] = { mode, ...why, ids, putBack, ...(near ? { near } : {}) }
    // Working remotely, only getting there and back goes.
    if (!putBack) for (const t of mine) if (mode === 'off' || isCommute(t)) skips[occKey(t.id, date)] = true
  }
  const added = (v) => Number(String(v?.id || '').replace(/\D/g, '')) || 0
  for (const v of [...(vacations || [])].sort((x, y) => added(y) - added(x))) {
    if (!v?.startDate || !v?.endDate) continue
    const mode = REMOTE.test(v.label || '') ? 'remote' : 'off'
    for (let k = v.startDate, n = 0; k <= v.endDate && n < 400; k = nextKey(k), n++) add(k, mode, { why: 'told', label: v.label || 'Time off' })
  }
  const today = new Date(now)
  const dayAt = (i) => keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + i, 12))
  const atWork = []
  for (let i = 1; i <= 28; i++) if (works.some(t => recurringActiveOn(t, dayAt(-i)) && wasThere(dayAt(-i), t, stops, now))) atWork.push(dayAt(-i))
  const cats = new Set(['lab', 'meeting', ...works.map(t => t.cat || t.tag)].filter(Boolean))
  const found = []
  for (let i = 0; i < TIME_OFF.backDays; i++) {
    const date = dayAt(-i), due = days[date] ? [] : dueOn(date), ids = rowsOn(date).map(t => t.id)
    if (!due.length || due.some(t => recorded(t.id, date)) || isPutBack(date, ids)) continue
    const major = !!holidayOn(date)?.major
    const all = due.map(t => elsewhereAllWork({ date, work: t, stops, now, startMins: startOf(t.id, date), waitMins: major ? TIME_OFF.holidayWaitMins : TIME_OFF.waitMins }))
    if (!all.every(Boolean)) continue
    const because = reasonFor(date, { events })
    const seen = all[0], sign = workSigns({ date, from: seen.from, to: seen.to, sessions, logged, cats, atWork: atWork.filter(d => d !== date), holiday: !!because })
    const far = seen.away && closeToHoliday(date)
    const facts = { why: 'noticed', from: seen.from, to: seen.to, place: seen.place, away: seen.away }
    if (sign.sign === 'working') add(date, 'remote', { ...facts, by: sign.by, label: 'Working remotely' })
    // Some work logged, but not much: a holiday doesn't settle that, so ask.
    else if ((because || far) && sign.did < TIME_OFF.someMins) add(date, 'off', { ...facts, label: because || 'Away', maybe: sign.sign !== 'none' && !inCalendar(date, events) })
    else if (i < TIME_OFF.askDays && !exceptions[unsureKey(date)]) found.push({ date, ids, ...seen })
  }
  // Work taken off a day by hand (its repeat removed for that day), from today on:
  // After Work has nothing to follow, so it goes too. The rest of the day is as it
  // was left, nothing is asked, and putting Work back brings After Work back.
  const evenings = rows.filter(isAfterWork)
  const byHand = new Set(works.flatMap(w => Object.keys(exceptions).filter(k => exceptions[k] === true && k.startsWith(w.id + '@')).map(k => k.slice(w.id.length + 1))))
  for (const date of evenings.length ? byHand : []) {
    const usual = works.filter(t => recurringActiveOn(t, date))
    if (date < dayAt(0) || !usual.length || dueOn(date).length || workElse(date) || usual.some(t => recorded(t.id, date))) continue
    for (const t of evenings) if (rowsOn(date).includes(t) && exceptions[occKey(t.id, date)] !== false) skips[occKey(t.id, date)] = true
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
