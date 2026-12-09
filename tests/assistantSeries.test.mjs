// The assistant sees and moves one day of a repeating task (src/lib/assistantSeries.js).
// The case that started it: a lab week set up as a series, the flow machine
// booked, and the assistant unable to see any of it.
import * as S from '../src/lib/assistantSeries.js'

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}

const series = [
  { id: 'r-labwk-wed-flow', label: '9:30 AM — Run flow, round 1', cat: 'career', days: ['wednesday'], startDate: '2026-12-08', endDate: '2027-02-12' },
  { id: 'r-labwk-fri-flow', label: '11:00 AM — Run flow, round 2', cat: 'career', days: ['friday'], startDate: '2026-12-08', endDate: '2027-02-12' },
  { id: 'r-labwk-fri-comps', label: '10:00 AM — Comps', cat: 'career', days: ['friday'], startDate: '2026-12-08', endDate: '2027-02-12' },
  { id: 'r-email', label: '9:30 AM — Check email', days: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] },
  { id: 'r-blk', label: '8:00 AM — Morning', days: ['friday'], block: true },
]
const today = '2026-12-08'   // a Tuesday

console.log('\n— series days go to the assistant —')
const tasks = S.seriesTasksForAssistant(series, {}, today)
const ids = tasks.map(t => t.id)
eq('Wednesday run is there', ids.includes('occ:r-labwk-wed-flow@2026-12-09'), true)
eq('Friday run is there', ids.includes('occ:r-labwk-fri-flow@2026-12-11'), true)
eq('next week too', ids.includes('occ:r-labwk-wed-flow@2026-12-16'), true)
eq('not past the window', ids.some(i => i.endsWith('@2026-12-23')), false)
eq('everyday habits left out', ids.some(i => i.startsWith('occ:r-email')), false)
eq('blocks left out', ids.some(i => i.startsWith('occ:r-blk')), false)
const wed = tasks.find(t => t.id === 'occ:r-labwk-wed-flow@2026-12-09')
eq('title without the time prefix, time split out', [wed.title, wed.time, wed.date], ['Run flow, round 1', '09:30', '2026-12-09'])
eq('category and repeats flag', [wed.categoryIds, wed.repeats], [['career'], true])
eq('a skipped day is not offered', S.seriesTasksForAssistant(series, { 'r-labwk-fri-flow@2026-12-11': true }, today).some(t => t.id === 'occ:r-labwk-fri-flow@2026-12-11'), false)

console.log('\n— ids —')
eq('parse a series-day id', S.parseOccTaskId('occ:r-labwk-fri-flow@2026-12-11'), { recurringId: 'r-labwk-fri-flow', date: '2026-12-11' })
eq('a one-off id is not one', S.parseOccTaskId('c-1796673702993'), null)

console.log('\n— moving one day: Friday run into the 12–5 booking —')
const moved = S.seriesActionEffect({ kind: 'reschedule', taskId: 'occ:r-labwk-fri-flow@2026-12-11', time: '13:00' }, series, {}, { now: 0 })
eq('only that Friday is skipped', moved.skip, [{ recurringId: 'r-labwk-fri-flow', date: '2026-12-11' }])
eq('a one-off copy at the new time, same day', [moved.add.id, moved.add.text, moved.add.date, moved.add.time, moved.add.cat],
  ['occ-r-labwk-fri-flow-2026-12-11', 'Run flow, round 2', '2026-12-11', '13:00', 'career'])

const located = [{ id: 'r-gym', label: '7:00 AM — Gym', days: ['friday'], location: { name: 'Gym', autoStart: true } }]
eq('a moved day keeps its location', S.seriesActionEffect({ kind: 'reschedule', taskId: 'occ:r-gym@2026-12-11', time: '08:00' }, located, {}).add.location, { name: 'Gym', autoStart: true })
eq('a finished day goes as done', S.seriesTasksForAssistant(series, {}, today, { isDone: (id, d) => id === 'r-labwk-wed-flow' && d === '2026-12-09' })
  .find(t => t.id === 'occ:r-labwk-wed-flow@2026-12-09').done, true)

console.log('\n— moving to another day —')
const toThu = S.seriesActionEffect({ kind: 'reschedule', taskId: 'occ:r-labwk-wed-flow@2026-12-09', date: '2026-12-10' }, series, {}, { now: 0 })
eq('keeps its time when none given', [toThu.add.date, toThu.add.time], ['2026-12-10', '09:30'])
eq('no extra skip when the series is not on the new day', toThu.skip.length, 1)
const ontoSeriesDay = S.seriesActionEffect({ kind: 'reschedule', taskId: 'occ:r-labwk-wed-flow@2026-12-09', date: '2026-12-16' }, series, {}, { now: 0 })
eq('landing on a day the series already has skips that one too', ontoSeriesDay.skip.map(x => x.date), ['2026-12-09', '2026-12-16'])

console.log('\n— cancelling one day —')
eq('skip hides the day, adds nothing', S.seriesActionEffect({ kind: 'skip', taskId: 'occ:r-labwk-fri-comps@2026-12-11' }, series, {}),
  { skip: [{ recurringId: 'r-labwk-fri-comps', date: '2026-12-11' }], add: null })
eq('a series that is gone does nothing', S.seriesActionEffect({ kind: 'skip', taskId: 'occ:r-gone@2026-12-11' }, series, {}), null)
eq('a one-off task is not handled here', S.seriesActionEffect({ kind: 'reschedule', taskId: 'c-1', date: '2026-12-10' }, series, {}), null)

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
