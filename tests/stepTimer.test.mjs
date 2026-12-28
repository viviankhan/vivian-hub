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
eq('the total waits until every step has a time', T.usualTotalMins(runs, 't1', [{ id: 's1', text: 'Brush teeth' }, { id: 's2', text: 'Dry hair' }]), null)
eq('…and then adds them', T.usualTotalMins([...runs, { task: 't1', step: 's2', text: 'Dry hair', ms: 2 * M, at: 6 }], 't1', [{ id: 's1', text: 'Brush teeth' }, { id: 's2', text: 'Dry hair' }]), 6)

console.log('\n— Rise and Shine, Dec 10–17 (her real times, in seconds) —')
// The series is r-1796277592646; on Dec 14 and Dec 17 she did one-day copies
// of it (occ-r-1796277592646-<date>), which keep the series' step ids.
const SER = 'r-1796277592646', C14 = 'occ-r-1796277592646-2026-12-14', C17 = 'occ-r-1796277592646-2026-12-17'
const S = 1000
const rise = [
  { id: 's-water', text: 'Drink water' }, { id: 's-teeth', text: 'Brush teeth' }, { id: 's-face', text: 'Wash face' },
  { id: 's-deo', text: 'Deodorant applied' }, { id: 's-dress', text: 'Get dressed' }, { id: 's-hair', text: 'Brush hair' },
]
let at = 0
const r = (task, day, step, secs, planSecs, parent = null) => ({ task, day, step, parent, text: (rise.find(x => x.id === step) || {}).text || 'Make bed', ms: secs * S, planMs: planSecs * S, at: ++at })
const real = [
  r(SER, '2026-12-10', 's-water', 148, 360), r(SER, '2026-12-10', 's-teeth', 415, 450), r(SER, '2026-12-10', 's-face', 178, 600),
  r(SER, '2026-12-10', 's-deo', 30, 810), r(SER, '2026-12-10', 's-dress', 243, 1026),
  r(SER, '2026-12-11', 's-water', 39, 148), r(SER, '2026-12-11', 's-teeth', 129, 415), r(SER, '2026-12-11', 's-teeth', 175, 415),
  r(SER, '2026-12-11', 's-face', 125, 178), r(SER, '2026-12-11', 's-dress', 746, 1812), r(SER, '2026-12-11', 's-deo', 6, 1299),
  r(C14, '2026-12-14', 's-water', 10, 94), r(C14, '2026-12-14', 's-teeth', 323, 175), r(C14, '2026-12-14', 's-face', 79, 152),
  r(C14, '2026-12-14', 's-deo', 56, 18), r(C14, '2026-12-14', 's-dress', 154, 495),
  r(C17, '2026-12-17', 'ss-mxhmc6ka', 8, 39, 's-water'), r(C17, '2026-12-17', 's-water', 124, 39),
]
// What was wrong: each plan was the time left to the task's set end, shared
// by the steps still open. Opened before 7:55, the whole 30 min went to the
// open steps: 6 min for Drink water when 5 were open, 7½ for Brush teeth with
// 4, 10 for Wash face with 3, the same as the plans that were recorded.
const unk = (ids) => ids.map(id => ({ id }))
eq('old rule: 5 open steps share 30 min (Drink water planned 360 s)', Math.round(T.openPlan(unk(['a', 'b', 'c', 'd', 'e']), 30 * M).a / S), 360)
eq('old rule: 4 open share 30 min (Brush teeth planned 450 s)', Math.round(T.openPlan(unk(['b', 'c', 'd', 'e']), 30 * M).b / S), 450)
eq('old rule: 3 open share 30 min (Wash face planned 600 s)', Math.round(T.openPlan(unk(['c', 'd', 'e']), 30 * M).c / S), 600)
eq('the series and its one-day copies are one record', [T.seriesOf(C17), T.seriesOf(SER), T.seriesOf('c-123')], [SER, SER, 'c-123'])
const usual = (task, step) => Math.round(T.usualTime(real, { task, step, text: rise.find(x => x.id === step).text }).ms / S)
eq('Drink water on the Dec 17 copy: the middle of 148, 39, 10, 124 (not just today\'s 124)', usual(C17, 's-water'), 82)
eq('Brush teeth: middle of 415, 129, 175, 323', usual(C17, 's-teeth'), 249)
eq('Wash face: middle of 178, 125, 79', usual(C17, 's-face'), 125)
eq('Deodorant: middle of 30, 6, 56 (planned 810 s, 1299 s and 18 s before)', usual(C17, 's-deo'), 30)
eq('Get dressed: middle of 243, 746, 154 (planned 1812 s on Dec 11)', usual(C17, 's-dress'), 243)
const p17 = T.stepPlans(real, C17, rise, { setMins: 30 })
eq('each step is planned at its usual time; Brush hair, never timed, at 5 min', Object.fromEntries(Object.entries(p17.plan).map(([k, v]) => [k, Math.round(v / S)])),
  { 's-water': 82, 's-teeth': 249, 's-face': 125, 's-deo': 30, 's-dress': 243, 's-hair': 300 })
