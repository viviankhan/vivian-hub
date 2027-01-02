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

// Added to another task from its inventory (a guest step), ticked there, and the step
// gone from the list since: the tick is still the last time (2026-12-28).
{
  const W = { s: { freq: 'daily', interval: 2, fromLast: '2026-12-25' }, w: { freq: 'daily', inventory: [{ id: 'sh', of: 's', text: 'Shower' }], subtasks: [{ id: 'd', text: 'Dental' }] } }
  const on = (over) => { const m = withLast({ meta: W, ...over }).s; return days('2026-12-25', 9).filter(d => recurringActiveOn({ id: 's', startDate: '2026-09-04', ...m }, d)) }
  is('a guest ticked, with the step gone: two days from then', on({ completions: { '2026-12-27_w~inv-sh-2026-12-27': true } }), ['2026-12-25', '2026-12-29', '2026-12-31', '2027-01-02'])
  is('a guest un-ticked counts for nothing', on({ completions: { '2026-12-27_w~inv-sh-2026-12-27': false } }), ['2026-12-25', '2026-12-27', '2026-12-29', '2026-12-31', '2027-01-02'])
  is('a guest of something else is not it', on({ completions: { '2026-12-27_w~inv-zz-2026-12-27': true } }), ['2026-12-25', '2026-12-27', '2026-12-29', '2026-12-31', '2027-01-02'])
}

// A step named the same as a repeating task is that task: Wind down's Shower and the
// Shower itself. Done as either, both count from then; the step every other day too.
{
  const K = { s: { freq: 'daily', interval: 2, fromLast: '2026-12-25' }, w: { freq: 'daily', inventory: [{ id: 'sh', of: 's', text: 'Shower' }], subtasks: [{ id: 'st', text: 'Shower', repeat: { freq: 'daily', interval: 2, since: '2026-12-26', startDate: '2026-12-26' } }] } }
  const names = { s: 'Shower', w: 'Wind down' }
  const both = (over) => { const m = withLast({ meta: K, names, ...over }); return [days('2026-12-25', 9).filter(d => recurringActiveOn({ id: 's', startDate: '2026-09-04', ...m.s }, d)), days('2026-12-26', 8).filter(d => stepOnDay(m.w.subtasks[0], d))] }
  is('the step ticked one night: neither comes back until two days after', both({ completions: { '2026-12-26_w~st': true } }), [['2026-12-25', '2026-12-28', '2026-12-30', '2027-01-01'], ['2026-12-26', '2026-12-28', '2026-12-30', '2027-01-01']])
  is('then the guest the next night: both move on from there', both({ completions: { '2026-12-26_w~st': true, '2026-12-27_w~inv-sh-2026-12-27': true } }), [['2026-12-25', '2026-12-29', '2026-12-31', '2027-01-02'], ['2026-12-26', '2026-12-29', '2026-12-31', '2027-01-02']])
  is('the task itself done: the step waits too', both({ completions: { '2026-12-27_s': true } }), [['2026-12-25', '2026-12-27', '2026-12-29', '2026-12-31', '2027-01-02'], ['2026-12-26', '2026-12-29', '2026-12-31', '2027-01-02']])
  is('different names: strangers', (() => { const m = withLast({ meta: K, names: { s: 'Bath', w: 'Wind down' }, completions: { '2026-12-27_s': true } }); return days('2026-12-26', 8).filter(d => stepOnDay(m.w.subtasks[0], d)) })(), ['2026-12-26', '2026-12-28', '2026-12-30', '2027-01-01'])
  // A plain task with the step's name: the step still counts the task's tick, and nothing is written on the task.
  const P = { t: { freq: 'daily' }, w: { freq: 'daily', subtasks: [{ id: 'st', text: 'Shower', repeat: { freq: 'daily', interval: 2, since: '2026-12-26', startDate: '2026-12-26' } }] } }
  const m = withLast({ meta: P, names: { t: 'shower ' }, completions: { '2026-12-27_t': true } })
  is('a plain task of the same name counts for the step', days('2026-12-26', 8).filter(d => stepOnDay(m.w.subtasks[0], d)), ['2026-12-26', '2026-12-29', '2026-12-31', '2027-01-02'])
  ok('and is left as it was', m.t === P.t)
}

