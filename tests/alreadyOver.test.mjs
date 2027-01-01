// When does adding a task mean "this already happened"? (src/lib/alreadyOver.js)
import { readFileSync } from 'node:fs'
import { isAlreadyOver, endMins, shouldBackfillSchedule, fillsPastGap } from '../src/lib/alreadyOver.js'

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

const item = { id:'c-event', date:today, time:'15:00', durationMins:45, done:false }
eq('move to elapsed time backfills', shouldBackfillSchedule(item, { time:'09:00' }, now), true)
eq('move to still-in-progress time leaves it open', shouldBackfillSchedule(item, { time:'12:00' }, now), false)
eq('move onto yesterday backfills', shouldBackfillSchedule(item, { date:'2026-12-01' }, now), true)
eq('moving a block never backfills', shouldBackfillSchedule({ ...item, block:true }, { time:'09:00' }, now), false)
eq('open-ended task requires End now', shouldBackfillSchedule({ ...item, openEndedTimer:{} }, { time:'09:00' }, now), false)
eq('moving a completed task does not log again', shouldBackfillSchedule({ ...item, done:true }, { time:'09:00' }, now), false)
eq('editing notes does not infer a past uncompleted task happened', shouldBackfillSchedule({ ...item, time:'09:00:00' }, { time:'09:00', description:'new note' }, now), false)
eq('do not backfill until last extra slot ends', shouldBackfillSchedule({ ...item, extraSlots:[{time:'13:00'}] }, { time:'09:00' }, now), false)
const midnight = new Date(2026, 11, 2, 0, 10)
eq('last night still running after midnight', isAlreadyOver({date:'2026-12-01',time:'23:45',durationMins:45}, midnight), false)
eq('last night ended after midnight but before now', isAlreadyOver({date:'2026-12-01',time:'23:45',durationMins:20}, midnight), true)

// Logging a past gap ticks what filled it, and nothing else.
const gap = { time:'09:00', dur:30, done:true }
eq('what you did in the gap is done', fillsPastGap(gap, {date:today}, today), true)
eq('moved to tomorrow, it is not', fillsPastGap(gap, {date:'2026-12-03'}, today), false)
eq('with no day it goes to the Inbox, not done', fillsPastGap(gap, {date:null}, today), false)
eq('one still going is not done', fillsPastGap(gap, {date:today,openEndedTimer:true}, today), false)
eq('a gap still ahead', fillsPastGap({time:'18:00',dur:30}, {date:today}, today), false)
eq('an ordinary new task', fillsPastGap(null, {date:today}, today), false)
// "+ New inbox task" opened from that sheet saves past the gap's rule.
const read = f => readFileSync(new URL('../src/components/' + f, import.meta.url), 'utf8')
eq('the Inbox editor has its own save', read('AddItemModal.jsx').includes('(savedList.onAddInbox || onSave)(task, reminderMins)'), true)
eq('and Today gives it the plain one', read('Today.jsx').includes('savedList={{ onAddInbox:saveNew,'), true)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
