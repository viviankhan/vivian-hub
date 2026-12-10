// A tutor's rows in the MCAT Tracker become blocks in Bloom
// (supabase/functions/tutor-sync). These pin the reading of the sheet: CSV
// with commas and line breaks inside cells, which rows count as a finished
// session, where the start time and minutes come from, and that nothing is
// invented when the sheet doesn't say.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const S = await import(resolve(REPO, 'supabase/functions/tutor-sync/sessions.js'))

// CSV: quotes, commas and newlines inside a cell.
assert.deepEqual(S.parseCsv('a,b\n"x, y","line1\nline2 ""q"""\n'), [['a', 'b'], ['x, y', 'line1\nline2 "q"']])
assert.deepEqual(S.toObjects([['A', ' B '], ['1', '2'], ['', '']]), [{ A: '1', B: '2' }])

// Clock times in the shapes a tutor might write.
assert.equal(S.parseClock('7:05 AM'), '07:05')
assert.equal(S.parseClock('12:10 am'), '00:10')
assert.equal(S.parseClock('2026-12-02 19:05'), '19:05')
assert.equal(S.parseClock('2026-12-02T06:45:00'), '06:45')
// A tutor that isn't sure of the minute writes "~7:17 AM".
assert.equal(S.parseClock('~7:17 AM'), '07:17')
assert.equal(S.parseClock('about 7:17 pm'), '19:17')
assert.equal(S.parseClock(''), null)
assert.equal(S.parseClock('unknown'), null)

const log = [
  { 'Session ID': '2026-12-02-night', Slot: 'night', Mentor: 'Qifrey', 'Lesson #': '1', Topic: 'Covalent bonds',
    'What worked': 'Bond counting', 'Where she stalled': 'Energy sign', 'Open next with': 'Retest', 'Quiz score': '',
    'Study start (Central)': '6:40 PM', 'Study end (Central)': '7:08 PM', 'Active study min': '', 'Elapsed min': '' },
  { 'Session ID': '2026-12-02-extra', Slot: 'extra practice', Topic: 'Covalent bonds (partial)' },
  { 'Session ID': '', Slot: 'morning', Topic: 'no id, ignored' },
]
const sync = [
  { From: 'Bloom agent', Slot: 'home', Status: 'arrived' },
  { From: 'Tutor', Date: '2026-12-02', Slot: 'night', Status: 'partial', Minutes: '99', Note: 'cut off', 'Session ID': '2026-12-02-night' },
  { From: 'Tutor', Date: '2026-12-02', Slot: 'lunch', Status: 'done', Minutes: '25', Note: 'read both articles', 'Session ID': '' },
  { From: 'Tutor', Date: '2026-12-02', Slot: 'dinner', Status: 'in progress', 'Session ID': '2026-12-02-dinner' },
  { From: 'Tutor', Date: '2026-12-02', Slot: 'morning', Status: 'missed', 'Session ID': '2026-12-02-morning' },
]
const sessions = S.buildSessions(log, sync)
const by = id => sessions.find(s => s.sessionId === id)

// Finished sessions only: not the in-progress dinner, not the missed morning.
assert.deepEqual(sessions.map(s => s.sessionId).sort(), ['2026-12-02-extra', '2026-12-02-lunch', '2026-12-02-night'])

// Night: start from the log, minutes from start→end (the log's own times
// beat the sync row's Minutes), status from the sync row.
assert.equal(by('2026-12-02-night').start, '18:40')
assert.equal(by('2026-12-02-night').minutes, 28)
assert.equal(by('2026-12-02-night').status, 'partial')

// Lunch has no Session log row: it comes from the sync row alone.
assert.equal(by('2026-12-02-lunch').slot, 'lunch')
assert.equal(by('2026-12-02-lunch').minutes, 25)
assert.equal(by('2026-12-02-lunch').start, null)

// An extra session with no times: nothing is made up.
assert.equal(by('2026-12-02-extra').start, null)
assert.equal(by('2026-12-02-extra').minutes, null)

// What Bloom will show.
const night = S.describe(by('2026-12-02-night'))
assert.equal(night.title, 'MCAT night walk: Covalent bonds (partial)')
assert.equal(night.description, 'Lesson 1 · Qifrey\nWhat worked: Bond counting\nWhere I stalled: Energy sign\nNext time: Retest\nNote: cut off')
assert.equal(S.describe(by('2026-12-02-lunch')).title, 'MCAT lunch reading')

// The fingerprint moves only when what reaches Bloom moves.
const a = S.fingerprint(by('2026-12-02-night'))
assert.equal(a, S.fingerprint({ ...by('2026-12-02-night') }))
assert.notEqual(a, S.fingerprint({ ...by('2026-12-02-night'), worked: 'More' }))

// A session the tutor opened but hasn't closed: its Session log row has a start
// and no end, and its latest sync row says "in progress". It is not shown as a
// finished block until the tutor closes it.
const opened = [{ 'Session ID': '2026-12-10-morning', Slot: 'morning', Topic: 'Dot structures', 'Study start (Central)': '8:12:34 AM' }]
const openSync = [{ From: 'Tutor', Date: '2026-12-10', Slot: 'morning', Status: 'in progress', 'Session ID': '2026-12-10-morning' }]
assert.deepEqual(S.buildSessions(opened, openSync), [])
// Once the tutor writes the end time, it counts, even before the status changes.
const closedLog = [{ ...opened[0], 'Study end (Central)': '8:20 AM' }]
assert.equal(S.buildSessions(closedLog, openSync)[0].minutes, 8)
// Or once a later sync row closes it.
const closedSync = [...openSync, { From: 'Tutor', Date: '2026-12-10', Slot: 'morning', Status: 'partial', 'Session ID': '2026-12-10-morning' }]
assert.equal(S.buildSessions(opened, closedSync)[0].status, 'partial')

console.log('tutorSync: ok')