eq('five of six steps have times', p17.known, 5)
eq('the task is as long as its steps: 17 min, not the 30 it was set to', T.stepsLengthMins(real, C17, rise, { setMins: 30 }), 17)
eq('a time set by hand for the day wins', Math.round(T.stepPlans(real, C17, rise, { plannedMins: { 's-hair': 2 } }).plan['s-hair'] / S), 120)
eq('minutes set by hand with nothing timed: the others share the rest of the set length, and the length stays', [Math.round(T.stepPlans([], 'r-new', rise.slice(0, 2), { setMins: 60, plannedMins: { 's-water': 7 } }).plan['s-teeth'] / M), T.stepsLengthMins([], 'r-new', rise.slice(0, 2), { setMins: 60, plannedMins: { 's-water': 7 } })], [53, null])
eq('no step timed yet: the task keeps its set length', T.stepsLengthMins([], 'r-new', rise, { setMins: 30 }), null)
eq('…and each step gets an even split of it', Math.round(T.stepPlans([], 'r-new', rise, { setMins: 30 }).plan['s-face'] / S), 300)
// Doing it: started 7:55, now 8:00, Drink water ticked, a minute into Brush teeth.
const plan = p17.plan
const open = (ran) => rise.slice(1).map(s => ({ planMs: plan[s.id], ranMs: s.id === 's-teeth' ? ran : 0 }))
const hm = (m) => `${Math.floor(m / 60)}:${String(Math.round((m % 60) * 10) / 10).padStart(2, '0')}`
eq('a minute into Brush teeth at 8:00: it ends at 8:14.8', hm(T.liveEndMins(475, 480, open(60 * S))), '8:14.8')
eq('Brush teeth run to 6:40 at 8:05: the end moves out to 8:16.6', hm(T.liveEndMins(475, 485, open(400 * S))), '8:16.6')
eq('ahead of the start, it ends its length after the start', T.liveEndMins(475, 470, rise.map(s => ({ planMs: 60 * S, ranMs: 0 }))), 481)
const sess = { acc: { 's-teeth': 30 * S, 's-teeth/fl': 20 * S, 's-water': 99 * S }, done: {}, cur: 's-teeth/fl', since: 1000 }
eq('time on a step counts the steps inside it, running or not', T.ranOnStep(sess, 's-teeth', 11000), 60 * S)
eq('no session: nothing run', T.ranOnStep(null, 's-teeth', 0), 0)
// The pill on the day, from the session Focus Now keeps.
const t800 = 1000000
const running = { acc: { 's-water': 124 * S, 's-water/ss-mxhmc6ka': 8 * S }, done: { 's-water': 132 * S }, cur: 's-teeth', since: t800 - 60 * S }
const L = (sess, nowMins, extra = {}) => T.liveLengthMins({ startMins: 475, nowMins, steps: rise, plan, sess, at: t800, ...extra })
eq('not opened in Focus yet: no live length (it is the steps\' plans, 17 min)', L(null, 480), null)
eq('running, a minute into Brush teeth at 8:00: 7:55 to 8:15 (20 min)', L(running, 480), 20)
eq('ticked or another day: not running, so what was taken plus what is left', L(running, 480, { running: false }), 18)
const paused = { ...running, acc: { ...running.acc, 's-teeth': 400 * S }, since: null }
eq('paused after Brush teeth ran 6:40 at 8:05: 2:12 + 6:40 + the rest (11:38) = 21 min', L(paused, 485), 21)
// Begun at 7:55 and still open at 10:00 (a break, or Focus closed): it hasn't ended,
// so it runs on to now, as far as the length it was given. Never 7:55–8:16 at 10:00.
eq('still open at 10:00: it runs to now (7:55–10:01, 126 min)', L(paused, 600), 126)
eq('…as far as its own length: given 30 min, 30 min', L(paused, 600, { setMins: 30 }), 30)
eq('…and what it took wins over a shorter given length', L(paused, 600, { setMins: 10 }), 21)
eq('ticked or another day: it isn\'t running on, so just what it took and what is left', L(paused, 600, { running: false }), 21)
const finished = { acc: running.acc, done: Object.fromEntries(rise.map(s => [s.id, 60 * S])), cur: null, since: null }
eq('all done: what it actually took (6 min)', L(finished, 600), 6)
const wayOver = { ...running, acc: { ...running.acc, 's-teeth': 0 }, since: t800 - 900 * S }
eq('Brush teeth still going at 15 min, 8:10: the rest (11:38) from now, so 7:55 to 8:22', L(wayOver, 490), 27)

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


