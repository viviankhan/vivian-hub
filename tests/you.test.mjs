// Bloom's profile of you (lib/you.js). Made-up records only.
import { energyOf, energyToSave } from '../src/lib/energy.js'
import { typeOf, youProfile, AXES, QUESTIONS } from '../src/lib/you.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const today = '2026-12-20', now = new Date(2026, 11, 20, 15).getTime()
const key = (i) => { const d = new Date(2026, 11, 20 - i, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const none = { of: 0, ahead: 0 }
const T = (o) => typeOf({ table: [], texts: [], planned: none, ...o })
const ax = (t, id) => t.axes.find(a => a.id === id)

ok('no records: every letter open, and one question', T({}).letters === '????' && !!T({}).question)
ok('two questions for each letter', AXES.every(a => QUESTIONS.filter(q => q.axis === a.id).length === 2))
{
  const t = T({ answers: { EI1: 'b' } })
  ok('an answer settles a letter and is shown as a clue', ax(t, 'EI').letter === 'I' && /You answered “Time by myself”/.test(ax(t, 'EI').clues[0].text))
  ok('one answer is a lean, not settled', ax(t, 'EI').sure === 'lean', ax(t, 'EI').sure)
  ok('both or skip counts for neither side, and is not asked again', ax(T({ answers: { EI1: 'c', EI2: 's' } }), 'EI').letter === '' && T({ answers: { EI1: 'c', EI2: 's' } }).question.axis !== 'EI')
  const split = T({ answers: { EI1: 'b', EI2: 'a', SN1: 'a', SN2: 'a', TF1: 'a', TF2: 'a', JP1: 'a', JP2: 'a' } })
  ok('two answers that disagree leave it open, and it stops asking', ax(split, 'EI').letter === '' && split.question === null)
}
{
  const table = Array.from({ length: 24 }, (_, i) => ({ date: key(i), people: i % 2, energy: i % 2 ? 2 : 3.5 }))
  ok('energy on days with people never sets a letter (ChatGPT, comms #47)', T({ table }).letters === '????' && !/energy/.test(JSON.stringify(ax(T({ table }), 'EI').clues)))
  const e = ax(T({ table: table.map(r => ({ ...r, people: r.date === key(0) || r.date === key(1) || r.date === key(2) ? 1 : 0 })), picks: { EI: 'E' } }), 'EI')
  ok('a pick wins, and the clues stay visible', e.letter === 'E' && e.clues.length > 0, JSON.stringify(e))
}
ok('what someone writes about at work does not make a type (ChatGPT, comms #45)', T({ texts: Array.from({ length: 20 }, () => ({ at: now, text: 'Analyzed the data and evidence for my goals, it makes sense' })), planned: { of: 40, ahead: 4 } }).letters === '????')
{ const t = T({ answers: { EI1: 'a', EI2: 'a' }, picks: { EI: 'open' } }); ok('a letter you left open stays open and isn’t asked about', ax(t, 'EI').letter === '' && ax(t, 'EI').sure === 'left open by you' && t.question?.axis !== 'EI') }
ok('opposite answers stay open, whatever else leans (ChatGPT, comms #50)', ax(T({ answers: { EI1: 'a', EI2: 'b' }, texts: Array.from({ length: 20 }, () => ({ at: now, text: 'need alone time' })), table: Array.from({ length: 24 }, (_, i) => ({ date: key(i), people: i < 3 ? 1 : 0 })) }), 'EI').letter === '')
ok('a few words are not enough to go on', ax(T({ texts: [{ at: now, text: 'I love this, sorry' }] }), 'TF').letter === '')
{ const t = T({ texts: [{ at: now, text: 'The character says "I am an ESTJ" in the dialogue.' }] })
  ok('a type found in writing is asked about, not believed', t.letters === '????' && t.mentioned === 'ESTJ' && T({ texts: [{ at: now, text: 'I am an ESTJ' }], answers: { stated: 'no' } }).mentioned === '') }
ok('someone else’s does not', T({ texts: [{ at: now, text: 'she is an ESTJ' }] }).letters === '????')
{
  const p = ax(T({ planned: { of: 40, ahead: 4 } }), 'JP'), j = ax(T({ planned: { of: 40, ahead: 38 } }), 'JP')
  ok('what gets put in Bloom early hints at J or P but never settles it', p.letter === '' && j.letter === '' && p.lean > 0 && j.lean < 0, JSON.stringify([p.lean, j.lean]))
}
{
  const table = Array.from({ length: 40 }, (_, i) => { const short = i % 3 === 0; return { date: key(39 - i), quiet: i === 39 || short ? 300 : 480, energy: i === 39 ? null : short ? 2 : 3.5, wake: 490, bed: 1430, done: 3 + (i % 5), moved: i % 4 ? 0 : 1, 'did:learning': 1, 'did:making': 0 } })
  const entries = table.flatMap(r => [{ date: r.date, title: 'Reading: chapter ' + r.date, people: [] }, { date: r.date, title: 'Car ride', people: [] }])
  const run = (o) => youProfile({ table, entries, today, now, ...o }), text = (r, id) => r.sections.find(s => s.id === id)?.lines.map(l => l.text).join('\n') || ''
  const r = run()
  ok('after a short night, today first, with what followed such nights', /^Your energy has tended to be lower after shorter .*Last night your phone was quiet for 5h\. On \d+ similar days you rated your energy tired on average, compared with between steady and lively/.test(text(r, 'capacity')), text(r, 'capacity'))
  ok('no such line after a usual night', !/last night/i.test(text(run({ table: [...table.slice(0, -1), { ...table[39], quiet: 480 }] }), 'capacity')))
  ok('when nights change nothing, it doesn’t claim they do', /quiet for 5h last night, shorter than usual\. I don’t yet know/.test(text(run({ table: table.map(x => ({ ...x, energy: x.energy && 3 })) }), 'capacity')))
  ok('habits in clock times', /first recorded phone activity is usually around 8:10 AM/.test(text(r, 'habits')), text(r, 'habits'))
  ok('rides are not something you go for', /Reading \(40\)/.test(text(r, 'likes')) && !/Car ride/.test(text(r, 'likes')))
  { const e = table.map((x, i) => ({ date: x.date, title: i % 2 ? 'Walk Prince' : 'Coffee with Ana', people: [i % 2 ? 'Prince' : 'Ana'] })), w = run({ entries: e })
    ok('a pet you walk is not company', /Ana \(20\)/.test(text(w, 'likes')) && !/Named most[^\n]*Prince/.test(text(w, 'likes')) && /on 20 of 40 days/.test(JSON.stringify(w.type)), text(w, 'likes')) }
  ok('twenty nights the same length are not short nights', !/last night/i.test(text(run({ table: table.map(x => ({ ...x, quiet: 480 })) }), 'capacity')))
  { const e = table.map((x, i) => ({ date: x.date, title: i % 2 ? 'Walk with Ana' : 'Coffee with Ana', people: ['Ana'] }))
    ok('nor someone you walk to school', /Named most in what you do: Ana/.test(text(run({ entries: e.map(x => ({ ...x, title: 'Walk Ana to school' })) }), 'likes')))
    ok('someone you walk with is not a pet', /Named most in what you do: Ana \(40\)/.test(text(run({ entries: e }), 'likes'))) }
  ok('quiet phone is never called sleep', /not a measure of how long you slept/.test(r.sections.find(s => s.id === 'body').lines[0].basis))
  ok('every line says what it rests on, and ids are unique', r.sections.every(s => s.lines.every(l => l.basis && l.id)) && new Set(r.sections.flatMap(s => s.lines.map(l => l.id))).size === r.sections.flatMap(s => s.lines).length)
}
ok('an untouched energy slider is not an answer; a chosen 3 is', energyOf({ energy: 3 }) === null && energyOf({ energy: 3, energyPicked: true }) === 3 && energyOf({ energy: 2.1 }) === 2.1 && !('energy' in energyToSave(null)))
ok('nothing recorded: no sections, no crash', youProfile({ today, now }).sections.length === 0)
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
