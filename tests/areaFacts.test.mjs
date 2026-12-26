// What each blob says: counts and averages of made-up records, and nothing without one.
import assert from 'node:assert/strict'
import { areaFacts, firstThing, glanceOf, goalGlance } from '../src/lib/areaFacts.js'
const today = '2026-12-20', key = (i) => { const d = new Date(2026, 11, 20 - i, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const table = (row) => Array.from({ length: 60 }, (_, k) => ({ date: key(59 - k), ...row(59 - k) }))
const portrait = (row, more = {}) => ({ table: table(row), theories: [], changes: [], strata: { rows: [] }, body: [], values: { rows: [] }, helped: { rows: [] }, mood: null, lead: null, ...more })
const seen = { body: [], mind: [], goals: [] }
const run = (p, more = {}) => { const f = areaFacts({ portrait: p, today, now: new Date(2026, 11, 20, 15).getTime(), ...more }); for (const k in seen) seen[k].push(...f[k]); return f }
const text = (f) => JSON.stringify([f.body, f.mind, f.goals, f.links])

// Nothing recorded says nothing, and so does not having loaded.
const none = portrait(() => ({})), f0 = run(none)
assert.equal(text(f0), '[[],[],[],[]]'); assert.equal(text(run(null)), '[[],[],[],[]]')
assert.equal(firstThing({ portrait: none, facts: f0, org: { any: 0 } }).title, 'Nothing recorded in the last 28 days.')
assert.equal(firstThing({ portrait: null, facts: f0 }), null, 'before it has loaded nothing is called empty')

// The last 7 days when there are any, or the last 28, and it says which.
let f = run(portrait(i => ({ mood: i < 4 ? 4 : 2, energy: i > 10 && i < 13 ? 3 : null })))
assert.deepEqual([f.mind[0].head, f.mind[0].sub], ['You rated your mood 3.1 of 5 on average.', '7 days rated in the last 7 days.'])
assert.deepEqual([f.body[0].head, f.body[0].sub], ['You rated your energy 3 of 5 on average.', '2 days rated in the last 28 days.'])
assert.equal(firstThing({ portrait: portrait(() => ({})), facts: f }).title, 'You rated your mood 3.1 of 5 on average.', 'with no pattern the first thing is the best record')
assert.equal(run(portrait(i => ({ mood: i === 40 ? 5 : null }))).mind.length, 0, 'older than that isn’t said')

// A pattern inside one blob is there; across two it is a link; and never both.
const t = (id, driver, outcome, o = {}) => ({ id, driver, outcome, head: id, verdict: null, strength: 'early pattern', nWith: 6, nWithout: 9, evidence: {}, ...o })
const theories = [t('in', 'bed', 'energy'), t('across', 'moved', 'mood', { verdict: 'held' }), t('gone', 'done', 'mood', { verdict: 'dropped' }), t('was', 'moved', 'mood', { verdict: 'held', past: true, lately: { state: 'reversed' } }), t('thin', 'done', 'energy', { lately: { state: 'thin' } })]
f = run(portrait(() => ({}), { theories }))
assert.deepEqual([f.body, f.mind, f.goals, f.links].map(l => l.map(x => x.id)), [[], [], [], ['across', 'in']], 'one still being checked is only in Synthesize')
assert.deepEqual(run(portrait(() => ({}), { theories: [t('in', 'bed', 'energy', { verdict: 'held' })] })).body.map(x => x.id), ['in'], 'a checked one inside one blob belongs to it')
assert.deepEqual(f.before.links.map(x => x.id).sort(), ['gone', 'thin', 'was'], 'what didn’t hold up, or isn’t so lately, is kept apart')
assert.ok(['body', 'mind', 'goals'].every(k => !f.before[k].length), 'and one never checked is not under a blob’s More')
assert.deepEqual(run(portrait(() => ({}), { theories }), { feedback: { across: 'no', in: 'hide' } }).links.length + 0, 0, 'one you put away is nowhere')

// A change takes the place of the average it is about.
f = run(portrait(() => ({ mood: 4 }), { changes: [{ key: 'mood', now: 4, before: 3, head: 'Your mood has been higher this week.', text: '4 beside 3', n: 6, nBefore: 20 }] }))
assert.deepEqual(f.mind.map(x => x.id), ['change:mood'])

// Apps, songs, goals: the most, with its own number.
const s = (i, h, m, app) => ({ app, s: new Date(2026, 11, 20 - i, h).getTime(), e: new Date(2026, 11, 20 - i, h, m).getTime() })
f = run(none, { sessions: [s(1, 9, 30, 'Mail'), s(2, 9, 50, 'Maps'), s(20, 9, 59, 'Old')], plays: [1, 2, 3].map(i => ({ at: new Date(2026, 11, 20 - i, 9).getTime(), artist: 'Band', track: i < 3 ? 'Slow' : 'Quick' })),
  goalTime: { known: true, progress: [{ id: 'goal:a', head: 'You recorded 1h 30m toward Chemistry.', sub: 'Problem set. On 2 of the last 7 days.', glance: ['Chemistry', '1h 30m', 'this week'] }] } })
assert.deepEqual(f.mind.map(x => x.head), ['Slow, by Band, played 2 times.', 'Maps was your most used app, 50 min.'])
assert.deepEqual(f.goals.map(x => x.head), ['You recorded 1h 30m toward Chemistry.'])
assert.equal(run(none, { sessions: [s(1, 9, 40, 'Bloom')] }).mind.length, 0, 'Bloom’s own time open isn’t your most used app when it is all there is')
// Work, places and changes in them are kept for More, never one of Goals' own lines, and nothing is counted as "done".
f = run(portrait(() => ({ work: 200, done: 5 })), { stops: [{ name: 'Library', start: new Date(2026, 11, 19, 9).getTime() }] })
assert.ok(f.goals.length === 2 && f.goals.every(x => x.aside) && glanceOf(f.goals, 40) === null && !/finished|done/.test(text(f)), text(f))

// A link from the mood records, but not a first guess, and not twice.
const ms = (i) => new Date(2026, 11, 20 - i, 12).getTime(), link = { id: 'link-move', first: ms(22), last: ms(1), days: 4, nWith: 6, nWithout: 20, level: 4, factor: 'move', sure: 'early pattern', basis: '6 moods on 4 days, against 20', text: 'You rated your mood 4.2/5 on average within 6 hours after climbing or a workout, compared with 3.1/5 at other times.', withMean: 4.2, withoutMean: 3.1, diff: 1.1 }
assert.match(run(none, { links: [link] }).links[0].head, /^Your moods were higher within 6 hours after climbing or a workout\.$/)
f = run(none, { links: [link, { ...link, id: 'link-music', factor: 'music' }] })
assert.ok(f.mind.length === 0 && f.links.length === 2, 'early evidence is never one of a blob’s lines, wherever it is from')
assert.equal(f.links[0].sub, 'Early evidence, Nov 28 to Dec 19. 4.2 of 5 across 6 moods on 4 days, and 3.1 across the 20 at other times.')
f = run(portrait(i => ({ mood: 3 }), { helped: { rows: [{ name: 'Exercise', with: { dates: [key(9), key(4)] }, without: { dates: [key(12)] }, text: 'Counts.' }] } }))
assert.ok(f.mind.every(x => !/^helped/.test(x.id)) && f.links[0].sub === 'Early evidence, Dec 8 to Dec 16. Counts.', text(f))
// Only that: the first thing is what was recorded.
f = run(portrait(i => ({ mood: 3 }), { theories: [t('across', 'moved', 'mood')] })); assert.equal(firstThing({ portrait: portrait(() => ({}), { theories: [t('across', 'moved', 'mood')] }), facts: f }).title, 'You rated your mood 3 of 5 on average.')
assert.equal(run(none, { links: [{ ...link, sure: 'first guess' }] }).links.length, 0)
assert.deepEqual(run(portrait(() => ({}), { theories: [t('across', 'moved', 'mood', { lag: 0 })] }), { links: [link] }).links.map(x => x.id), ['across'])

// Words in a blob are never cut short: the first that fit, or none.
assert.deepEqual(glanceOf([{ glance: ['A very long name', '3h'] }, { glance: ['Mood 4/5', 'this week'] }], 10), ['Mood 4/5', 'this week'])
assert.equal(glanceOf([{ glance: null }], 10), null)
assert.deepEqual([glanceOf([{ glance: ['Laundry', '3h', 'this week'] }], 12), glanceOf([{ glance: ['Laundry', '12h 30m', 'this week'] }], 12), glanceOf([{ glance: ['Laundry', '12h 30m', 'this week'] }], 9)], [['Laundry', '3h this week'], ['Laundry', '12h 30m', 'this week'], null], 'the time it covers is always said, on its own line when there is no room beside the number')
assert.deepEqual([18, 11, 8].map(n => glanceOf([{ glance: ['Grant application form', '3h', 'this week'] }], n)), [['Grant application', 'form', '3h this week'], null, null], 'a long name goes over two lines, or isn’t used')
// Goals always names what the progress was on, cut short when it has to be.
assert.deepEqual([18, 14, 10].map(n => goalGlance([{ glance: ['Duet development', '4h 12m', 'this week'] }], n)), [['Duet development', '4h 12m this week'], ['Duet developm…', '4h 12m', 'this week'], ['Duet deve…', '4h 12m', 'this week']])
assert.deepEqual([goalGlance([{ glance: ['Chemistry', '3h', 'this week'] }], 10), goalGlance([{ glance: ['At work', '3 of 7 days'], aside: true }], 10), goalGlance([], 10)], [['Chemistry', '3h', 'this week'], null, null])
// Every one of them says over what time.
for (const x of ['body', 'mind', 'goals'].flatMap(k => [...seen[k]])) if (x.glance) assert.match(x.glance.join(' '), /this week$|in (28|60) days$|of (7|28) days$/, x.id)
console.log('What each blob says: all passed')
