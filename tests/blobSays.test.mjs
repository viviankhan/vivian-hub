// What the blob says about today, and the quotes (src/lib/blobSays.js).
import * as B from '../src/lib/blobSays.js'
let pass = 0, fail = 0
const eq = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n    got ${JSON.stringify(a)}\n    want ${JSON.stringify(b)}`) }
const fmt = (ms) => new Date(ms).toTimeString().slice(0, 5)
const t = (h, m = 0) => new Date(2026, 11, 9, h, m).getTime()

eq('what is on, done and open, by name', B.dayFacts({ fmt, current: { title: 'Lab', endMs: t(15) }, done: ['MCAT practice'], open: ['Laundry'] }),
  ['Now: Lab, until 15:00.', 'Done today: MCAT practice.', 'Still open: Laundry.'])
eq('what is next, when there is room', B.dayFacts({ fmt, done: ['Gym', 'Read', 'Dishes', 'Call'], next: { title: 'Dinner', startMs: t(19, 30) } }),
  ['Done today: Gym, Read and 2 more.', 'Next: Dinner at 19:30.'])
eq('what you logged, when there is room', B.dayFacts({ fmt, effects: ['Tired'] }), ['Logged right now: Tired.'])
eq('an empty timeline says so, and nothing more', B.dayFacts({}), ['Nothing on today’s timeline yet.'])
eq('never more than three lines', B.dayFacts({ fmt, current: { title: 'A', endMs: t(9) }, done: ['B'], open: ['C'], next: { title: 'D', startMs: t(10) }, effects: ['E'] }).length, 3)
eq('every quote has words, who and where', B.QUOTES.every(q => q.text && q.who && q.where), true)
eq('one quote all day', B.quoteFor('2026-12-09') === B.quoteFor('2026-12-09'), true)
eq('the next day another', B.quoteFor('2026-12-09') !== B.quoteFor('2026-12-10'), true)
eq('goodnight is not the blob’s quote on the same day', B.quoteFor('2026-12-09') !== B.quoteFor('2026-12-09', 1), true)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
