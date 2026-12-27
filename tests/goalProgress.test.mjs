// What Goals may name as progress this week, on made-up records: laundry never,
// one chore never, a saved goal or a kept commitment with what was recorded.
import assert from 'node:assert/strict'
import { goalMonths, goalProgress, lastProgress } from '../src/lib/goalProgress.js'
import { computeEntries } from '../src/lib/insights.js'
import { goalScene } from '../src/lib/scene.js'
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
assert.deepEqual([heads(r), r[0].sub, r[0].glance], [['You recorded 2h 30m toward Chemistry.'], 'That was Chemistry problem set and Chemistry lecture, on 2 days in the last 7 days.', { text: '2h 30m toward Chemistry in the last 7 days', short: 'Chemistry, 2h 30m in 7 days', name: 'Chemistry' }])
// Its own words count even when it repeats: practice is progress.
assert.deepEqual(heads(run({ goals: [read], recurringTasks: [{ id: 'n', title: 'Read a novel', durationMins: 30 }], log: [1, 2, 3].map(i => ({ date: key(i), label: 'Read a novel', storageKey: `${key(i)}_n` })) })), ['You recorded 1h 30m toward Reading.'])
// Finished with no time on it.
r = run({ goals: [chem], ...once('c', 2, 'Chemistry report', { durationMins: 0 }) })
assert.deepEqual([r[0].head, r[0].glance.text], ['You got to “Chemistry report” toward Chemistry.', 'Progress on Chemistry in the last 7 days'])
// A label alone counts for something that isn’t routine; hours at work count for the work-day goal.
assert.deepEqual(heads(run({ goals: [self], timeLogs: [log(1, 'Museum', 120, 'personal')] })), ['You recorded 2h toward Time for myself.'])
assert.deepEqual(heads(run({ goals: [{ ...goal('job', 'Lab work', ''), atWork: true }], extra: [1, 2, 3].map(i => ({ date: key(i), mins: 60, title: 'Hours at Lab', goal: 'job' })) })), ['You recorded 3h toward Lab work.'])

// A named commitment: planned once, and kept at its time or labelled as one.
r = run(once('c', 2, 'Grant application', { cat: 'deadline', durationMins: 0 }))
assert.deepEqual([heads(r), r[0].sub, r[0].glance.text], [['You got to “Grant application”.'], 'On Fri, Dec 18.', 'Got to Grant application in the last 7 days'])
assert.equal(run(once('c', 2, 'Choir concert', { fixed: true })).length, 1)
assert.equal(run(once('c', 2, 'Grant application', { cat: 'deadline', fixed: false })).length, 0, 'your own switch has the last word')
assert.equal(run(once('c', 9, 'Grant application', { cat: 'deadline' })).length, 0, 'older than this week')
assert.deepEqual(heads(run({ goals: [chem], ...once('c', 2, 'Chemistry exam', { cat: 'deadline' }) })), ['You recorded 30m toward Chemistry.'], 'said once, under its goal')
// A goal whose last progress is older waits under More, and is never drawn with the last 7 days (2026-12-27).
const old = lastProgress({ all: [log(13, 'Chemistry lecture'), log(1, 'Read a novel')], goals: [chem, read], today, not: ['goal:read'] })
assert.deepEqual(old.map(x => [x.id, x.aside, x.ago]), [['goal:chem', true, '13 days ago']])
assert.deepEqual(goalScene([{ id: 'goal:read', mins: 60, glance: { name: 'Reading' } }, ...old]).map(g => g.id), ['goal:read'])
// Checked off late, it counts on the day it was on, repeating or not. Early, on the day it was tapped.
const when = (d) => computeEntries(d).map(e => e.date)
assert.deepEqual(when({ commitments: [{ id: 'c', text: 'Chemistry report', date: key(12), done: true }], log: [{ date: key(0), label: 'Chemistry report', storageKey: 'c' }] }), [key(12)])
assert.deepEqual(when({ recurringTasks: [{ id: 'n', title: 'Read a novel' }], log: [{ date: key(0), label: 'Read a novel', storageKey: `${key(9)}_n` }] }), [key(9)])
assert.deepEqual(when({ commitments: [{ id: 'c', text: 'Chemistry report', date: key(-3), done: true }], log: [{ date: key(0), label: 'Chemistry report', storageKey: 'c' }] }), [key(0)])
// Something deleted was not done.
assert.deepEqual(when({ log: [{ date: key(1), label: 'Deleted: Chemistry report', tag: 'deleted' }] }), [])
// Moved or skipped was not done either, and an old one's time is at the front of its name.
assert.deepEqual(computeEntries({ log: [{ date: key(1), label: 'Rescheduled: Lab → Friday', tag: 'rescheduled' }, { date: key(1), label: 'Skipped: 9:00 AM — Lab', tag: 'lab' }] }), [])
assert.equal(computeEntries({ log: [{ date: key(1), label: '5:15 PM — Lab', tag: 'lab' }] })[0].start, Date.parse(`${key(1)}T17:15`))
// Over the months: how many days each had something toward it, beside the days with anything logged.
const chemG = goal('chem', 'Chemistry', 'chemistry'), many = (m, n, title) => Array.from({ length: n }, (_, i) => ({ date: `2026-${m}-${String(i + 1).padStart(2, '0')}`, title }))
const months = [...many('09', 8, 'Lunch'), ...many('09', 3, 'Chemistry report'), ...many('10', 6, 'Lunch'), ...many('11', 2, 'Lunch'), ...many('12', 9, 'Chemistry report')]
assert.deepEqual(goalMonths({ all: months, goals: [chemG], today }), { chem: 'Over the months, days with something toward it: 3 in September, none in October, and 9 in December. You logged anything at all on 8, 6, and 9 days in those months.' }, 'a month with hardly anything logged is left out')
assert.deepEqual(goalMonths({ all: many('12', 9, 'Chemistry report'), goals: [chemG], today }), {}, 'one month is not a trend')
assert.deepEqual(goalMonths({ all: months, goals: [{ ...chemG, atWork: true }], today }), {}, 'tasks alone are not the whole of a work goal')
assert.deepEqual(goalMonths({ all: months, goals: [goal('art', 'Art', 'painting')], today }), {}, 'nothing toward it, nothing said')
console.log('Goal progress: all passed')
