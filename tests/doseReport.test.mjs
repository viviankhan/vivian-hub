// Looking back at doses (doseReport in src/lib/doseRecords.js), and the
// sentences Ask and Insights say from it. Every medicine here is invented.
import assert from 'node:assert/strict'
process.env.TZ = 'America/Chicago'
const { doseReport } = await import('../src/lib/doseRecords.js')
const { answerRecall, medAdherence } = await import('../src/lib/recall.js')
const { healthProfile } = await import('../src/lib/healthProfile.js')
const { taskOutcome, recordedTaskPatterns } = await import('../src/lib/taskOutcomes.js')
const { study } = await import('../src/lib/scientist.js')
let n = 0
const test = (name, fn) => { fn(); n++; console.log('  ok  ', name) }

// 2026-11-04 is a Wednesday. Now is Thursday the 12th, 9 AM.
const NOW = new Date('2026-11-12T09:00').getTime()
const am = (days, extra = {}) => ({ id: 'am', label: '08:00 — Morning set', freq: 'daily', days: [], startDate: '2026-10-01', subtasks: [{ id: 'v', text: 'Plain step' }, { id: 'z', text: 'Zentrol', days, ...extra }] })
const tap = (...keys) => keys.map(storageKey => ({ storageKey }))
const base = { recurring: [am(['wednesday'])], medIds: { am: true }, completions: {}, dayNotes: {}, log: [], commitments: [], now: NOW }
const of = (o, id = 'am~z', range = ['2026-11-01', '2026-11-14']) => { const r = doseReport({ ...base, ...o, from: range[0], to: range[1] })[id]; return [r.known, r.doses.map(d => [d.date.slice(5), d.status])] }
const ask = (o, q = 'did I take my Zentrol') => answerRecall(q, { ...base, ...o }, NOW).text
const t4 = '2026-11-04_am~z', t11 = '2026-11-11_am~z'

test('1. an old tick with no line of its own is unconfirmed, not taken', () => {
  const o = { completions: { '2026-11-11_am': true, [t11]: true } }
  assert.deepEqual(of(o), [false, [['11-11', 'unconfirmed']]])
  assert.equal(ask(o), 'Zentrol: recorded 0 of 1 scheduled doses as taken in the last 7 days; ticked but not confirmed yesterday.')
  assert.equal(medAdherence({ ...base, ...o }, NOW - 6 * 864e5, NOW, NOW).find(m => m.id === 'am').taken, 1, 'the medication itself was ticked')
})
test('1. a tap or a time you gave confirms it', () => {
  assert.deepEqual(of({ completions: { [t4]: true, [t11]: true }, log: tap(t4), dayNotes: { [t11]: { takenAt: new Date('2026-11-11T09:00').toISOString() } } })[1], [['11-04', 'taken'], ['11-11', 'taken']])
  assert.deepEqual(of({ completions: { [t11]: true }, dayNotes: { [t11]: { skipped: true } } })[1], [['11-11', 'skipped']])
})
test('1. an unconfirmed tick doesn’t say the day had no skipped dose', () => {
  const dose = (o) => { const input = { data: { ...base, ...o }, today: '2026-11-12', now: NOW, effects: [] }; return study(input).table?.find?.(r => r.date === '2026-11-11')?.dose }
  assert.equal(dose({ completions: { [t11]: true } }) ?? null, null)
  assert.equal(dose({ completions: { [t11]: true }, log: tap(t11) }), 0)
})

test('2. moved to Friday: the Wednesdays you recorded still count, and no Friday is made up', () => {
  const o = { recurring: [am(['friday'])], completions: { [t4]: true, [t11]: true }, log: tap(t4, t11) }
  assert.deepEqual(of(o), [false, [['11-04', 'taken'], ['11-11', 'taken']]])
  assert.equal(ask(o), 'Zentrol: 1 dose recorded as taken in the last 7 days (yesterday).')
  const p = healthProfile({ ...base, ...o }, { from: '2026-11-01', to: '2026-11-12', now: NOW }).meds.find(m => m.id === 'am~z')
  assert.deepEqual([p.taken, p.unanswered, p.known], [2, [], false])
})
test('2. skipped and couldn’t-take answers on the old day count too', () => {
  assert.deepEqual(of({ recurring: [am(['friday'])], dayNotes: { [t4]: { skipped: true }, [t11]: { unavailable: true, unavailableReason: 'notWithMe' } } })[1], [['11-04', 'skipped'], ['11-11', 'unavailable']])
})
test('2. after the move, the new day is known from its first answer on', () => {
  const o = { recurring: [am(['monday'])], completions: { '2026-10-28_am~z': true, '2026-11-02_am~z': true }, log: tap('2026-10-28_am~z', '2026-11-02_am~z') }
  assert.deepEqual(of(o, 'am~z', ['2026-10-19', '2026-11-12']), [false, [['10-28', 'taken'], ['11-02', 'taken'], ['11-09', 'unanswered']]])
  assert.deepEqual(of(o, 'am~z', ['2026-11-01', '2026-11-12']), [true, [['11-02', 'taken'], ['11-09', 'unanswered']]])
})
test('2. moved away and back: the days before the last move stay as recorded', () => {
  const o = { completions: { '2026-10-21_am~z': true, '2026-10-30_am~z': true, [t11]: true }, log: tap('2026-10-21_am~z', '2026-10-30_am~z', t11) }
  assert.deepEqual(of(o, 'am~z', ['2026-10-19', '2026-11-12']), [false, [['10-21', 'taken'], ['10-30', 'taken'], ['11-11', 'taken']]])
})
test('2. a whole medication moved, and one made daily', () => {
  const med = { id: 'w', label: '19:00 — Zentrol', days: ['friday'], startDate: '2026-10-01' }, o = { medIds: { w: true }, completions: { '2026-11-04_w': true, '2026-11-11_w': true } }
  assert.deepEqual(of({ ...o, recurring: [med] }, 'w'), [false, [['11-04', 'taken'], ['11-11', 'taken']]])
  assert.deepEqual(of({ ...o, recurring: [{ ...med, freq: 'daily', days: [] }] }, 'w'), [false, [['11-04', 'taken'], ['11-11', 'taken']]])
})
test('2. a step put on every day, or removed, keeps the answers only a dose can have', () => {
  const at = new Date('2026-11-04T09:00').toISOString(), o = { completions: { [t4]: true, '2026-11-04_am~v': true }, dayNotes: { [t4]: { takenAt: at, title: 'Zentrol' } } }
  assert.deepEqual(of({ ...o, recurring: [am([])] })[1], [['11-04', 'taken']])
  const gone = { ...am([]), subtasks: [{ id: 'v', text: 'Plain step' }] }
  assert.deepEqual(medAdherence({ ...base, ...o, recurring: [gone] }, Date.parse('2026-11-01T12:00'), NOW, NOW).map(m => [m.title, m.taken]), [['Morning set', 0], ['Zentrol', 1]])
})
test('2. taken off one day: not unanswered, and an answer given that day stays', () => {
  const o = { completions: { '2026-10-28_am~z': true, [t11]: true }, log: tap('2026-10-28_am~z', t11) }
  assert.deepEqual(of({ ...o, exceptions: { 'am@2026-11-04': true } }), [true, [['11-11', 'taken']]])
  assert.deepEqual(of({ ...o, exceptions: { 'am@2026-11-11': true } })[1], [['11-04', 'unanswered'], ['11-11', 'taken']])
})

