// "How did your exam go?", asked when there's an opening for it (src/lib/followUp.js).
import { isBig, nextFollowUp } from '../src/lib/followUp.js'
let bad = 0, n = 0; const ok = (name, c, got) => { n++; if (!c) { bad++; console.log('  FAIL', name, got ?? '') } }
const at = (d, h = 9, m = 0) => new Date(2026, 11, d, h, m).getTime(), D = (d) => `2026-12-${String(d).padStart(2, '0')}`, W = (d, text, h = 20) => ({ date: D(d), at: at(d, h), text }), C = (d, h, mood = 3) => ({ ts: new Date(at(d, h)).toISOString(), mood })
const exam = { id: 'c1', date: D(14), title: 'Qualifying exam', end: at(14, 12) }, K = 'went:2026-12-14_qualifying exam', ask = (o) => nextFollowUp({ events: [exam], now: at(14, 18), ...o })
for (const t of ['Qualifying exam', 'MCAT', 'Job interview', 'Thesis defense', 'Chem midterm', 'Lab meeting presentation']) ok(`${t} has a result`, isBig(t))
for (const t of ['Study for exam', 'Practice exam', 'Eye exam', 'Prep interview slides', 'Blood test', 'Schedule MCAT', 'Climbing', 'Talk to Mara', 'MCAT Anki']) ok(`${t} doesn’t`, !isBig(t))
for (const t of ['Dinner + MCAT dinner quiz', 'MCAT dinner quiz: Covalent bonds', 'MCAT night walk', 'MCAT lunch reading', 'MCAT biochem', 'Fanfic and MCAT']) ok(`${t} is studying`, !isBig(t))
for (const t of ['Take the MCAT', 'MCAT exam', 'MCAT at the test center', 'MCAT 8am', 'Chem quiz']) ok(`${t} is the real thing`, isBig(t))
{ const quiz = (d) => ({ id: 'q' + d, date: D(d), title: 'Chem quiz', end: at(d, 12) }), q = (o) => nextFollowUp({ now: at(14, 18), ...o }), mc = [W(2, 'Started preparing for the MCAT'), W(8, 'The MCAT is not going as well as I hoped'), W(12, 'Thinking about the MCAT')]
  ok('a quiz is asked about while it’s fresh, never later', q({ events: [quiz(12)], checkins: [C(14, 18, 4)], now: at(14, 18, 10) }) && !q({ events: [quiz(11)], asked: { 'went:2026-12-11_chem quiz': { at: at(11, 18), asks: 1 } }, texts: [W(14, 'That quiz', 18)], now: at(14, 18, 10) }))
  ok('old words aren’t shown with it', q({ events: [quiz(14)], texts: [W(2, 'That quiz is hard')] })?.quote === null)
  ok('one that repeats is a habit', q({ events: [quiz(14)] }) && !q({ events: [quiz(14)], repeats: ['Chem quiz'] }) && !q({ events: [quiz(14), quiz(7), quiz(1)] }))
  ok('the MCAT isn’t asked about until you say you took it', !q({ texts: mc, checkins: [C(14, 18, 4)], now: at(14, 18, 10) }) && q({ texts: [...mc, W(13, 'Took the MCAT today')], checkins: [C(14, 18, 4)], now: at(14, 18, 10) })?.title === 'mcat')
  ok('nor a dinner quiz you wrote about', !q({ texts: [W(11, 'Did the dinner quiz'), W(12, 'My dinner quiz was long')], checkins: [C(14, 18, 4)], now: at(14, 18, 10) })) }
// What: anything one-off you wrote about before it came.
const show = { id: 'c3', date: D(14), title: 'Pottery showcase', end: at(14, 16) }
ok('something you were nervous about counts', nextFollowUp({ events: [show], texts: [W(12, 'So nervous for the pottery showcase')], now: at(14, 19) })?.id === 'c3')
ok('something you never mentioned doesn’t', !nextFollowUp({ events: [show], now: at(14, 19) }) && !nextFollowUp({ events: [show], texts: [W(12, 'Bought clay for pottery')], now: at(14, 19) }))
ok('a small one is asked that day or the next, then dropped', nextFollowUp({ events: [show], texts: [W(12, 'So nervous for the pottery showcase')], now: at(15, 18) })?.id === 'c3' && !nextFollowUp({ events: [show], texts: [W(12, 'So nervous for the pottery showcase')], now: at(16, 18), checkins: [C(16, 18, 4)] }))
{ const dev = { id: 'd', date: D(14), title: 'Bloom dev', end: at(14, 16) }, hope = [W(13, 'I hope Bloom goes well, excited')], q = (o) => nextFollowUp({ events: [dev], texts: hope, now: at(14, 18), ...o })
  ok('something you do regularly isn’t asked about', q() && !q({ repeats: ['Bloom dev'] }) && !q({ events: [dev, { ...dev, id: 'e', date: D(9), title: 'Bloom development', end: at(9) }] }) && !q({ texts: [...hope, W(5, 'Bloom'), W(7, 'bloom again'), W(9, 'Worked on Bloom')] }))
  ok('writing about it isn’t enough', !q({ texts: [W(10, 'Bloom development and MCAT study is not going as well as I hoped.'), W(12, 'Bloom today')] })) }
