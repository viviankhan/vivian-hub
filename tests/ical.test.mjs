// tests/ical.test.mjs — calendar feeds: repeating series, moved meetings, and time zones.
// The viewer is in Rochester, MN (America/Chicago).
import assert from 'node:assert/strict'
import { parseICS, resolveTzid } from '../src/lib/ical.js'
process.env.TZ = 'America/Chicago'

const cal = (...events) => ['BEGIN:VCALENDAR', ...events.flat(), 'END:VCALENDAR'].join('\r\n')
const vevent = (...lines) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT']
const at = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12) }
const days = (evs) => evs.map(e => e.startDate)
const times = (evs) => evs.map(e => `${e.startDate} ${e.startTime}-${e.endTime}`)

// ── A moved/canceled meeting of a repeating series is listed once (unchanged case) ──
{
  const d = new Date(); d.setDate(d.getDate() - d.getDay() + 3)   // this week's Wednesday
  const p = (n) => String(n).padStart(2, '0')
  const day = (dt) => `${dt.getFullYear()}${p(dt.getMonth() + 1)}${p(dt.getDate())}`
  const next = new Date(d); next.setDate(next.getDate() + 7)
  const ics = cal(
    vevent('UID:series-1', 'SUMMARY:Busy', 'RRULE:FREQ=WEEKLY;BYDAY=WE;COUNT=2',
      `DTSTART;TZID=Central Standard Time:${day(d)}T160000`, `DTEND;TZID=Central Standard Time:${day(d)}T170000`),
    vevent('UID:series-1', 'SUMMARY:Free', `RECURRENCE-ID;TZID=Central Standard Time:${day(d)}T160000`,
      `DTSTART;TZID=Central Standard Time:${day(d)}T160000`, `DTEND;TZID=Central Standard Time:${day(d)}T170000`),
  )
  const ev = parseICS(ics)
  const iso = (dt) => `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`
  assert.equal(ev.length, 2, 'the replaced day appears once, plus the untouched week')
  assert.deepEqual(ev.filter(e => e.startDate === iso(d)).map(e => e.summary), ['Free'])
  assert.deepEqual(ev.filter(e => e.startDate === iso(next)).map(e => e.summary), ['Busy'])
  assert.deepEqual(ev.map(e => [e.startTime, e.endTime]), [['16:00', '17:00'], ['16:00', '17:00']], 'Chicago times stay as written')
}

// ── Simple cases that must not change: floating weekly, all-day span, plain monthly ──
{
  const now = at('2027-01-01')
  const weekly = parseICS(cal(vevent('UID:w', 'SUMMARY:Dinner', 'DTSTART:20270104T183000', 'DTEND:20270104T200000', 'RRULE:FREQ=WEEKLY;COUNT=3')), { now })
  assert.deepEqual(times(weekly), ['2027-01-04 18:30-20:00', '2027-01-11 18:30-20:00', '2027-01-18 18:30-20:00'])
  const allDay = parseICS(cal(vevent('UID:a', 'SUMMARY:Trip', 'DTSTART;VALUE=DATE:20270110', 'DTEND;VALUE=DATE:20270113')), { now })
  assert.deepEqual(allDay.map(e => [e.startDate, e.endDate, e.allDay, e.startTime]), [['2027-01-10', '2027-01-12', true, null]])
  const monthly = parseICS(cal(vevent('UID:m', 'SUMMARY:Rent', 'DTSTART;VALUE=DATE:20270105', 'RRULE:FREQ=MONTHLY;COUNT=3')), { now })
  assert.deepEqual(days(monthly), ['2027-01-05', '2027-02-05', '2027-03-05'])
  // The 31st skips months without one instead of drifting into the next month.
  const the31st = parseICS(cal(vevent('UID:31', 'SUMMARY:Pay', 'DTSTART;VALUE=DATE:20270131', 'RRULE:FREQ=MONTHLY;COUNT=3')), { now })
  assert.deepEqual(days(the31st), ['2027-01-31', '2027-03-31', '2027-05-31'])
}

