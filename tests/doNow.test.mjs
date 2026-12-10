// Do this now (src/lib/doNow.js): one thing at a time, from today's timed tasks.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const D = await import(resolve(REPO, 'src/lib/doNow.js'))
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const M = 60000
const at = (h, m = 0) => h * 60 + m

// A morning like Dec 10: Rise and Shine 7:00 with its checklist, the walk at
// 7:30, a review pack at 7:50 that overlaps the walk, breakfast at 8:00, coffee
// (fixed) at 9:00.
const steps = (...t) => t.map((text, i) => ({ id: 's' + i, text, done: false }))
const day = () => [
  { key: 'rise', title: 'Rise and Shine', start: at(7), dur: 30, steps: steps('Drink water', 'Brush teeth', 'Wash face', 'Deodorant applied', 'Get dressed') },
  { key: 'walk', title: 'Walk Prince', start: at(7, 30), dur: 30, steps: [] },
  { key: 'pack', title: 'Read the review pack', start: at(7, 50), dur: 30, steps: [] },
  { key: 'bfast', title: 'Breakfast', start: at(8), dur: 20, steps: [] },
  { key: 'coffee', title: 'Coffee with Ann', start: at(9), dur: 60, steps: [], fixed: true },
]

console.log('\n— the order —')
eq('by start time; same start, the longer first', D.dayLine([{ key: 'b', start: 60, dur: 10 }, { key: 'a', start: 60, dur: 30 }, { key: 'c', start: 0, dur: 5 }]).map(x => x.key), ['c', 'a', 'b'])
eq('done and untimed tasks are left out', D.dayLine([{ key: 'a', start: 1, done: true }, { key: 'b', start: null }, { key: 'c', start: 2 }]).map(x => x.key), ['c'])

console.log('\n— what to do —')
let r = D.whatNow(day(), at(6, 40))
eq('before the first task: wait for it', [r.mode, r.upcoming.key], ['wait', 'rise'])
r = D.whatNow(day(), at(7, 2))
eq('7:02: the first step of Rise and Shine', [r.mode, r.item.key, r.step.text, r.stepIndex, r.stepCount], ['do', 'rise', 'Drink water', 1, 5])
eq('then the next step', r.then.step.text, 'Brush teeth')
const d2 = day(); d2[0].steps[0].done = true; d2[0].steps[1].done = true
r = D.whatNow(d2, at(7, 10))
eq('ticked steps are passed over', [r.step.text, r.stepIndex], ['Wash face', 3])
const d3 = day(); d3[0].steps.slice(0, 4).forEach(s => { s.done = true })
r = D.whatNow(d3, at(7, 20))
eq('last step: then the next task', [r.step.text, r.then.kind, r.then.item.key], ['Get dressed', 'task', 'walk'])
r = D.whatNow(day(), at(7, 40))
eq('running late: Rise and Shine stays first until it is ticked', [r.item.key, r.step.text], ['rise', 'Drink water'])
const d4 = day(); d4[0].done = true
r = D.whatNow(d4, at(7, 55))
eq('overlap: the walk (earlier) before the review pack', [r.item.key, r.then.item.key], ['walk', 'pack'])
r = D.whatNow(day(), at(8, 5))
eq('over 30 minutes past its end, unticked: counted as missed', r.missed.map(x => x.key), ['rise'])
eq('… and the day moves on', r.item.key, 'walk')
const d5 = day(); d5.slice(0, 4).forEach(x => { x.done = true })
r = D.whatNow(d5, at(8, 40))
eq('a gap: wait for the coffee', [r.mode, r.upcoming.key], ['wait', 'coffee'])
r = D.whatNow(d5, at(8, 40), { early: new Set(['coffee']) })
eq('started early: it is now', [r.mode, r.item.key], ['do', 'coffee'])
const d6 = day(); d6.slice(0, 3).forEach(x => { x.done = true }); d6[3].start = at(8, 50); d6[3].dur = 30
r = D.whatNow(d6, at(9, 5))
eq('a fixed time that has started comes first', [r.item.key, r.then.item.key], ['coffee', 'bfast'])
r = D.whatNow(day(), at(7, 2), { skipped: new Set(['rise/s0']) })
eq('a skipped step is passed over', r.step.text, 'Brush teeth')
r = D.whatNow(day(), at(7, 2), { skipped: new Set(['rise']) })
eq('a skipped task is passed over (the next one waits for its time)', [r.mode, r.upcoming.key], ['wait', 'walk'])
const all = day(); all.forEach(x => { x.done = true })
eq('all done: clear', D.whatNow(all, at(10)).mode, 'clear')

