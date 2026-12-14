// src/lib/ical.js
// ─────────────────────────────────────────────────────────────
// A small, dependency-free iCalendar (.ics) parser — just enough to turn a
// published Apple Family / iCloud calendar feed into events Bloom can show.
//
// It reads VEVENTs (summary, start/end, all-day vs timed) and expands the
// common recurrence rules (daily / weekly / monthly / yearly, with INTERVAL,
// COUNT, UNTIL, weekly BYDAY, and monthly or yearly BYDAY with an ordinal such
// as 2TU or -1FR, BYMONTHDAY, BYMONTH and BYSETPOS) across a bounded window so
// repeating family events — practices, birthdays, weekly dinners — show up too.
// EXDATE'd occurrences are dropped.
//
// Times end up in the viewer's own time zone. A time tagged with a TZID is read
// as the wall clock in that zone and converted with the browser's built-in
// Intl time zone data (Outlook's Windows names like "Eastern Standard Time" are
// mapped to their IANA names first). A UTC "Z" time is converted too. A floating
// time (no TZID, no Z), or one whose TZID can't be resolved, is taken as written.
// A repeating event steps through its days in its own zone, and each meeting is
// converted on its own date, so daylight-saving changes land correctly.
// ─────────────────────────────────────────────────────────────

const pad = (n) => String(n).padStart(2, '0')
const dateStr = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`

// Unfold folded lines (a CRLF followed by a space or tab continues the line),
// then split into logical lines.
function unfold(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n[ \t]/g, '')   // continuation → join
    .split('\n')
}

// "DTSTART;TZID=America/New_York:20260815T090000" →
//   { name:'DTSTART', params:{ TZID:'America/New_York' }, value:'20260815T090000' }
function parseLine(line) {
  const colon = line.indexOf(':')
  if (colon === -1) return null
  const head = line.slice(0, colon)
  const value = line.slice(colon + 1)
  const parts = head.split(';')
  const name = parts[0].toUpperCase()
  const params = {}
  for (let i = 1; i < parts.length; i++) {
    const eq = parts[i].indexOf('=')
    if (eq === -1) continue
    params[parts[i].slice(0, eq).toUpperCase()] = parts[i].slice(eq + 1)
  }
  return { name, params, value }
}

function unescapeText(v) {
  return (v || '')
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim()
}

// ── Time zones ──────────────────────────────────────────────

// Outlook / Exchange feeds name zones the Windows way. The common ones, mapped to
// the IANA names the browser understands.
const WINDOWS_ZONES = {
  'eastern standard time': 'America/New_York',
  'us eastern standard time': 'America/Indiana/Indianapolis',
  'central standard time': 'America/Chicago',
  'mountain standard time': 'America/Denver',
  'us mountain standard time': 'America/Phoenix',
  'pacific standard time': 'America/Los_Angeles',
  'alaskan standard time': 'America/Anchorage',
  'hawaiian standard time': 'Pacific/Honolulu',
  'atlantic standard time': 'America/Halifax',
  'newfoundland standard time': 'America/St_Johns',
  'utc': 'UTC',
  'gmt standard time': 'Europe/London',
  'greenwich standard time': 'Atlantic/Reykjavik',
  'w. europe standard time': 'Europe/Berlin',
  'romance standard time': 'Europe/Paris',
  'central europe standard time': 'Europe/Budapest',
  'central european standard time': 'Europe/Warsaw',
  'india standard time': 'Asia/Kolkata',
  'china standard time': 'Asia/Shanghai',
  'tokyo standard time': 'Asia/Tokyo',
  'aus eastern standard time': 'Australia/Sydney',
}

const formatters = new Map()
// One cached Intl formatter per zone, or null when the browser doesn't know it.
function zoneFormatter(zone) {
  if (formatters.has(zone)) return formatters.get(zone)
  let f = null
  try {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    })
  } catch { f = null }
  formatters.set(zone, f)
  return f
}

// A TZID as written in the feed → an IANA zone name the browser knows, or null.
// Handles quoted values, Windows names, and prefixed ids such as
// "/citadel.org/20190914_1/America/New_York".
export function resolveTzid(tzid) {
  const raw = String(tzid || '').trim().replace(/^"(.*)"$/, '$1').trim()
  if (!raw) return null
  const tries = [raw, WINDOWS_ZONES[raw.toLowerCase()]]
  const parts = raw.split('/').filter(Boolean)
  if (parts.length > 2) tries.push(parts.slice(-2).join('/'), parts.slice(-3).join('/'))
  for (const z of tries) if (z && zoneFormatter(z)) return z
  return null
}

// The wall clock in `zone` at an instant (ms since 1970).
function zoneFields(ms, zone) {
  const parts = {}
  for (const p of zoneFormatter(zone).formatToParts(new Date(ms))) parts[p.type] = p.value
  return { y: +parts.year, m: +parts.month, d: +parts.day, hh: +parts.hour % 24, mm: +parts.minute }
}

// The instant at which `zone`'s wall clock reads y-m-d hh:mm. Two passes settle
// the offset on either side of a daylight-saving change.
function zonedToMs(y, m, d, hh, mm, zone) {
  const guess = Date.UTC(y, m - 1, d, hh, mm)
  const offsetAt = (ms) => { const f = zoneFields(ms, zone); return Date.UTC(f.y, f.m - 1, f.d, f.hh, f.mm) - ms }
  return guess - offsetAt(guess - offsetAt(guess))
}

// A wall-clock time in `zone` → the same instant on the viewer's own clock.
// No zone (floating time) → unchanged.
function toLocal(t, zone) {
  if (!zone) return { y: t.y, m: t.m, d: t.d, hh: t.hh, mm: t.mm }
  const dt = new Date(zonedToMs(t.y, t.m, t.d, t.hh, t.mm, zone))
  return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate(), hh: dt.getHours(), mm: dt.getMinutes() }
}

// A parsed time re-read as the wall clock in `zone` (the zone its series repeats
// in), so EXDATE / RECURRENCE-ID / UNTIL compare on the series' own days.
function inZone(t, zone) {
  if (!t || t.allDay || t.zone === zone) return t
  if (!t.zone) return t                                   // floating: read as written
  if (!zone) return { ...toLocal(t, t.zone), zone: null } // floating series: the viewer's clock
  return { ...zoneFields(zonedToMs(t.y, t.m, t.d, t.hh, t.mm, t.zone), zone), zone }
}

// Parse a DATE or DATE-TIME value into a normalized shape.
//   "20260815"                       → { y,m,d, allDay:true }
//   "20260815T090000"                → { y,m,d, hh,mm, zone:null }  (floating)
//   TZID=America/New_York, "…T0900" → { …, zone:'America/New_York' }
//   "20260815T130000Z"               → { …, zone:'UTC' }
// The time stays on its own zone's wall clock here; it's converted to the
// viewer's clock when an event (or each repeat of it) is emitted.
function parseDt(value, params = {}) {
  const v = (value || '').trim()
  const isDateOnly = (params.VALUE === 'DATE') || /^\d{8}$/.test(v)
  if (isDateOnly) {
    return { y: +v.slice(0, 4), m: +v.slice(4, 6), d: +v.slice(6, 8), allDay: true }
  }
  const mo = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/)
  if (!mo) return null
  const [, Y, M, D, h, mi, , z] = mo
  const zone = z ? 'UTC' : (params.TZID ? resolveTzid(params.TZID) : null)
  return { y: +Y, m: +M, d: +D, hh: +h, mm: +mi, zone }
}

// A day-count since an epoch for cheap date stepping (no DST worries — we only
// ever move by whole days and re-derive Y/M/D from a noon Date).
function toDate(y, m, d) { return new Date(y, m - 1, d, 12, 0, 0) }
function ymd(dt) { return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() } }

const WEEKDAY = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 }

// Parse an RRULE value string into a small object.
function parseRRule(v) {
  const out = {}
  for (const kv of (v || '').split(';')) {
    const [k, val] = kv.split('=')
    if (!k || val == null) continue
    out[k.toUpperCase()] = val
  }
  return out
}

// "2TU" → { n:2, wd:2 }, "-1FR" → { n:-1, wd:5 }, "MO" → { n:0, wd:1 }.
function parseByDay(list) {
  if (!list) return null
  const out = []
  for (const s of list.split(',')) {
    const mo = s.trim().toUpperCase().match(/^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/)
    if (mo) out.push({ n: mo[1] ? parseInt(mo[1], 10) : 0, wd: WEEKDAY[mo[2]] })
  }
  return out.length ? out : null
}

// "1,15,-1" → [1, 15, -1]; zero and junk dropped.
function parseNums(list) {
  if (!list) return null
  const out = list.split(',').map(x => parseInt(x, 10)).filter(n => Number.isFinite(n) && n !== 0)
  return out.length ? out : null
}

function daysInMonth(y, m) { return new Date(y, m, 0).getDate() }

// The days of one month that a MONTHLY / YEARLY rule picks, before BYSETPOS.
function monthDays(y, m, byDay, byMonthDay, anchorDay) {
  const dim = daysInMonth(y, m)
  const monthDayHits = byMonthDay ? byMonthDay.map(n => (n > 0 ? n : dim + 1 + n)).filter(d => d >= 1 && d <= dim) : null
  if (!byDay) return monthDayHits || (anchorDay <= dim ? [anchorDay] : [])
  const firstWd = new Date(y, m - 1, 1, 12).getDay()
  const days = []
  for (const { n, wd } of byDay) {
    const all = []
    for (let d = 1 + ((wd - firstWd + 7) % 7); d <= dim; d += 7) all.push(d)
    if (!n) days.push(...all)
    else {
      const hit = n > 0 ? all[n - 1] : all[all.length + n]
      if (hit) days.push(hit)
    }
  }
  return monthDayHits ? days.filter(d => monthDayHits.includes(d)) : days
}

// BYSETPOS keeps the nth (or nth-from-last) of one period's sorted candidates.
function applySetPos(list, setPos) {
  if (!setPos) return list
  const picked = setPos.map(p => (p > 0 ? list[p - 1] : list[list.length + p])).filter(Boolean)
  return [...new Set(picked)].sort((a, b) => a - b)
}

// Expand a recurring event's start dates within [winStart, winEnd] (Date
// objects). Returns an array of {y,m,d} start days, on the wall clock of the
// zone the event repeats in. Bounded hard so a malformed or endless rule can't
// run away.
function expandStarts(anchor, rrule, winStart, winEnd) {
  const rule = parseRRule(rrule)
  const freq = (rule.FREQ || '').toUpperCase()
  const interval = Math.max(1, parseInt(rule.INTERVAL || '1', 10) || 1)
  const count = rule.COUNT ? parseInt(rule.COUNT, 10) : null
  let until = null
  if (rule.UNTIL) {
    // UNTIL is often a UTC time: read it on the series' own clock, and if it
    // falls before the meeting's start time that day, the last meeting is the day before.
    const u = inZone(parseDt(rule.UNTIL), anchor.zone)
    if (u) {
      until = toDate(u.y, u.m, u.d)
      if (!u.allDay && !anchor.allDay && u.hh * 60 + u.mm < anchor.hh * 60 + anchor.mm) until.setDate(until.getDate() - 1)
    }
  }
  const byDay = parseByDay(rule.BYDAY)
  const byMonthDay = parseNums(rule.BYMONTHDAY)
  const byMonth = parseNums(rule.BYMONTH)
  const setPos = parseNums(rule.BYSETPOS)

  const out = []
  const MAX = 1000               // absolute safety cap on generated occurrences
  let produced = 0
  const start = toDate(anchor.y, anchor.m, anchor.d)

  const push = (dt) => {
    if (until && dt > until) return false
    if (dt >= winStart && dt <= winEnd) out.push(ymd(dt))
    return true
  }

  if (freq === 'WEEKLY' && byDay) {
    // Walk week by week from the anchor's week; emit each selected weekday.
    const weekDays = [...new Set(byDay.map(b => b.wd))].sort((a, b) => a - b)
    const weekStart = new Date(start); weekStart.setDate(weekStart.getDate() - weekStart.getDay())
    let w = 0
    for (let guard = 0; guard < 520 && produced < MAX; guard++, w++) {
      const base = new Date(weekStart); base.setDate(base.getDate() + w * 7 * interval)
      if (base > winEnd && (!until || base > until)) break
      for (const wd of weekDays) {
        const dt = new Date(base); dt.setDate(dt.getDate() + wd)
        if (dt < start) continue
        if (count != null && produced >= count) break
        if (until && dt > until) { guard = 999; break }
        produced++
        push(dt)
      }
      if (count != null && produced >= count) break
    }
    return out
  }

  if (freq === 'MONTHLY' || freq === 'YEARLY') {
    // Walk period by period (a month, or a year), gather the days the rule picks
    // in it, apply BYSETPOS, and emit them in order. A plain monthly rule on the
    // 31st skips months that have no 31st, as the standard says.
    const yearly = freq === 'YEARLY'
    // A yearly rule's BYDAY is only honored inside named months (BYMONTH).
    const dayRule = yearly && !byMonth ? null : byDay
    let py = anchor.y, pm = anchor.m
    for (let guard = 0; guard < 1200 && produced < MAX; guard++) {
      const periodStart = toDate(py, yearly ? 1 : pm, 1)
      if (periodStart > winEnd) break
      if (until && periodStart > until) break
      const months = yearly ? (byMonth || [anchor.m]).filter(m => m >= 1 && m <= 12).sort((a, b) => a - b) : [pm]
      let days = []
      for (const m of months) for (const d of monthDays(py, m, dayRule, byMonthDay, anchor.d)) days.push(toDate(py, m, d))
      days = [...new Map(days.map(dt => [+dt, dt])).values()].sort((a, b) => a - b)
      if (setPos) days = applySetPos(days, setPos)
      let done = false
      for (const dt of days) {
        if (dt < start) continue
        if (count != null && produced >= count) { done = true; break }
        if (until && dt > until) { done = true; break }
        produced++
        push(dt)
      }
      if (done || (count != null && produced >= count)) break
      if (yearly) py += interval
      else { pm += interval; while (pm > 12) { pm -= 12; py++ } }
    }
    return out
  }

  // Daily, and weekly without BYDAY.
  const stepDays = { DAILY: 1, WEEKLY: 7 }[freq]
  let cur = new Date(start)
  for (let guard = 0; guard < 3000 && produced < MAX; guard++) {
    if (count != null && produced >= count) break
    if (until && cur > until) break
    if (cur > winEnd) break
    produced++
    push(cur)
    if (stepDays) cur.setDate(cur.getDate() + stepDays * interval)
    else break   // unknown/unsupported freq → treat as single
  }
  return out
}

// Parse a whole .ics document into flat, Bloom-shaped events within a window
// around today. Each event: { uid, summary, startDate, endDate, allDay,
// startTime, endTime, location }, with dates and times on the viewer's own
// clock. Multi-day all-day spans keep an inclusive endDate. Recurring events are
// expanded into one entry per occurrence. `now` is for tests.
export function parseICS(text, { pastDays = 60, futureDays = 400, now = new Date() } = {}) {
  const lines = unfold(text || '')
  const winStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - pastDays, 12)
  const winEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + futureDays, 12)

  const events = []
  const raw = []
  let cur = null
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = { exdates: [] }; continue }
    if (line === 'END:VEVENT') {
      if (cur && cur.start) raw.push(cur)
      cur = null
      continue
    }
    if (!cur) continue
    const p = parseLine(line)
    if (!p) continue
    switch (p.name) {
      case 'SUMMARY':     cur.summary = unescapeText(p.value); break
      case 'LOCATION':    cur.location = unescapeText(p.value); break
      case 'UID':         cur.uid = p.value.trim(); break
      case 'DTSTART':     cur.start = parseDt(p.value, p.params); break
      case 'DTEND':       cur.end = parseDt(p.value, p.params); break
      case 'DURATION':    cur.duration = p.value.trim(); break
      case 'RRULE':       cur.rrule = p.value.trim(); break
      case 'STATUS':      cur.status = p.value.trim().toUpperCase(); break
      case 'RECURRENCE-ID': cur.recurrenceId = parseDt(p.value, p.params); break
      case 'EXDATE': {
        for (const one of p.value.split(',')) {
          const dd = parseDt(one, p.params)
          if (dd) cur.exdates.push(dd)
        }
        break
      }
      default: break
    }
  }
  // One meeting of a repeating series that was moved, renamed or canceled comes
  // as its own VEVENT with a RECURRENCE-ID naming the day it replaces. Drop that
  // day from the series so the meeting isn't listed twice.
  const replaced = new Map()
  for (const ev of raw) {
    const r = ev.recurrenceId
    if (!r || !ev.uid) continue
    if (!replaced.has(ev.uid)) replaced.set(ev.uid, [])
    replaced.get(ev.uid).push(r)
  }
  for (const ev of raw) {
    if (ev.rrule && !ev.recurrenceId && replaced.has(ev.uid)) ev.exdates.push(...replaced.get(ev.uid))
    finalizeEvent(ev, events, winStart, winEnd)
  }
  return events
}

// Turn one parsed VEVENT into 1..N Bloom events (expanding a recurrence rule).
function finalizeEvent(ev, out, winStart, winEnd) {
  if (ev.status === 'CANCELLED') return
  const start = ev.start
  const allDay = !!start.allDay
  const zone = allDay ? null : start.zone
  // An end in another zone than the start is re-read on the start's clock.
  const end = ev.end && !allDay && !ev.end.allDay ? inZone(ev.end, zone) : ev.end

  // Skipped days, on the series' own clock.
  const skip = new Set()
  for (const x of ev.exdates) {
    const t = inZone(x, zone)
    if (t) skip.add(dateStr(t.y, t.m, t.d))
  }

  // Span length in whole days (for multi-day all-day events, and timed events
  // that end on a later day).
  let spanDays = 0
  if (end) {
    const s = toDate(start.y, start.m, start.d)
    const e = toDate(end.y, end.m, end.d)
    // All-day DTEND is exclusive → the last covered day is DTEND minus a day.
    spanDays = Math.max(0, Math.round((e - s) / 86400000) - (allDay ? 1 : 0))
  }

  const emit = (day) => {
    if (skip.has(dateStr(day.y, day.m, day.d))) return
    const endDt = toDate(day.y, day.m, day.d); endDt.setDate(endDt.getDate() + spanDays)
    const endDay = ymd(endDt)
    let s, e
    if (allDay) {
      s = day; e = endDay
    } else {
      // This meeting's wall clock in its own zone, then onto the viewer's clock.
      s = toLocal({ ...day, hh: start.hh, mm: start.mm }, zone)
      e = end && !end.allDay ? toLocal({ ...endDay, hh: end.hh, mm: end.mm }, zone) : null
    }
    const sDate = dateStr(s.y, s.m, s.d)
    out.push({
      uid: ev.uid || `${sDate}-${ev.summary || 'event'}`,
      summary: ev.summary || 'Busy',
      startDate: sDate,
      endDate: allDay || e ? dateStr(e.y, e.m, e.d) : sDate,
      allDay,
      startTime: allDay ? null : `${pad(s.hh)}:${pad(s.mm)}`,
      endTime: e && !allDay ? `${pad(e.hh)}:${pad(e.mm)}` : null,
      location: ev.location || '',
    })
  }

  if (ev.rrule) {
    const starts = expandStarts(start, ev.rrule, winStart, winEnd)
    for (const day of starts) emit(day)
  } else {
    // Only include a one-off if it lands in (or spans into) the window.
    const s = toDate(start.y, start.m, start.d)
    const eDt = new Date(s); eDt.setDate(eDt.getDate() + spanDays)
    if (eDt >= winStart && s <= winEnd) emit({ y: start.y, m: start.m, d: start.d })
  }
}
