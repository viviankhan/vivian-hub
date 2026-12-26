// The campfire in sleep mode (src/lib/camp.js): the season and weather around it.
import { campNow, seasonAt } from '../src/lib/camp.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const on = (m) => new Date(2026, m - 1, 15, 23).getTime(), camp = (m, weather, x) => campNow({ now: on(m), weather, ...x })
ok('each month has its season', [12, 1, 2, 3, 5, 6, 8, 9, 11].map(m => seasonAt(on(m))).join() === 'winter,winter,winter,spring,spring,summer,summer,fall,fall')
ok('the other way round in the south', [1, 4, 7, 10].map(m => seasonAt(on(m), -33)).join() === 'summer,fall,winter,spring')
ok('rain lowers the fire, and a storm more', camp(4, { kind: 'clear' }).fire === 1 && camp(4, { kind: 'rain' }).fire === .6 && camp(4, { kind: 'storm' }).fire === .3)
ok('snow comes down as snow, not rain', camp(1, { kind: 'snow' }).snowing > 0 && camp(1, { kind: 'snow' }).rain === 0)
ok('what’s on the ground is what really fell', camp(1, null, { ground: { snow: .4, water: 0, flowers: 0 } }).snow === .4 && camp(1, null).snow === 0)
ok('leaves fall only in fall', camp(10, null).leaves > 0 && camp(7, null).leaves === 0)
ok('fireflies on a warm dry summer night only', camp(7, { kind: 'clear', temp: 22 }).fireflies === 1 && camp(7, { kind: 'rain', temp: 22 }).fireflies === 0 && camp(7, { kind: 'clear', temp: 9 }).fireflies === 0 && camp(1, { kind: 'clear', temp: 22 }).fireflies === 0)
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