// The Shower task and Wind down's Shower step are due together: on the day once, as the step.
{
  const { withHeld } = await import('../src/lib/fromLast.js')
  const { recurringOccurrencesForDate, occKey } = await import('../src/lib/occurrences.js')
  const step = { id: 'st', text: 'Shower', repeat: { freq: 'daily', interval: 2, since: '2026-12-26', startDate: '2026-12-26' } }
  const base = { s: { label: '9:35 PM — Shower', startDate: '2026-12-24', freq: 'daily', interval: 2, fromLast: '2026-12-24' }, w: { label: '10:00 PM — Wind down', startDate: '2026-12-26', freq: 'daily', subtasks: [{ id: 'd', text: 'Dental' }, step] } }
  const title = t => t.label.split(' — ')[1]
  const on = (day, { meta = base, completions = {}, skip = {}, commitments = [], medIds = {}, only } = {}) => {
    const m = withLast({ meta, completions, commitments, medIds, names: Object.fromEntries(Object.entries(meta).map(([id, t]) => [id, title(t)])) })
    const rows = withHeld(Object.entries(m).map(([id, t]) => ({ id, ...t })), { commitments, medIds, nameOf: title })
    return recurringOccurrencesForDate(only ? rows.filter(only) : rows, day, skip).map(o => [o.id, ...o.subtasks.map(s => s.text)].join(' '))
  }
  const WITH = ['w Dental Shower']
  is('both due: once, in Wind down', on('2026-12-28'), WITH)
  is('two days after it was ticked there: once again', on('2026-12-30', { completions: { '2026-12-28_w~st': true } }), WITH)
  is('a list that leaves Wind down out does not bring it back', on('2026-12-28', { only: t => t.id === 's' }), [])
  is('before Wind down: by itself', on('2026-12-24'), ['s'])
  is('Wind down taken off that day: by itself', on('2026-12-28', { skip: { [occKey('w', '2026-12-28')]: true } }), ['s'])
  const copy = (subtasks) => ({ skip: { [occKey('w', '2026-12-28')]: true }, commitments: [{ id: 'occ-w-2026-12-28', date: '2026-12-28', subtasks }] })
  is('Wind down changed for that day, Shower still in it: not by itself', on('2026-12-28', copy([{ id: 'st', text: 'Shower' }])), [])
  is('Shower taken out of that one: by itself', on('2026-12-28', copy([{ id: 'd', text: 'Dental' }])), ['s'])
  is('done by itself: that stays', on('2026-12-28', { completions: { '2026-12-28_s': true } }), ['s', 'w Dental'])
  is('the step taken off for the day: by itself', on('2026-12-28', { meta: { ...base, w: { ...base.w, subtasks: [{ ...step, off: ['2026-12-28'] }] } } }), ['s', 'w'])
  is('a plain step of that name is its own thing', on('2026-12-28', { meta: { ...base, w: { ...base.w, subtasks: [{ id: 'st', text: 'Shower' }] } } }), ['s', 'w Shower'])
  is('a medication is never left out', on('2026-12-28', { medIds: { s: true } }), ['s', 'w Dental Shower'])
}