// ── (A) Monthly on the 2nd Tuesday, over 4 months ──
{
  const ev = parseICS(cal(vevent('UID:2tu', 'SUMMARY:Board', 'DTSTART:20270112T190000', 'DTEND:20270112T200000',
    'RRULE:FREQ=MONTHLY;BYDAY=2TU;COUNT=4')), { now: at('2027-01-01') })
  assert.deepEqual(times(ev), ['2027-01-12 19:00-20:00', '2027-02-09 19:00-20:00', '2027-03-09 19:00-20:00', '2027-04-13 19:00-20:00'])
}

// ── (B) Monthly on the last Friday ──
{
  const ev = parseICS(cal(vevent('UID:lastfr', 'SUMMARY:Payday drinks', 'DTSTART:20270129T170000',
    'RRULE:FREQ=MONTHLY;BYDAY=-1FR;UNTIL=20270501T000000Z')), { now: at('2027-01-01') })
  assert.deepEqual(days(ev), ['2027-01-29', '2027-02-26', '2027-03-26', '2027-04-30'])
  assert.ok(ev.every(e => e.startTime === '17:00' && e.endTime === null))
}

// ── (C) BYSETPOS: the 2nd Tuesday written as a set position, and the last weekday ──
{
  const now = at('2027-01-01')
  const second = parseICS(cal(vevent('UID:sp2', 'SUMMARY:Club', 'DTSTART:20270112T190000',
    'RRULE:FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2;COUNT=4')), { now })
  assert.deepEqual(days(second), ['2027-01-12', '2027-02-09', '2027-03-09', '2027-04-13'])
  const lastWeekday = parseICS(cal(vevent('UID:spl', 'SUMMARY:Report due', 'DTSTART;VALUE=DATE:20270129',
    'RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=4')), { now })
  assert.deepEqual(days(lastWeekday), ['2027-01-29', '2027-02-26', '2027-03-31', '2027-04-30'])
  // Yearly with a month and an ordinal weekday: Thanksgiving, 4th Thursday of November.
  const thanks = parseICS(cal(vevent('UID:tg', 'SUMMARY:Thanksgiving', 'DTSTART;VALUE=DATE:20261126',
    'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=4TH;COUNT=2')), { now: at('2026-12-01'), futureDays: 400 })
  assert.deepEqual(days(thanks), ['2026-11-26', '2027-11-25'])
}

// ── (D) A New York time shows an hour earlier in Chicago ──
{
  const ev = parseICS(cal(vevent('UID:ny', 'SUMMARY:Call', 'DTSTART;TZID=America/New_York:20261215T090000',
    'DTEND;TZID=America/New_York:20261215T100000')), { now: at('2026-12-14') })
  assert.deepEqual(times(ev), ['2026-12-15 08:00-09:00'])
  // Across midnight: 9 AM Tokyo is the evening before in Chicago.
  const tokyo = parseICS(cal(vevent('UID:tk', 'SUMMARY:Tokyo', 'DTSTART;TZID=Asia/Tokyo:20261216T090000',
    'DTEND;TZID=Asia/Tokyo:20261216T100000')), { now: at('2026-12-14') })
  assert.deepEqual(tokyo.map(e => [e.startDate, e.endDate, e.startTime, e.endTime]), [['2026-12-15', '2026-12-15', '18:00', '19:00']])
}

// ── (E) UTC "Z" times convert, in winter and in summer ──
{
  const ev = parseICS(cal(
    vevent('UID:z1', 'SUMMARY:Winter', 'DTSTART:20261215T150000Z', 'DTEND:20261215T160000Z'),
    vevent('UID:z2', 'SUMMARY:Summer', 'DTSTART:20260715T150000Z', 'DTEND:20260715T160000Z'),
  ), { now: at('2026-12-14'), pastDays: 400 })
  assert.deepEqual(times(ev), ['2026-12-15 09:00-10:00', '2026-07-15 10:00-11:00'])
}

