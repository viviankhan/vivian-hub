// "How did your exam go?", asked now and then until there's an answer (src/lib/followUp.js).
import { dueOn, isBig, nextFollowUp } from '../src/lib/followUp.js'
let bad = 0, n = 0; const ok = (name, c, got) => { n++; if (!c) { bad++; console.log('  FAIL', name, got ?? '') } }
const at = (d, h = 9) => Date.parse(`2026-12-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00`), D = (d) => `2026-12-${String(d).padStart(2, '0')}`
const exam = { id: 'c1', date: D(14), title: 'Qualifying exam', end: at(14, 12) }, ask = (o) => nextFollowUp({ events: [exam], now: at(14, 18), ...o })
for (const t of ['Qualifying exam', 'MCAT', 'Job interview', 'Thesis defense', 'Chem midterm', 'Lab meeting presentation']) ok(`${t} has a result`, isBig(t))
for (const t of ['Study for exam', 'Practice exam', 'Eye exam', 'Prep interview slides', 'Blood test', 'Schedule MCAT', 'Climbing', 'Talk to Mara', 'MCAT Anki']) ok(`${t} doesn’t`, !isBig(t))
ok('asked once it’s over', ask()?.title === 'Qualifying exam' && ask()?.id === 'c1'); ok('not before it’s over', !ask({ now: at(14, 11) })); ok('not when it was called off', !ask({ events: [{ ...exam, off: true }] }))
const note = (x) => ({ notes: { [`${D(14)}_c1`]: x } })
ok('its own note is the answer', !ask(note({ text: 'It was fine.' })) && !ask(note({ mood: 4 })) && !ask(note({ notDone: true })) && ask(note({ photos: [1] })))
ok('so is saying so anywhere you write', !ask({ texts: [{ date: D(14), text: 'Tired. The exam went better than I thought' }] }))
ok('but not about something else', ask({ texts: [{ date: D(14), text: 'The exam was long. Dinner went well.' }, { date: D(14), text: 'Next exam is over in May, worried' }, { date: D(12), text: 'My last exam went badly' }] }))
{ // Opened every day: which days does it ask on?
  const asked = {}, days = []
  for (let d = 14; d <= 31; d++) { const f = ask({ asked, now: at(d, 18) }); if (f) { days.push(d); asked[f.key] = { seen: [...(asked[f.key]?.seen || []), D(d)] } } }
  ok('now and then, further apart each time', days.join() === '14,15,17,21,28', days)
  const k = 'went:2026-12-14_qualifying exam'
  ok('and it goes on past three weeks until it’s answered', nextFollowUp({ events: [{ ...exam, date: '2026-11-10', end: at(1) }], asked: { 'went:2026-11-10_qualifying exam': { seen: ['2026-11-10', D(1)] } }, now: at(14) }) != null)
  ok('answered or told not to, it stops', !ask({ asked: { [k]: { answered: D(15) } }, now: at(20) }) && !ask({ asked: { [k]: { never: D(15) } }, now: at(20) }))
  ok('Not now is for today', !dueOn({ seen: [D(14)], later: D(14) }, D(14)) && dueOn({ seen: [D(14)], later: D(14) }, D(15))) }
{ const w = [{ date: D(10), text: 'Worried about the qualifying exam again.' }, { date: D(12), text: 'My qualifying exam is so soon' }], q = nextFollowUp({ texts: w, now: at(15) })
  ok('one only written about is asked about too', q?.from === 'wrote' && q.title === 'qualifying exam' && q.date === D(12), q)
  ok('not from one mention, nor the day you wrote it', !nextFollowUp({ texts: w.slice(1), now: at(15) }) && !nextFollowUp({ texts: w, now: at(12, 20) }))
  ok('not when it’s still ahead on the calendar', !nextFollowUp({ texts: w, events: [{ ...exam, date: D(20), end: at(20) }], now: at(15) }))
  ok('not when you’ve said how it went', !nextFollowUp({ texts: [...w, { date: D(14), text: 'Passed my qualifying exam!' }], now: at(15) }))
  ok('It hasn’t happened waits a week', !nextFollowUp({ texts: w, asked: { 'went:wrote_qualifying exam': { notYet: D(15), seen: [] } }, now: at(18) }) && nextFollowUp({ texts: w, asked: { 'went:wrote_qualifying exam': { notYet: D(15), seen: [] } }, now: at(23) }))
  ok('“the exam” alone isn’t enough to name', !nextFollowUp({ texts: w.map(t => ({ ...t, text: 'the exam is on my mind' })), now: at(15) })) }
ok('one at a time, the latest', nextFollowUp({ events: [exam, { id: 'c2', date: D(15), title: 'Interview', end: at(15, 10) }], now: at(16) })?.title === 'Interview')
ok('an old one isn’t dug up', !ask({ now: Date.parse('2027-01-20T12:00:00') }))
console.log(`${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0)
