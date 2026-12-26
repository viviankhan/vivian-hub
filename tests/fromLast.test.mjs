// Things that repeat from the last time they were done (src/lib/fromLast.js).
process.env.TZ = 'America/Chicago'
const { withLast } = await import('../src/lib/fromLast.js')
const { recurringActiveOn } = await import('../src/lib/occurrences.js')
const { stepOnDay } = await import('../src/lib/stepList.js')
const { doseRecords, isOwnDose } = await import('../src/lib/doseRecords.js')
let pass = 0, fail = 0
const ok = (n, c, x) => { c ? pass++ : fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : ' ' + JSON.stringify(x)}`) }
const days = (from, n) => Array.from({ length: n }, (_, i) => { const d = new Date(from + 'T12:00:00'); d.setDate(d.getDate() + i); return d.toLocaleDateString('en-CA') })
const is = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), got)

// "Zentrol" is invented. A weekly dose, a step on Fridays.
const meds = { m: { freq: 'daily', subtasks: [{ id: 'a', text: 'Daily' }, { id: 'z', text: 'Zentrol', days: ['friday'], fromLast: '2026-12-25' }] } }
const zen = (over = {}) => withLast({ meta: meds, medIds: { m: true }, ...over }).m.subtasks[1]
const due = (over) => days('2026-12-24', 24).filter(d => stepOnDay(zen(over), d))
is('nothing recorded: its Fridays', due(), ['2026-12-25', '2027-01-01', '2027-01-08', '2027-01-15'])
is('on time: the same Fridays', due({ completions: { '2026-12-25_m~z': true } }), ['2026-12-25', '2027-01-01', '2027-01-08', '2027-01-15'])
is('early, on Wednesday: a week from then', due({ completions: { '2026-12-25_m~z': true, '2026-12-30_m~z': true } }), ['2026-12-25', '2026-12-30', '2027-01-06', '2027-01-13'])
const late = { completions: { '2026-12-25_m~z': true }, dayNotes: { '2026-12-25_m~z': { takenAt: new Date(2026, 11, 28, 20).toISOString() } } }
is('late, with the time given: a week from when it was taken', due(late), ['2026-12-25', '2027-01-04', '2027-01-11'])
const tap = (...a) => ({ completions: { '2026-12-25_m~z': true }, log: [{ storageKey: '2026-12-25_m~z', ts: new Date(...a).toISOString() }] })
is('late, with no time given: from the day it was ticked', due(tap(2026, 11, 27, 9)), ['2026-12-25', '2027-01-03', '2027-01-10', ].concat(['2027-01-17'].filter(d => d < '2027-01-17')))
is('ticked just after midnight is still that night', due(tap(2026, 11, 26, 1)), ['2026-12-25', '2027-01-01', '2027-01-08', '2027-01-15'])
is('un-ticked: back to its Fridays', due({ ...late, completions: { '2026-12-25_m~z': false } }), ['2026-12-25', '2027-01-01', '2027-01-08', '2027-01-15'])
is('days before it was turned on are left alone', days('2026-12-10', 14).filter(d => stepOnDay(zen(late), d)), ['2026-12-11', '2026-12-18'])
for (const over of [late, tap(2026, 11, 27, 9), { completions: { '2026-12-25_m~z': true, '2026-12-30_m~z': true } }]) {
  const at = zen(over).last.at(-1).at
  ok('never due again within the week', !days(at, 7).slice(1).some(d => stepOnDay(zen(over), d)), at)
}
ok('it is still a dose of its own', isOwnDose({ freq: 'daily' }, zen(late)))
const task = { id: 'm', label: '9:30 PM — Meds', startDate: '2026-12-01', ...withLast({ meta: meds, medIds: { m: true }, ...late }).m }
is('the medication card reads the same days', doseRecords({ recurring: [task], medIds: { m: true }, from: '2026-12-31', to: '2027-01-05', now: Date.now(), ...late }).filter(d => d.stepId).map(d => [d.date, d.intervalDays]), [['2027-01-04', 7]])

// Every other day.
const S = { s: { freq: 'daily', interval: 2, fromLast: '2026-12-25' }, w: { freq: 'daily', subtasks: [{ id: 'inv', text: 'Shower', of: 's', only: '2026-12-28' }] } }
const shower = (over = {}) => { const m = withLast({ meta: S, ...over }).s; return days('2026-12-25', 9).filter(d => recurringActiveOn({ id: 's', startDate: '2026-09-04', ...m }, d)) }
is('every other day', shower(), ['2026-12-25', '2026-12-27', '2026-12-29', '2026-12-31', '2027-01-02'])
is('done a day early, inside another task: two days from then, and not asked for twice', shower({ completions: { '2026-12-27_s': true, '2026-12-28_w~inv': true } }), ['2026-12-25', '2026-12-27', '2026-12-30', '2027-01-01'])
is('the same from a one-day copy', shower({ commitments: [{ id: 'c', date: '2026-12-26', subtasks: [{ id: 'i', of: 's', done: true }] }] }), ['2026-12-25', '2026-12-28', '2026-12-30', '2027-01-01'])
ok('nothing set to count this way: the same object back', (() => { const m = { x: { freq: 'daily' } }; return withLast({ meta: m }) === m })())
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
