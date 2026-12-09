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
const seen = []
for (let i = 0; i < B.QUOTES.length; i++) seen.push(B.pickQuote({ seen, rand: () => 0 }).id)
eq('a new one every time, until every one has been said', new Set(seen).size, B.QUOTES.length)
eq('then they come round again, never the last one twice', B.pickQuote({ seen, rand: () => 0 }).id !== seen[seen.length - 1], true)
eq('fitted to the day: studying gets Woolf', B.pickQuote({ signals: B.daySignals({ done: ['MCAT practice'], hour: 15 }), rand: () => 0 }).id, 'woolf-mind')
eq('a lot still open gets the one about giving it up', B.pickQuote({ signals: B.daySignals({ open: ['Laundry', 'Dishes'], hour: 15 }), rand: () => 0 }).id, 'morrison-fly')
eq('an empty day gets the open question', B.pickQuote({ signals: B.daySignals({ hour: 9 }), rand: () => 0 }).id, 'oliver-summer')
eq('but not the same one twice in a row', B.pickQuote({ signals: B.daySignals({ done: ['MCAT practice'], hour: 15 }), seen: ['woolf-mind'], rand: () => 0 }).id !== 'woolf-mind', true)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
