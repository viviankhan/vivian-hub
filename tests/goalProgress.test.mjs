// What Goals may name as progress this week, on made-up records: laundry never,
// one chore never, a saved goal or a kept commitment with what was recorded.
import assert from 'node:assert/strict'
import { goalProgress } from '../src/lib/goalProgress.js'
import { computeEntries } from '../src/lib/insights.js'
import { rankTime } from '../src/lib/compass.js'
const today = '2026-12-20', key = (i) => new Date(Date.UTC(2026, 11, 20 - i, 12)).toISOString().slice(0, 10)
const goal = (id, name, words, cats = []) => ({ id, name, words, cats, projects: [] })
const run = ({ goals = [], extra = [], ...data }) => {
  const all = [...computeEntries(data), ...extra], week = all.filter(e => e.date > key(7) && e.date <= today)
  return goalProgress({ week, all, rank: rankTime(week, goals), goals, recurringTasks: data.recurringTasks || [], today })
}
const log = (i, title, mins = 60, cat = '') => ({ id: title + i, date: key(i), title, mins, cat })
const once = (id, i, text, o = {}) => ({ commitments: [{ id, text, date: key(i), done: true, durationMins: 30, ...o }], log: [{ date: key(i), label: text, storageKey: id }] })
const heads = (r) => r.map(x => x.head)

// Laundry only, however long it took, as a repeating task or logged by hand.
const wash = { recurringTasks: [{ id: 'w', title: 'Laundry', durationMins: 60, cat: 'personal' }], log: [1, 3, 5].map(i => ({ date: key(i), label: 'Laundry', storageKey: `${key(i)}_w` })) }
assert.deepEqual(run(wash), [])
assert.deepEqual(run({ timeLogs: [1, 2, 3, 4].map(i => log(i, 'Laundry', 180)) }), [])
// Not even when it carries the same label as a saved goal, or keeps its time.
const self = goal('self', 'Time for myself', 'reading', ['personal'])
assert.deepEqual(run({ ...wash, goals: [self] }), [])
assert.deepEqual(run({ timeLogs: [1, 9, 16].map(i => log(i, 'Laundry', 60, 'personal')), goals: [self] }), [], 'on three days it is routine, repeating task or not')
assert.deepEqual(run({ ...wash, commitments: [{ id: 'c', text: 'laundry', date: key(1), done: true, fixed: true }], log: [{ date: key(1), label: 'laundry', storageKey: 'c' }] }), [], 'one more of a repeating task by name')
// One done chore.
assert.deepEqual(run(once('c', 1, 'Take the bins out')), [])
// Nothing at all.
assert.deepEqual(run({}), [])

// A saved goal, with what was recorded and over what time.
const chem = goal('chem', 'Chemistry', 'chemistry, problem set'), read = goal('read', 'Reading', 'novel')
let r = run({ ...wash, goals: [read, chem], timeLogs: [log(1, 'Chemistry problem set', 90), log(3, 'Chemistry lecture', 60), log(9, 'Chemistry problem set', 500)] })
assert.deepEqual([heads(r), r[0].sub, r[0].glance], [['You recorded 2h 30m toward Chemistry.'], 'That was Chemistry problem set and Chemistry lecture, on 2 days this week.', { text: '2h 30m toward Chemistry this week', short: 'Chemistry, 2h 30m this week', name: 'Chemistry' }])
// Its own words count even when it repeats: practice is progress.
assert.deepEqual(heads(run({ goals: [read], recurringTasks: [{ id: 'n', title: 'Read a novel', durationMins: 30 }], log: [1, 2, 3].map(i => ({ date: key(i), label: 'Read a novel', storageKey: `${key(i)}_n` })) })), ['You recorded 1h 30m toward Reading.'])
// Finished with no time on it.
r = run({ goals: [chem], ...once('c', 2, 'Chemistry report', { durationMins: 0 }) })
assert.deepEqual([r[0].head, r[0].glance.text], ['You finished “Chemistry report” toward Chemistry.', 'Progress on Chemistry this week'])
// A label alone counts for something that isn’t routine; hours at work count for the work-day goal.
assert.deepEqual(heads(run({ goals: [self], timeLogs: [log(1, 'Museum', 120, 'personal')] })), ['You recorded 2h toward Time for myself.'])
assert.deepEqual(heads(run({ goals: [{ ...goal('job', 'Lab work', ''), atWork: true }], extra: [1, 2, 3].map(i => ({ date: key(i), mins: 60, title: 'Hours at Lab', goal: 'job' })) })), ['You recorded 3h toward Lab work.'])

// A named commitment: planned once, and kept at its time or labelled as one.
r = run(once('c', 2, 'Grant application', { cat: 'deadline', durationMins: 0 }))
assert.deepEqual([heads(r), r[0].sub, r[0].glance.text], [['You finished “Grant application”.'], 'On Fri, Dec 18.', 'Finished Grant application this week'])
assert.equal(run(once('c', 2, 'Choir concert', { fixed: true })).length, 1)
assert.equal(run(once('c', 2, 'Grant application', { cat: 'deadline', fixed: false })).length, 0, 'your own switch has the last word')
assert.equal(run(once('c', 9, 'Grant application', { cat: 'deadline' })).length, 0, 'older than this week')
assert.deepEqual(heads(run({ goals: [chem], ...once('c', 2, 'Chemistry exam', { cat: 'deadline' }) })), ['You recorded 30m toward Chemistry.'], 'said once, under its goal')
console.log('Goal progress: all passed')
