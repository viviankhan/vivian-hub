// The quotes at goodnight (src/lib/blobSays.js).
import * as B from '../src/lib/blobSays.js'
let pass = 0, fail = 0
const eq = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n    got ${JSON.stringify(a)}\n    want ${JSON.stringify(b)}`) }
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
