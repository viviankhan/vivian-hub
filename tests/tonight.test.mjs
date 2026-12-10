// What is left tonight before bed, and how long it takes (src/lib/tonight.js).
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const { careLengths, tonightLeft, listWords, minsWords } = await import(resolve(REPO, 'src/lib/tonight.js'))
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
const MIN = 60000

console.log('\n— how long the routine takes —')
const showers = [12, 18, 25].map((mins, i) => ({ title: 'Shower', done: true, startMs: at(i + 1, 22), endMs: at(i + 1, 22) + mins * MIN }))
eq('a guess with nothing to learn from', careLengths({}).shower, { mins: 20, from: 'guess', n: 0 })
eq('learned from 3 timed showers (the middle one)', careLengths({ history: showers }).shower, { mins: 18, from: 'learned', n: 3 })
eq('2 are not enough', careLengths({ history: showers.slice(0, 2) }).shower.from, 'guess')
eq('undone ones and other names don’t count', careLengths({ history: [...showers.slice(0, 2), { ...showers[2], done: false }, { ...showers[2], title: 'Shower curtain shopping' }] }).shower.from, 'guess')
eq('what you set wins', careLengths({ history: showers, set: { shower: 30 } }).shower, { mins: 30, from: 'set', n: 0 })

console.log('\n— what is left tonight —')
const now = at(9, 22, 30), bedMs = at(10, 0, 5)
const lengths = careLengths({})
const rows = [
  { id: 'mcat', kind: 'commitment', title: 'MCAT study', startMs: at(9, 22, 0), endMs: at(9, 23, 30), done: false },
  { id: 'gym', title: 'Gym', startMs: at(9, 18), endMs: at(9, 19), done: false },
  { id: 'sh', title: 'Shower', startMs: at(9, 21), endMs: at(9, 21, 20), done: false },
  { id: 'blk', title: 'Evening', block: true, startMs: at(9, 20), endMs: at(10, 0), done: false },
  { id: 'zz', title: 'Sleep', startMs: at(10, 0, 5), endMs: at(10, 8, 35), done: false },
  { id: 'cof', title: 'Coffee with Jillian', startMs: at(10, 9), endMs: at(10, 10), done: false },
]
const left = tonightLeft({ now, bedMs, rows, items: ['shower', 'teeth', 'face', 'dinner'], record: { face: { done: true } }, lengths })
eq('routine not done yet, in order (dinner is earlier in the evening)', left.care.map(c => [c.title, c.mins]), [['Shower', 20], ['Brush teeth', 5]])
eq('tasks still planned tonight, what is left of them', left.tasks.map(t => [t.title, t.mins]), [['MCAT study', 60]])
eq('the time they need', left.needMins, 85)
eq('and what that leaves before bed', left.freeMins, 95 - 85)
eq('the reminder comes when it runs short, 15 min early', left.startMs, bedMs - (85 + 15) * MIN)
eq('a ticked Shower task counts as showered', tonightLeft({ now, bedMs, rows: rows.map(r => r.id === 'sh' ? { ...r, done: true } : r), items: ['shower'], lengths }).care, [])
eq('never more than 6 hours early', tonightLeft({ now, bedMs, rows: [{ id: 'x', title: 'Thesis', startMs: now, endMs: bedMs, done: false }, { id: 'y', title: 'Lab', startMs: now, endMs: bedMs, done: false }, { id: 'z', title: 'Reading', startMs: now, endMs: bedMs, done: false }, { id: 'w', title: 'Notes', startMs: now, endMs: bedMs, done: false }, { id: 'v', title: 'Email', startMs: now, endMs: bedMs, done: false }], items: [], lengths }).startMs, bedMs - 6 * 3600000)

eq('teeth brushed this morning is not tonight’s', tonightLeft({ now, bedMs, rows: [{ id: 'm', title: 'Brush teeth', startMs: at(9, 8), endMs: at(9, 8, 5), done: true }], items: ['teeth'], lengths }).care.map(c => c.title), ['Brush teeth'])
eq('brushed at 10 PM is', tonightLeft({ now, bedMs, rows: [{ id: 'e', title: 'Brush teeth', startMs: at(9, 22), endMs: at(9, 22, 5), done: true }], items: ['teeth'], lengths }).care, [])
eq('meds confirmed in the dose check are not still to do', tonightLeft({ now, bedMs, rows: [], items: ['meds', 'teeth'], lengths, medsDone: true }).care.map(c => c.title), ['Brush teeth'])
eq('an open evening dose still is', tonightLeft({ now, bedMs, rows: [], items: ['meds'], lengths, medsDone: false }).care.map(c => c.title), ['Meds'])
eq('a task ticked ahead by the clock is still to do', tonightLeft({ now, bedMs, rows: [{ ...rows[0], done: true, assumed: true }], items: [], lengths }).tasks.map(t => t.title), ['MCAT study'])

