// The two offers (lib/moments.js). Made-up records.
import { shorterFirst, earlierHelps, earlierTry, chance } from '../src/lib/moments.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : JSON.stringify(x)) }
const H = 3600000, at = Date.parse('2026-12-15T14:00:00'), next = { id: 'a', name: 'Write report', mins: 870, dur: 90, can: true }
const low = [{ at: at - H, energy: 2 }], go = (o) => shorterFirst({ next, checkins: low, now: 840, at, ...o })
ok('low energy logged, a long one next: offered at 25 minutes', go({})?.to === 25)
ok('a newer check-in with more energy answers it', !go({ checkins: [...low, { at: at - 60000, energy: 4 }] }))
ok('a check-in with no energy on it doesn’t', !!go({ checkins: [...low, { at: at - 60000, energy: null }] }))
ok('nothing logged, or hours ago: silence', !go({ checkins: [] }) && !go({ checkins: [{ at: at - 5 * H, energy: 1 }] }))
ok('not for a short one, a fixed one, or one far off', !go({ next: { ...next, dur: 45 } }) && !go({ next: { ...next, can: false } }) && !go({ next: { ...next, mins: 1000 } }))
ok('ask later waits an hour', !go({ later: at - H / 2 }) && !!go({ later: at - 2 * H }))

const day = (i) => new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10)
const log = (n, f) => Array.from({ length: n }, (_, i) => ({ name: 'Run', date: day(i), ...f(i) }))
const clear = log(20, i => (i % 2 ? { mins: 1080, done: i % 10 === 1 } : { mins: 600, done: i % 10 !== 0 }))
const tomorrow = [{ id: 'r', name: 'run', mins: 1080, dur: 30, can: true, oneOff: true }], today = '2026-12-15'
const f = earlierTry({ past: clear, tomorrow, today })
ok('chance matches a table worked by hand (3 of 3 against 0 of 3 is 1 in 20)', Math.abs(chance(3, 3, 0, 3) - 0.05) < 1e-9)
ok('a clear, steady difference is offered with its counts', f?.to === 600 && f.early.done === 8 && f.early.of === 10 && f.late.done === 2 && f.late.of === 10, f)
ok('6 of 8 against 2 of 7 is not enough by itself', !earlierHelps(log(15, i => (i < 8 ? { mins: 600, done: i < 6 } : { mins: 1080, done: i < 10 }))))
ok('one that held only at first isn’t', !earlierHelps(log(24, i => ({ mins: i % 2 ? 1080 : 600, done: i < 12 ? i % 2 === 0 : i % 4 < 2 }))))
ok('nor one that never varied', !earlierHelps(log(20, i => ({ mins: 600, done: i % 2 === 0 }))))
ok('not when that time is taken tomorrow, or it can’t move', !earlierTry({ past: clear, today, tomorrow: [...tomorrow, { id: 'x', name: 'Class', mins: 590, dur: 60 }] }) && !earlierTry({ past: clear, today, tomorrow: [{ ...tomorrow[0], can: false }] }))
ok('not inside a block it isn’t part of, like Work (ChatGPT, comms #56)', !earlierTry({ past: clear, today, tomorrow: [...tomorrow, { id: 'w', name: 'Work', mins: 540, dur: 480, block: true }] }))
ok('nor without time to get there', !earlierTry({ past: clear, today, tomorrow: [{ ...tomorrow[0], place: { key: 'a', lat: 44, lng: -92 } }, { id: 'x', name: 'Lab', mins: 540, dur: 60, place: { key: 'b', lat: 45.4229, lng: -92 } }] }))
ok('the older and newer days are counted apart', f.first.early.of + f.then.early.of === 10 && f.first.late.done + f.then.late.done === 2)
ok('the bar rises with how many names were tried', !!earlierHelps(clear, { tried: 4 }) && !earlierHelps(clear, { tried: 5 }))
ok('a day with two of them is left out', !earlierHelps([...clear, ...clear]))
ok('left alone three evenings: quiet for two weeks', !earlierTry({ past: clear, today, tomorrow, tries: { run: { offered: ['2026-12-12', '2026-12-13', '2026-12-14'] } } }))
ok('“Not a pattern” is final', !earlierTry({ past: clear, today, tomorrow, tries: { run: { no: true } } }))
ok('a try that didn’t work rests two weeks; one that did can come back', !earlierTry({ past: clear, today, tomorrow, tries: { run: { date: '2026-12-10', how: 'unknown' } } }) && earlierTry({ past: clear, today, tomorrow, tries: { run: { date: '2026-12-10', how: 'done' } } })?.last)
// Fair coins: how often is something found where there's nothing?
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
let found = 0; for (let k = 0; k < 2000; k++) if (earlierHelps(log(24, () => ({ mins: rnd() < .5 ? 600 : 1080, done: rnd() < .5 })))) found++
ok('coin flips are called a pattern under 4% of the time', found / 2000 < 0.04, found / 2000)
console.log(`   (coin flips: ${(found / 20).toFixed(1)}%)\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
