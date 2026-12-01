// tests/ical.test.mjs — a moved/canceled meeting of a repeating series is listed once.
import assert from 'node:assert/strict'
import { parseICS } from '../src/lib/ical.js'

const d = new Date(); d.setDate(d.getDate() - d.getDay() + 3)   // this week's Wednesday
const p = (n) => String(n).padStart(2, '0')
const day = (dt) => `${dt.getFullYear()}${p(dt.getMonth() + 1)}${p(dt.getDate())}`
const next = new Date(d); next.setDate(next.getDate() + 7)

const ics = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT', 'UID:series-1', 'SUMMARY:Busy', 'RRULE:FREQ=WEEKLY;BYDAY=WE;COUNT=2',
  `DTSTART;TZID=Central Standard Time:${day(d)}T160000`, `DTEND;TZID=Central Standard Time:${day(d)}T170000`, 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:series-1', 'SUMMARY:Free', `RECURRENCE-ID;TZID=Central Standard Time:${day(d)}T160000`,
  `DTSTART;TZID=Central Standard Time:${day(d)}T160000`, `DTEND;TZID=Central Standard Time:${day(d)}T170000`, 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')

const ev = parseICS(ics)
const iso = (dt) => `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`
assert.equal(ev.length, 2, 'the replaced day appears once, plus the untouched week')
assert.deepEqual(ev.filter(e => e.startDate === iso(d)).map(e => e.summary), ['Free'])
assert.deepEqual(ev.filter(e => e.startDate === iso(next)).map(e => e.summary), ['Busy'])
console.log('ical.test.mjs ok')
