// Focus Now with steps (src/lib/stepTimer.js): shares, the ring, the record.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const T = await import(resolve(REPO, 'src/lib/stepTimer.js'))
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const M = 60000
const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v / 1000)]))
const lens = (l) => l.segs.map(s => Math.round(s.lenMs / 1000))

console.log('\n— shares —')
eq('no record: an even split of the task', round(T.startShares([{ id: 'a' }, { id: 'b' }, { id: 'c' }], 30 * M)), { a: 600, b: 600, c: 600 })
eq('a timed step keeps its time, the rest split what is left', round(T.startShares([{ id: 'a', usualMs: 4 * M }, { id: 'b' }, { id: 'c' }], 30 * M)), { a: 240, b: 780, c: 780 })
eq('timed steps longer than the task are scaled down to fit', round(T.startShares([{ id: 'a', usualMs: 20 * M }, { id: 'b', usualMs: 20 * M }], 30 * M)), { a: 900, b: 900 })
eq('no task length: 5 minutes for a step with no record', round(T.startShares([{ id: 'a', usualMs: 2 * M }, { id: 'b' }], null)), { a: 120, b: 300 })

console.log('\n— the ring —')
const three = [{ id: 'a', share: 10 * M }, { id: 'b', share: 10 * M }, { id: 'c', share: 10 * M }]
eq('at the start the ring is the three shares', lens(T.layout(three, 30 * M, 'a', 0)), [600, 600, 600])
eq('finishing early spreads the time left over the rest', lens(T.layout([{ ...three[0], doneMs: 4 * M }, three[1], three[2]], 30 * M, 'b', 0)), [240, 780, 780])
eq('running over shrinks the steps still to go', lens(T.layout(three, 30 * M, 'a', 16 * M)), [960, 420, 420])
eq('the current step fills as it runs', T.layout(three, 30 * M, 'a', 3 * M).segs.map(s => [s.state, Math.round(s.fillMs / 1000)]), [['current', 180], ['pending', 0], ['pending', 0]])
const allDone = T.layout(three.map(x => ({ ...x, doneMs: 10 * M })), 30 * M, null, 0)
eq('all done: the ring is whole', [lens(allDone), Math.round(allDone.totalMs / 1000), allDone.overMs], [[600, 600, 600], 1800, 0])
eq('past the task length the ring grows and says by how much', Math.round(T.layout([{ ...three[0], doneMs: 20 * M }, { ...three[1], doneMs: 9 * M }, three[2]], 30 * M, 'c', 3 * M).overMs / 1000), 120)
eq('no task length: shares end to end, the running step at least what it has run', lens(T.layout([{ id: 'a', share: 2 * M }, { id: 'b', share: 5 * M }], null, 'a', 3 * M)), [180, 300])

console.log('\n— what it says —')
eq('early', T.finishWord(4 * M, 10 * M), 'Good job, you finished early!')
eq('on time', T.finishWord(10 * M, 10 * M), 'Completed, good job!')
eq('late', T.finishWord(12 * M, 10 * M), 'Completed, good job!')
eq('countdown', [T.fmtLeft(185000), T.fmtLeft(-40000)], ['3:05', '+0:40'])

console.log('\n— the record —')
const runs = [
  { task: 't1', step: 's1', text: 'Brush teeth', ms: 3 * M, at: 1 },
  { task: 't1', step: 's1', text: 'Brush teeth', ms: 5 * M, at: 2 },
  { task: 't1', step: 's1', text: 'Brush teeth', ms: 4 * M, at: 3 },
  { task: 'old', step: 'x9', text: 'wash  face', ms: 2 * M, at: 1 },
  { task: 't1', step: 's1', parent: null, text: 'Brush teeth', ms: 4 * M, at: 4 },
  { task: 't1', step: 'c1', parent: 's1', text: 'Floss', ms: 1 * M, at: 5 },
]
eq('usual time is the middle of the last ones', T.usualTime(runs, { task: 't1', step: 's1', text: 'Brush teeth' }), { ms: 4 * M, n: 4 })
eq('a step with no record of its own borrows one with the same name', T.usualTime(runs, { task: 't2', step: 'zz', text: 'Wash face' }), { ms: 2 * M, n: 1 })
eq('a sub-step is looked up under its step', T.usualTime(runs, { task: 't1', step: 'c1', parent: 's1', text: 'Floss' }), { ms: 1 * M, n: 1 })
eq('the total waits until every step has two times', T.usualTotalMins(runs, 't1', [{ id: 's1', text: 'Brush teeth' }, { id: 's2', text: 'Wash face' }]), null)
eq('…and then adds them', T.usualTotalMins([...runs, { task: 't1', step: 's2', text: 'Wash face', ms: 2 * M, at: 6 }, { task: 't1', step: 's2', text: 'Wash face', ms: 2 * M, at: 7 }], 't1', [{ id: 's1', text: 'Brush teeth' }, { id: 's2', text: 'Wash face' }]), 6)

