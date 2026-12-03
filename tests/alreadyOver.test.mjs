// When does adding a task mean "this already happened"? (src/lib/alreadyOver.js)
import { isAlreadyOver, endMins } from '../src/lib/alreadyOver.js'

let pass = 0, fail = 0
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', JSON.stringify(got), '\n        want', JSON.stringify(want)) }
}
// Wednesday Dec 2, 2026, 12:25 local time.
const now = new Date(2026, 11, 2, 12, 25)
const today = '2026-12-02'

console.log('\n— a day that is already gone —')
eq('yesterday, timed', isAlreadyOver({ date: '2026-12-01', time: '18:00', durationMins: 34 }, now), true)
eq('last week, no time', isAlreadyOver({ date: '2026-11-24' }, now), true)

console.log('\n— earlier today —')
eq('ended before now (9:00 for 90 min, added 12:25)', isAlreadyOver({ date: today, time: '09:00', durationMins: 90 }, now), true)
eq('ended exactly now', isAlreadyOver({ date: today, time: '11:25', durationMins: 60 }, now), true)
eq('no duration, start already passed', isAlreadyOver({ date: today, time: '08:00' }, now), true)
eq('started but not over yet', isAlreadyOver({ date: today, time: '12:00', durationMins: 60 }, now), false)
eq('a later extra slot still to come', isAlreadyOver({ date: today, time: '08:00', durationMins: 60, extraSlots: [{ time: '13:00', durationMins: 30 }] }, now), false)
eq('every slot already over', isAlreadyOver({ date: today, time: '08:00', durationMins: 60, extraSlots: [{ time: '10:00', durationMins: 30 }] }, now), true)
eq('today with no time stays open', isAlreadyOver({ date: today }, now), false)
eq('later today', isAlreadyOver({ date: today, time: '16:00', durationMins: 60 }, now), false)

console.log('\n— not yet, or nowhere —')
eq('tomorrow', isAlreadyOver({ date: '2026-12-03', time: '08:00' }, now), false)
eq('no date (an Inbox task)', isAlreadyOver({ date: null, time: '09:00' }, now), false)
eq('nothing at all', isAlreadyOver(null, now), false)
eq('end of a 9:00 + 90 min task', endMins({ time: '09:00', durationMins: 90 }), 630)
eq('seconds in the time are fine', endMins({ time: '09:00:00', durationMins: 30 }), 570)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
