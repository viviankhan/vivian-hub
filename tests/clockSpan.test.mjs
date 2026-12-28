// Start and end times that run past midnight (src/lib/clockSpan.js)
import { addClockMinutes, spanMinutes, sameDayMinutes, endsNextDay, startBefore, dayBefore, spentMinutes } from '../src/lib/clockSpan.js'
import { nowProgress } from '../src/lib/occurrences.js'

let pass = 0, fail = 0
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', JSON.stringify(got), '\n        want', JSON.stringify(want)) }
}

console.log('\n— span between start and end —')
eq('same day', spanMinutes('09:00', '10:30'), 90)
eq('Wind down 11:00 PM to 12:10 AM', spanMinutes('23:00', '00:10'), 70)
eq('10 PM to 6 AM', spanMinutes('22:00', '06:00'), 480)
eq('same time is not a span', spanMinutes('23:00', '23:00'), null)
eq('missing end', spanMinutes('23:00', ''), null)
eq('seconds on the time are fine', spanMinutes('23:00:00', '00:10:00'), 70)

console.log('\n— end from start plus a length —')
eq('same day', addClockMinutes('09:00', 45), '09:45')
eq('11 PM plus 1h10 is 12:10 AM', addClockMinutes('23:00', 70), '00:10')
eq('11 PM plus 3h is 2 AM', addClockMinutes('23:00', 180), '02:00')
eq('no start', addClockMinutes('', 30), '')
eq('round trip', spanMinutes('23:00', addClockMinutes('23:00', 90)), 90)

console.log('\n— same-day only, and the next-day flag —')
eq('same-day diff refuses an earlier end', sameDayMinutes('23:00', '00:10'), null)
eq('same-day diff later end', sameDayMinutes('08:00', '09:00'), 60)
eq('ends next day', endsNextDay('23:00', '00:10'), true)
eq('ends same day', endsNextDay('09:00', '10:00'), false)

console.log('\n— progress while an overnight event is running —')
const realNow = Date.now
const at = (y, mo, d, h, mi) => { Date.now = () => new Date(y, mo, d, h, mi).getTime() }
// nowProgress reads new Date(); patch the constructor's no-arg form.
const RealDate = Date
function withNow(ms, fn) {
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [ms])) } static now() { return ms } }
  try { return fn() } finally { globalThis.Date = RealDate }
}
const t2350 = new RealDate(2026, 11, 10, 23, 30).getTime()
const t0005 = new RealDate(2026, 11, 11, 0, 5).getTime()
const t0015 = new RealDate(2026, 11, 11, 0, 15).getTime()
eq('11:30 PM, 40 min left', withNow(t2350, () => nowProgress('2026-12-10', '23:00', 70))?.remaining, 40)
eq('12:05 AM, 5 min left', withNow(t0005, () => nowProgress('2026-12-10', '23:00', 70))?.remaining, 5)
eq('12:15 AM, over', withNow(t0015, () => nowProgress('2026-12-10', '23:00', 70)), null)
Date.now = realNow

// End now with a length you picked: the start is worked out from it.
eq('30 minutes up to 9:10', startBefore('09:10', 30), { time:'08:40', dayBefore:false })
eq('exactly from midnight', startBefore('00:30', 30), { time:'00:00', dayBefore:false })
eq('from before midnight', startBefore('00:10', 30), { time:'23:40', dayBefore:true })
eq('no length, no start', startBefore('09:10', null), null)
eq('the day before the first', dayBefore('2027-01-01'), '2026-12-31')

// Finished later or sooner than planned: how long it really took.
eq('8:31 to 9:34, planned 59', spentMinutes(511, 574.25, 59), 63)
eq('done early', spentMinutes(511, 531, 59), 20)
eq('no length was set', spentMinutes(511, 551, null), 40)
eq('left running for hours', spentMinutes(511, 900, 10), null)
eq('finished before its start', spentMinutes(511, 505, 59), null)

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