{
  // Codex: Dinner and Workout are tracked, but not part of the bedtime routine, so scheduled ones are tasks.
  const n9 = at(9, 21), b11 = at(9, 23)
  const r = tonightLeft({ now: n9, bedMs: b11, items: ['dinner', 'workout', 'shower'], lengths, rows: [
    { id: 'd', title: 'Dinner', startMs: at(9, 21, 15), endMs: at(9, 21, 45), done: false },
    { id: 'g', title: 'Gym', startMs: at(9, 22), endMs: at(9, 22, 45), done: false },
  ] })
  eq('a scheduled Dinner and Workout count as tonight’s tasks', r.tasks.map(t => [t.title, t.mins]), [['Dinner', 30], ['Gym', 45]])
  eq('and take their time', r.freeMins, 120 - 75 - 20)
  const two = tonightLeft({ now: n9, bedMs: b11, items: ['shower'], lengths, rows: [
    { id: 's1', title: 'Shower', startMs: at(9, 21, 30), endMs: at(9, 21, 50), done: false },
    { id: 's2', title: 'Shower', startMs: at(9, 22, 30), endMs: at(9, 22, 45), done: false },
  ] })
  eq('a second Shower is not dropped', [two.care.map(c => c.row?.id), two.tasks.map(t => t.id)], [['s1'], ['s2']])
  const doneThen = tonightLeft({ now: n9, bedMs: b11, items: ['shower'], lengths, rows: [
    { id: 's1', title: 'Shower', startMs: at(9, 19), endMs: at(9, 19, 20), done: true },
    { id: 's2', title: 'Shower', startMs: at(9, 22), endMs: at(9, 22, 20), done: false },
  ] })
  eq('a 7 PM Shower done: the 10 PM one still counts', [doneThen.care, doneThen.tasks.map(t => t.id), doneThen.freeMins], [[], ['s2'], 100])
  eq('a Shower ticked in the routine is not counted again', tonightLeft({ now: n9, bedMs: b11, items: ['shower'], record: { shower: { done: true } }, lengths, rows: [
    { id: 's1', title: 'Shower', startMs: at(9, 21, 30), endMs: at(9, 21, 50), done: false }] }).tasks, [])
}
const mid = at(10, 0), bed30 = at(10, 0, 30)
const late = tonightLeft({ now: mid, bedMs: bed30, rows: [{ id: 'l', title: 'Grant draft', startMs: at(10, 0, 20), endMs: at(10, 1, 20), done: false }], items: [], lengths })
eq('a task running past bed counts in full, and shows the overrun', [late.tasks[0].mins, late.tasks[0].pastBed, late.freeMins], [60, 50, -30])
eq('routine not tracked: a “Brush teeth” task is a task', tonightLeft({ now, bedMs, rows: [{ id: 'bt', title: 'Brush teeth', startMs: at(9, 23, 30), endMs: at(9, 23, 40), done: false }], items: [], lengths }).tasks.map(t => [t.title, t.mins]), [['Brush teeth', 10]])
const sched = tonightLeft({ now, bedMs, rows: [{ id: 'bt', title: 'Brush teeth', startMs: at(9, 23, 30), endMs: at(9, 23, 40), done: false }], items: ['teeth'], lengths })
eq('tracked: one Brush teeth, with the scheduled length', [sched.care.map(c => [c.title, c.mins]), sched.tasks.length], [[['Brush teeth', 10]], 0])

// Codex: a task that only mentions sleep is still a task; a Sleep task isn't.
const physio = tonightLeft({ now: at(9, 21), bedMs: at(9, 23), items: [], lengths, rows: [
  { id: 'rp', title: 'Review sleep physiology', startMs: at(9, 21, 30), endMs: at(9, 22, 30), done: false },
  { id: 'sl', title: 'Sleep', startMs: at(9, 22, 45), endMs: at(10, 7), done: false },
  { id: 'bt', title: 'Bedtime', startMs: at(9, 22, 50), endMs: at(9, 23), done: false },
  { id: 'nap', title: 'Nap', cat: 'sleep', startMs: at(9, 21), endMs: at(9, 21, 20), done: false }] })
eq('“Review sleep physiology” counts; Sleep, Bedtime and the Sleep category don’t', [physio.tasks.map(t => t.id), physio.freeMins], [['rp'], 60])

console.log('\n— words —')
eq('two', listWords(['Shower', 'MCAT study']), 'Shower and MCAT study')
eq('three', listWords(['Shower', 'Teeth', 'MCAT study']), 'Shower, Teeth and MCAT study')
eq('minutes', [minsWords(20), minsWords(60), minsWords(75)], ['20 min', '1h', '1h 15m'])

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