console.log('\n— the session —')
const steps = [{ id: 'a', done: true }, { id: 'b', subs: [{ id: 'x' }, { id: 'y' }] }, { id: 'c' }]
let s = T.emptySession()
eq('starts on the first step not already ticked, at its first sub-step', T.nextKey(s, steps), 'b/x')
s = T.switchTo(s, 'b/x', 1000)
eq('time runs on the current one', T.timeOn(s, 'b/x', 61000), 60000)
s = T.pause(s, 61000)
eq('paused time does not count', T.timeOn(s, 'b/x', 500000), 60000)
s = T.resume(s, 500000)
s = T.bank(s, 530000)
s = { ...s, done: { ...s.done, 'b/x': T.timeOn(s, 'b/x', 530000) } }
eq('a ticked sub-step moves on to the next', T.nextKey(s, steps), 'b/y')
s = T.switchTo(s, 'b/y', 530000)
eq('a step is its own time plus its sub-steps', T.stepTime(s, 'b', ['x', 'y'], 590000), 150000)
const allSubs = { ...s, done: { ...s.done, 'b/y': 60000 } }
eq('every sub-step ticked: the step itself is next, still not ticked', [T.nextKey(allSubs, steps), allSubs.done.b ?? null], ['b', null])
const one = [{ id: 'w', subs: [{ id: 'z' }] }, { id: 'v' }]
eq('a step with one sub-step: ticking it leaves the step to tick', T.nextKey({ ...T.emptySession(), done: { 'w/z': 1000 } }, one), 'w')
s = { ...s, done: { ...s.done, b: T.stepTime(s, 'b', ['x', 'y'], 590000) } }
eq('ticking the step itself moves past all of it', T.nextKey(s, steps), 'c')


const t0 = Date.parse('2026-12-10T23:50:00Z')
const first = T.switchTo(T.emptySession(), 'walk/x', t0)
const stopped = T.pause(first, t0 + 10 * M)
const resumed = T.resume(JSON.parse(JSON.stringify(stopped)), t0 + 30 * M)
const t1 = t0 + 40 * M
eq('pause and reload preserve the observed start across midnight',
  [T.observedStepStart(resumed, 'walk', ['x'], t1), T.stepTime(resumed, 'walk', ['x'], t1)],
  [t0, 20 * M])
const legacy = T.resume({ ...T.emptySession(), cur: 'walk/x', acc: { 'walk/x': M } }, t0)
eq('legacy elapsed timing does not invent a wall-clock start', T.observedStepStart(legacy, 'walk', ['x'], t0 + M), null)
eq('re-finishing a study occurrence replaces its cumulative duration',
  T.putStudyTime([{ id: 'walk', activeMs: 20 * M }, { id: 'other', activeMs: M }], { id: 'walk', activeMs: 22 * M }),
  [{ id: 'other', activeMs: M }, { id: 'walk', activeMs: 22 * M }])

const focusChecks = [{ id:'water', done:true }, { id:'brush', done:false }, { id:'untimed', done:true }]
const focusChildren = { water:[{ id:'bed',done:true }], brush:[{ id:'floss',done:true }, {id:'rinse',done:false}] }
eq('actual routine total counts the measured parent, not its nested time twice', T.recordedChecklistMs(focusChecks, focusChildren, { water:133000, 'water/bed':133000 }), 133000)
eq('without a measured parent, completed child timing survives without guessing a parent', T.recordedChecklistMs(focusChecks,focusChildren,{'water/bed':133000,'brush/floss':18000, 'brush/rinse':20000}), 151000)
eq('an open parent or child is not a documented total', T.recordedChecklistMs([{id:'a',done:false}],{a:[{id:'b',done:false}]},{a:8000,'a/b':4000}),0)
eq('untimed checklist completions are not made into durations', T.recordedChecklistMs(focusChecks,focusChildren,{}),0)
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