// Weekly, on no particular day: a week after the last one, every day until it's taken.
{
  const { withStepRule } = await import('../src/lib/stepList.js')
  const at = (d, h = 12) => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x, h).getTime() }
  const real = Date.now, on = (d, h, fn) => { Date.now = () => at(d, h); try { return fn() } finally { Date.now = real } }
  const old = { id: 'z', text: 'Zentrol', days: ['friday'] }, step = withStepRule(old, { freq: 'weekly', days: [] }, old, '2026-12-28')
  const M = { m: { freq: 'daily', subtasks: [step] } }
  const withIt = (over = {}) => withLast({ meta: M, medIds: { m: true }, ...over })
  const shows = (today, over, from = '2026-12-18', n = 32) => on(today, 12, () => days(from, n).filter(d => stepOnDay(withIt(over).m.subtasks[0], d)))
  const asked = (today, h, over) => on(today, h, () => doseRecords({ recurring: [{ id: 'm', label: '9:00 PM — Meds', startDate: '2026-12-01', ...withIt(over).m }], medIds: { m: true }, from: '2026-12-20', to: today, now: Date.now(), ...over }).filter(d => d.stepId).map(d => d.date + ' ' + d.status))
  const fri = { completions: { '2026-12-18_m~z': true } }
  is('overdue when it is set: there today, and the Fridays before stay', shows('2026-12-28', fri), ['2026-12-18', '2026-12-25', '2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18'])
  is('still there the days after, until it is taken', shows('2026-12-30', fri, '2026-12-28', 10), ['2026-12-28', '2026-12-29', '2026-12-30', '2027-01-06'])
  const took = { completions: { ...fri.completions, '2026-12-30_m~z': true } }
  is('taken: gone for a week, then back', shows('2026-12-31', took, '2026-12-30', 14), ['2026-12-30', '2027-01-06'])
  is('and waits again from there', shows('2027-01-08', took, '2026-12-31', 10), ['2027-01-06', '2027-01-07', '2027-01-08'])
  is('taken just before it was set: not due again for a week', shows('2026-12-28', { completions: { '2026-12-26_m~z': true } }, '2026-12-28', 10), ['2027-01-02'])
  is('three days waiting is one dose to answer', asked('2026-12-30', 23, fri), ['2026-12-25 unanswered', '2026-12-30 unanswered'])
  is('after midnight, last night is still the one asked about', asked('2026-12-31', 1, fri).slice(-2), ['2026-12-30 unanswered', '2026-12-31 notYet'])
  const missed = { ...fri, dayNotes: { '2026-12-28_m~z': { unavailable: true } } }
  is('couldn’t take it: kept, and back the next day', asked('2026-12-29', 23, missed), ['2026-12-25 unanswered', '2026-12-28 unavailable', '2026-12-29 unanswered'])
  const moved = { ...fri, dayNotes: { '2026-12-28_m~z': { movedTo: new Date(at('2026-12-30', 20)).toISOString() } } }
  is('moved two days on: asked about once', asked('2026-12-30', 23, moved), ['2026-12-25 unanswered', '2026-12-28 unanswered'])
  is('taken in a copy of one day counts', shows('2026-12-30', { ...fri, commitments: [{ id: 'occ-m-2026-12-29', date: '2026-12-29', subtasks: [{ id: 'z', done: true }] }] }, '2026-12-29', 10), ['2027-01-05'])
  const split = { meta: { ...M, n: { freq: 'daily', subtasks: [step] } }, medIds: { m: true, n: true }, completions: { '2026-12-28_m~z': true } }
  is('a new series from today on still knows the last one', on('2026-12-29', 12, () => days('2026-12-29', 8).filter(d => stepOnDay(withLast(split).n.subtasks[0], d))), ['2027-01-04'])
  is('changed again, it keeps counting', withStepRule(step, { freq: 'weekly', days: [] }, step, '2026-12-31').fromLast, '2026-12-28')
  is('back to a day: plain Fridays again', withStepRule(step, { freq: 'weekly', days: ['friday'] }, step, '2026-12-31'), old)
  const T = { t: { freq: 'weekly', days: [], fromLast: '2026-12-28' } }
  is('a whole task too', on('2026-12-30', 12, () => days('2026-12-28', 10).filter(d => recurringActiveOn({ id: 't', days: [], startDate: '2026-12-01', ...withLast({ meta: T }).t }, d))), ['2026-12-28', '2026-12-29', '2026-12-30', '2027-01-06'])
  is('an old weekly task with no days still never comes', days('2026-12-28', 9).filter(d => recurringActiveOn({ id: 'x', days: [] }, d)), [])
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