console.log('\n— restart —')
// Focus opened on Floss and counted 43 seconds while Shower was added from the side tab.
let rs = T.switchTo(T.emptySession(), 'dental/floss', 0)
rs = T.restart(rs, 43 * S)
eq('the step you\'re on starts again from 0:00, running', [rs.cur, rs.since, T.timeOn(rs, 'dental/floss', 50 * S)], ['dental/floss', 43 * S, 7 * S])
eq('on a break it waits at 0:00', T.restart(T.switchTo(T.emptySession(), 'a', 0), 10 * S, true).since, null)
const idle = T.emptySession()
eq('nothing being timed: nothing changes', T.restart(idle, 5 * S), idle)
let kept = T.switchTo(T.emptySession(), 'a', 0)
kept = T.switchTo(T.bank(kept, 60 * S), 'b', 60 * S)
eq('tapping another step keeps the time the first had, as before', T.timeOn(T.switchTo(kept, 'a', 90 * S), 'a', 100 * S), 70 * S)

console.log('\n— "Not yet" to a check-in —')
// Nine minutes ran on Floss after the shower; "Are you flossing right now?" "Not yet."
let ny = T.switchTo(T.emptySession(), 'dental/floss', 0)
ny = T.notStarted(ny, 'dental/floss')
eq('Floss forgets the nine minutes and waits at 0:00', [ny.cur, ny.since, T.timeOn(ny, 'dental/floss', 9 * M)], ['dental/floss', null, 0])
eq('asked about the step it sits in: the same', T.notStarted(T.switchTo(T.emptySession(), 'dental/floss', 0), 'dental').since, null)
const other = T.switchTo(T.emptySession(), 'dental/floss', 0)
eq('about another step: nothing changes', T.notStarted(other, 'shower'), other)
ny = T.startOn(ny, 'dental/floss', 10 * M)
eq('"Yes" (or Start) starts it from now', [ny.since, T.timeOn(ny, 'dental/floss', 12 * M)], [10 * M, 2 * M])
eq('"Yes" about another step starts nothing', T.startOn(T.notStarted(other, 'dental'), 'shower', M).since, null)
eq('"Yes" while it runs changes nothing', T.startOn(ny, 'dental/floss', 11 * M), ny)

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