const once = { id: 'c1', text: 'Quillet', date: '2026-11-10', time: '09:00' }, one = { recurring: [], commitments: [once], medIds: { c1: true } }
test('3. a one-off with no answer is unknown, and never missed', () => {
  assert.deepEqual(of(one, 'c1'), [true, [['11-10', 'unanswered']]])
  assert.equal(ask(one, 'did I take my Quillet'), 'Quillet: recorded 0 of 1 scheduled doses as taken in the last 7 days; no answer recorded Tuesday.')
  const row = { id: 'c1', kind: 'commitment', title: 'Quillet', startMs: 0, endMs: 1, dose: true }
  assert.equal(taskOutcome(row, 5), null); assert.equal(taskOutcome({ ...row, notDone: true }, 5), 'marked')
  assert.equal(taskOutcome({ ...row, explicitCompletion: true }, 5), 'done'); assert.equal(taskOutcome({ ...row, dose: false }, 5), 'unchecked')
  assert.deepEqual(recordedTaskPatterns({ '2026-11-10': [row] }, { now: 5 }).oneOffMisses, [])
})
test('3. a one-off taken, for later, or answered before its day was changed', () => {
  assert.deepEqual(of({ ...one, commitments: [{ ...once, done: true }] }, 'c1'), [true, [['11-10', 'taken']]])
  assert.deepEqual(of({ ...one, commitments: [{ ...once, date: '2026-11-12' }] }, 'c1'), [false, []])
  assert.deepEqual(of({ ...one, commitments: [{ ...once, date: '2026-11-11' }], dayNotes: { '2026-11-10_c1': { skipped: true } } }, 'c1'), [false, [['11-10', 'skipped'], ['11-11', 'unanswered']]])
})
test('a repeating medication moved for one day is that day’s dose', () => {
  const o = { commitments: [{ id: 'occ-am-2026-11-11', text: 'Morning set', date: '2026-11-11', done: true }], exceptions: { 'am@2026-11-11': true } }
  assert.deepEqual(of(o, 'am')[1], [['11-11', 'taken']])
})

test('4. a weekly dose: one of one, never “every day”', () => {
  assert.equal(ask({ completions: { [t11]: true }, log: tap(t11) }), 'Zentrol: recorded 1 of 1 scheduled doses as taken in the last 7 days.')
})
test('4. nothing recorded says only that, for a new weekly dose or one still to come today', () => {
  assert.equal(ask({}), 'Zentrol: nothing recorded in the last 7 days.')
  assert.equal(ask({ recurring: [am(['thursday'])] }, 'did I take my Zentrol today'), 'Zentrol: nothing recorded today.')
})
test('the first unanswered weekday isn’t counted until that weekday was recorded once', () => {
  const o = { recurring: [am([])], completions: { '2026-11-09_am': true, '2026-11-11_am': true } }
  assert.deepEqual(of(o, 'am'), [false, [['11-09', 'taken'], ['11-11', 'taken']]])
  assert.deepEqual(of({ ...o, completions: { ...o.completions, '2026-11-03_am': true } }, 'am', ['2026-11-09', '2026-11-11']), [true, [['11-09', 'taken'], ['11-10', 'unanswered'], ['11-11', 'taken']]])
})
test('nothing given is changed', () => {
  const o = { ...base, completions: { [t4]: true }, dayNotes: { [t11]: { unavailable: true } } }, was = JSON.stringify(o)
  doseReport({ ...o, from: '2026-11-01', to: '2026-11-14' }); assert.equal(JSON.stringify(o), was)
})
console.log(`\n${n} passed`)
