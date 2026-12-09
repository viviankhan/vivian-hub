// The night routine (src/lib/careRoutine.js).
import * as C from '../src/lib/careRoutine.js'
let pass = 0, fail = 0
const eq = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n    got ${JSON.stringify(a)}\n    want ${JSON.stringify(b)}`) }
const ms = (s) => new Date(s).getTime()
const D = '2026-12-09'
const yes = (d, hhmm) => ({ done: true, at: ms(`${d}T${hhmm}`) })

console.log('— when to ask —')
eq('a first guess until there are three nights', C.careAskMin({ id: 'teeth', date: D }), 570)
{
  const care = { '2026-12-06': { teeth: yes('2026-12-06', '23:10') }, '2026-12-07': { teeth: yes('2026-12-07', '23:30') }, '2026-12-08': { teeth: yes('2026-12-08', '23:20') } }
  eq('then a quarter hour before when you usually say yes', C.careAskMin({ id: 'teeth', date: D, care }), 11 * 60 + 5)
  const late = { '2026-12-09': { teeth: yes('2026-12-09', '23:00') }, '2026-12-08': { teeth: yes('2026-12-09', '00:40') }, '2026-12-07': { teeth: yes('2026-12-08', '00:20') }, '2026-12-06': { teeth: yes('2026-12-07', '00:30') } }
  eq('after midnight counts as the night before', C.careAskMin({ id: 'teeth', date: '2026-12-10', care: late }), 12 * 60 + 10)
}
{
  const asks = Object.fromEntries(['2026-12-06', '2026-12-07', '2026-12-08'].map(d => [d, { shower: [{ at: 0, said: 'later' }] }]))
  eq('asked too early (“not yet” three times): it moves later', C.careAskMin({ id: 'shower', date: D, asks }), 480 + 45)
}

console.log('\n— what is asked now —')
eq('nothing before its time', C.nextCareAsk({ date: D, now: ms(`${D}T17:59`) }), null)
eq('dinner at 6', C.nextCareAsk({ date: D, now: ms(`${D}T18:01`) })?.id, 'dinner')
eq('the earliest still open first', C.nextCareAsk({ date: D, now: ms(`${D}T22:00`), care: { [D]: { dinner: yes(D, '19:00') } } })?.id, 'workout')
eq('only the ones switched on', C.nextCareAsk({ date: D, now: ms(`${D}T22:00`), items: ['teeth'] })?.id, 'teeth')
eq('“not yet” waits 45 minutes', [
  C.nextCareAsk({ date: D, now: ms(`${D}T22:30`), items: ['teeth'], asks: { [D]: { teeth: [{ at: ms(`${D}T22:00`), said: 'later' }] } } }),
  C.nextCareAsk({ date: D, now: ms(`${D}T22:46`), items: ['teeth'], asks: { [D]: { teeth: [{ at: ms(`${D}T22:00`), said: 'later' }] } } })?.id], [null, 'teeth'])
eq('never two questions within 40 minutes, about anything', C.nextCareAsk({ date: D, now: ms(`${D}T22:30`), items: ['teeth', 'face'], asks: { [D]: { meds: [{ at: ms(`${D}T22:00`), said: 'yes' }] } } }), null)
eq('four questions a night in all', C.nextCareAsk({ date: D, now: ms(`${D}T23:59`), items: ['teeth'], asks: { [D]: { dinner: [{ at: 1, said: 'yes' }], workout: [{ at: 1, said: 'no' }], shower: [{ at: 1, said: 'yes' }], meds: [{ at: 1, said: 'yes' }] } } }), null)
eq('three asks a night at most', C.nextCareAsk({ date: D, now: ms(`${D}T23:59`), items: ['teeth'], asks: { [D]: { teeth: [1, 2, 3].map(() => ({ at: 0, said: 'later' })) } } }), null)
eq('still asked at 1 AM, about the evening before', C.nextCareAsk({ date: C.eveningOf(ms('2026-12-10T01:00')), now: ms('2026-12-10T01:00'), items: ['teeth'] })?.id, 'teeth')
eq('not after 5 AM', C.nextCareAsk({ date: D, now: ms('2026-12-10T05:01'), items: ['teeth'] }), null)
eq('reminders ahead tonight', C.upcomingCareAsks({ date: D, now: ms(`${D}T21:00`), items: ['dinner', 'teeth'] }).map(a => a.id), ['teeth'])

console.log('\n— a night said back —')
eq('the record', C.careNight({ date: D, items: ['teeth', 'face', 'meds'], care: { [D]: { teeth: yes(D, '23:00'), face: { done: false, at: 0 } } } }), { done: ['Brushed teeth'], not: ['Washed face'], open: ['Took meds'] })
eq('last night, when you took care of yourself', C.careMemory({ id: null, date: D, items: ['teeth', 'meds'], care: { '2026-12-08': { teeth: yes('2026-12-08', '23:00'), meds: yes('2026-12-08', '22:00') } } }), 'Last night you brushed your teeth and took your meds.')
eq('a night you skipped it and checked in low', C.careMemory({ id: 'shower', date: D, care: { '2026-12-07': { shower: { done: false, at: 0 } } }, checkins: [{ date: '2026-12-07', mood: 2 }] }), 'Monday you didn’t shower, and you checked in at 2 of 5 that night.')
eq('a skipped night with no low check-in is not brought up', C.careMemory({ id: 'shower', date: D, care: { '2026-12-07': { shower: { done: false, at: 0 } } }, checkins: [{ date: '2026-12-07', mood: 4 }] }), '')

eq('each finds its own thing on the schedule', ['Brush teeth', 'Shower', 'Take meds', 'Gym', 'Lay out clothes', 'Skincare', 'Dinner'].map(t => C.CARE_ITEMS.find(i => i.match.test(t))?.id), ['teeth', 'shower', 'meds', 'workout', 'clothes', 'face', 'dinner'])
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