console.log('\n— step time —')
const s5 = day()[0].steps
const T = await import(resolve(REPO, 'src/lib/stepTimer.js'))
const sum = (o) => Object.values(o).reduce((a, v) => a + v, 0)
eq('time left: the whole length before the task starts', T.timeLeft(at(7, 40), at(8, 10), at(7, 20)), 30)
eq('time left: what is left once it has started', T.timeLeft(at(7, 40), at(8, 10), at(7, 53)), 17)
eq('time left: none after its end', T.timeLeft(at(7, 40), at(8, 10), at(8, 30)), 0)
eq('rounded minutes add up to the total', T.roundToSum({ a: 2.5 * M, b: 2.5 * M, c: 2.5 * M, d: 2.5 * M }, 10), { a: 3, b: 3, c: 2, d: 2 })
eq('before it starts, the steps share the whole length', sum(D.stepPlanMins({ steps: s5, leftMins: 30, runs: [], task: 'rise' })), 30)
eq('an even split with no record', D.stepPlanMins({ steps: s5, leftMins: 30, runs: [], task: 'rise' }), { s0: 6, s1: 6, s2: 6, s3: 6, s4: 6 })
const runs = [{ task: 'rise', step: 's0', text: 'Drink water', ms: 2.5 * M }]
// Dec 10: Rise and Shine 7:40-8:10, opened at 7:53 with 17 minutes left. The
// rows read 2 + 7 + 7 + 7 + 7 = 30 then; now they add up to the 17.
const at753 = D.stepPlanMins({ steps: s5, leftMins: T.timeLeft(at(7, 40), at(8, 10), at(7, 53)), runs, task: 'rise' })
eq('opened with 17 minutes left: the steps add up to 17', sum(at753), 17)
eq('a timed step keeps what it usually takes (2.5 min)', [2, 3].includes(at753.s0), true)
eq('past the end: no minutes shown', D.stepPlanMins({ steps: s5, leftMins: 0, runs, task: 'rise' }), {})
const done2 = s5.slice(2)
eq('three steps open with 9 minutes left share the 9', sum(D.stepPlanMins({ steps: done2, leftMins: 9, runs, task: 'rise' })), 9)
eq('the step you are on keeps what it has run', sum(D.stepPlanMins({ steps: done2, leftMins: 9, runs, task: 'rise', curId: 's2', curRanMs: 3 * M })), 12)
// Focus Now's ring shares the same time by the same rule.
const items = done2.map(x => ({ id: x.id, usualMs: null }))
const plan = T.openPlan(items, 12 * M, 's2', 3 * M)
const ring = T.layout([{ id: 's0', share: 0, doneMs: 2 * M }, { id: 's1', share: 0, doneMs: 7 * M }, ...done2.map(x => ({ id: x.id, share: plan[x.id] }))], 9 * M + 12 * M, 's2', 3 * M)
eq('the ring gives the open steps what the checklist does', ring.segs.slice(2).map(x => Math.round(x.lenMs / M)), [4, 4, 4])
eq('and its total is the done time plus the time left', Math.round(ring.totalMs / M), 21)
eq('a step run past its share: the others get nothing left', T.openPlan(items, 12 * M, 's2', 14 * M), { s2: 14 * M, s3: 0, s4: 0 })
eq('minutes in words', [D.minsWords(45), D.minsWords(60), D.minsWords(70)], ['45 min', '1 h', '1 h 10 min'])

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