// The answer, if it's already somewhere.
const note = (x) => ({ notes: { [`${D(14)}_c1`]: x } })
ok('a score in its own note is the answer; “it was fine” isn’t one', !ask(note({ score: '82' })) && !ask(note({ text: 'Got an 82%' })) && !ask(note({ text: 'Passed!' })) && !ask(note({ notDone: true })) && ask(note({ text: 'It was fine.', mood: 4 })))
const talk = { id: 'c1', date: D(14), title: 'Lab presentation', end: at(14, 12) }; ok('something with no score only needs how it went', !nextFollowUp({ events: [talk], now: at(14, 18), ...note({ text: 'It was fine.' }) }) && nextFollowUp({ events: [talk], now: at(14, 18) }))
ok('so is saying so anywhere you write', !ask({ texts: [W(14, 'Tired. I scored better on the exam than I thought', 17)] }))
ok('but not about something else', ask({ texts: [W(14, 'The exam was long. Dinner went well.', 17), W(12, 'My last exam went badly')] }))
// When: an opening.
ok('that evening, when you’re free', ask()?.title === 'Qualifying exam'); ok('not before it’s over, or when it was called off', !ask({ now: at(14, 11) }) && !ask({ events: [{ ...exam, off: true }] }))
ok('not in the middle of something', !ask({ plan: [{ s: at(14, 17, 30), e: at(14, 19) }] })); ok('nor late at night, nor early', !ask({ now: at(14, 23, 30) }) && !ask({ now: at(15, 6) }))
ok('nor just after a rough mood', !ask({ now: at(14, 18, 20), checkins: [C(14, 18, 1)] }))
const once = { asked: { [K]: { at: at(14, 18), asks: 1 } } }
ok('it stays up a while, then goes for the day', ask({ ...once, now: at(14, 18, 40) }) && !ask({ ...once, now: at(14, 19, 10) }))
ok('unanswered, being free isn’t enough', [15, 16, 17, 18, 20, 25].every(d => !ask({ ...once, now: at(d, 18) })))
ok('a check-in is an opening', ask({ ...once, now: at(17, 18, 10), checkins: [C(17, 18, 4)] }))
const twice = { asked: { [K]: { at: at(17, 18), asks: 3 } } }
ok('asked more, a check-in alone isn’t', !ask({ ...twice, now: at(20, 18, 10), checkins: [C(20, 18, 4)] }))
ok('bringing it up is, however often it was asked', ask({ ...twice, now: at(27, 20, 10), texts: [W(27, 'Thinking about the exam again')] })?.id === 'c1')
ok('answered, it stops', ['answered'].every(k => !ask({ asked: { [K]: { [k]: 1 } }, now: at(17, 18, 10), checkins: [C(17, 18, 4)] })))
ok('closed, it never comes back, and nothing takes its place that day', [14, 17, 27].every(d => !ask({ asked: { [K]: { closed: at(14, 18) } }, now: at(d, 18, 10), checkins: [C(d, 18, 4)] })) && !nextFollowUp({ events: [exam, { id: 'c2', date: D(14), title: 'Interview', end: at(14, 10) }], asked: { [K]: { closed: at(14, 18) } }, now: at(14, 18, 10) }))
ok('it starts from what you wrote', ask({ texts: [W(12, 'Lab was fine. Worried about the qualifying exam.')] })?.quote?.text === 'Worried about the qualifying exam.' && ask()?.quote === null)
{ const w = [W(10, 'Worried about the qualifying exam again.'), W(12, 'My qualifying exam is so soon')], C1 = { checkins: [C(15, 18, 4)], now: at(15, 18, 10) }, q = nextFollowUp({ texts: w, ...C1 }), k = 'went:wrote_qualifying exam'
  ok('one only written about is asked about too', q?.from === 'wrote' && q.title === 'qualifying exam' && q.date === D(12), q)
  ok('not from one mention, nor the day you wrote it', !nextFollowUp({ texts: w.slice(1), ...C1 }) && !nextFollowUp({ texts: w, now: at(12, 20, 5) }))
  ok('not when it’s still ahead on the calendar', !nextFollowUp({ texts: w, events: [{ ...exam, date: D(20), end: at(20) }], ...C1 }))
  ok('not when you’ve said how it went', !nextFollowUp({ texts: [...w, W(14, 'Passed my qualifying exam!')], ...C1 }))
  ok('“the exam” alone isn’t enough to name', !nextFollowUp({ texts: w.map(t => ({ ...t, text: 'the exam is on my mind' })), ...C1 })) }
ok('one at a time, the latest', nextFollowUp({ events: [exam, { id: 'c2', date: D(15), title: 'Interview', end: at(15, 10) }], now: at(15, 18) })?.title === 'Interview')
ok('an old one isn’t dug up', !ask({ now: new Date(2027, 0, 20, 12).getTime() }))
console.log(`${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0)