// ── (F) A weekly series in another zone across a daylight-saving change ──
{
  const now = at('2026-10-15')
  // London leaves summer time on Oct 25, the US on Nov 1: for one week the gap is 5 hours, not 6.
  const london = parseICS(cal(vevent('UID:ldn', 'SUMMARY:London standup', 'DTSTART;TZID=Europe/London:20261022T150000',
    'DTEND;TZID=Europe/London:20261022T153000', 'RRULE:FREQ=WEEKLY;BYDAY=TH;COUNT=3')), { now })
  assert.deepEqual(times(london), ['2026-10-22 09:00-09:30', '2026-10-29 10:00-10:30', '2026-11-05 09:00-09:30'])
  // Phoenix never changes its clocks, so after Nov 1 it reads an hour earlier in Chicago.
  const phoenix = parseICS(cal(vevent('UID:phx', 'SUMMARY:Phoenix', 'DTSTART;TZID=America/Phoenix:20261022T090000',
    'RRULE:FREQ=WEEKLY;COUNT=3')), { now })
  assert.deepEqual(days(phoenix), ['2026-10-22', '2026-10-29', '2026-11-05'])
  assert.deepEqual(phoenix.map(e => e.startTime), ['11:00', '11:00', '10:00'])
  // New York and Chicago change on the same night, so the hour holds.
  const ny = parseICS(cal(vevent('UID:nyw', 'SUMMARY:NY', 'DTSTART;TZID=America/New_York:20261029T090000',
    'RRULE:FREQ=WEEKLY;BYDAY=TH;COUNT=2')), { now })
  assert.deepEqual(ny.map(e => `${e.startDate} ${e.startTime}`), ['2026-10-29 08:00', '2026-11-05 08:00'])
  // EXDATE in the series' zone and a UTC UNTIL that lands exactly on the last meeting.
  const cut = parseICS(cal(vevent('UID:cut', 'SUMMARY:Cut', 'DTSTART;TZID=America/New_York:20261208T090000',
    'RRULE:FREQ=WEEKLY;UNTIL=20261222T140000Z', 'EXDATE;TZID=America/New_York:20261215T090000')), { now: at('2026-12-01') })
  assert.deepEqual(days(cut), ['2026-12-08', '2026-12-22'])
}

// ── (G) Outlook's Windows zone names ──
{
  assert.equal(resolveTzid('Eastern Standard Time'), 'America/New_York')
  assert.equal(resolveTzid('Central Standard Time'), 'America/Chicago')
  assert.equal(resolveTzid('"Pacific Standard Time"'), 'America/Los_Angeles')
  assert.equal(resolveTzid('/citadel.org/20190914_1/America/Denver'), 'America/Denver')
  assert.equal(resolveTzid('Customized Time Zone'), null)
  const ev = parseICS(cal(
    vevent('UID:est', 'SUMMARY:East', 'DTSTART;TZID=Eastern Standard Time:20261215T090000', 'DTEND;TZID=Eastern Standard Time:20261215T100000'),
    vevent('UID:pst', 'SUMMARY:West', 'DTSTART;TZID=Pacific Standard Time:20261215T090000', 'DTEND;TZID=Pacific Standard Time:20261215T100000'),
    // A zone nobody can resolve is read as written, as before.
    vevent('UID:cust', 'SUMMARY:Custom', 'DTSTART;TZID=Customized Time Zone:20261215T090000', 'DTEND;TZID=Customized Time Zone:20261215T100000'),
  ), { now: at('2026-12-14') })
  assert.deepEqual(times(ev), ['2026-12-15 08:00-09:00', '2026-12-15 11:00-12:00', '2026-12-15 09:00-10:00'])
}

console.log('ical.test.mjs ok')
