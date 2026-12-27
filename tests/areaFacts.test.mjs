// What each blob says: counts and averages of made-up records, and nothing without one.
import assert from 'node:assert/strict'
import { areaFacts, byLuck, symptomDays, firstThing, glanceOf, goalGlance, wrap } from '../src/lib/areaFacts.js'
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
assert.deepEqual([f.mind[0].head, f.mind[0].sub], ['Your mood has been higher than usual in the last 7 days.', 'Compared with the 4 weeks before, 28 rated days.'])
assert.deepEqual([f.body[0].head, f.body[0].sub], ['Your energy has mostly been steady in the last 28 days.', 'From 2 days you rated it.'])
assert.equal(firstThing({ portrait: portrait(() => ({})), facts: f }).title, 'Your mood has been higher than usual in the last 7 days.', 'with no pattern the first thing is the best record')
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
  goalTime: { known: true, progress: [{ id: 'goal:a', head: 'You recorded 1h 30m toward Chemistry.', sub: 'That was Problem set, on 2 days this week.', glance: { text: '1h 30m toward Chemistry this week', short: 'Chemistry, 1h 30m this week', name: 'Chemistry' } }] } })
assert.deepEqual(f.mind.map(x => x.head), ['Slow, by Band, played 2 times.', 'Maps was your most used app, 50 min.'])
assert.deepEqual(f.goals.map(x => x.head), ['You recorded 1h 30m toward Chemistry.'])
assert.equal(run(none, { sessions: [s(1, 9, 40, 'Bloom')] }).mind.length, 0, 'Bloom’s own time open isn’t your most used app when it is all there is')
// Work, places and changes in them are kept for More, never one of Goals' own lines, and nothing is counted as "done".
f = run(portrait(() => ({ work: 200, done: 5 })), { stops: [{ name: 'Library', start: new Date(2026, 11, 19, 9).getTime() }] })
assert.ok(f.goals.length === 2 && f.goals.every(x => x.aside) && glanceOf(f.goals, 40) === null && !/finished|done/.test(text(f)), text(f))

// A link from the mood records, but not a first guess, and not twice.
const ms = (i) => new Date(2026, 11, 20 - i, 12).getTime(), link = { id: 'link-move', first: ms(22), last: ms(1), days: 5, nWith: 6, nWithout: 20, level: 4, factor: 'move', sure: 'early pattern', basis: '6 moods on 5 days, against 20', text: 'You rated your mood 4.2/5 on average within 6 hours after climbing or a workout, compared with 3.1/5 at other times.', withMean: 4.2, withoutMean: 3.1, diff: 1.1 }
assert.match(run(none, { links: [link] }).links[0].head, /^Your moods were higher within 6 hours after climbing or a workout\.$/)
f = run(none, { links: [link, { ...link, id: 'link-music', factor: 'music' }] })
assert.ok(f.mind.length === 0 && f.links.length === 2, 'early evidence is never one of a blob’s lines, wherever it is from')
assert.equal(f.links[0].sub, 'Early evidence, Nov 28 to Dec 19. Your mood was good on average across 6 moods on 5 days, and okay across the 20 at other times.')
f = run(portrait(i => ({ mood: 3 }), { helped: { rows: [{ name: 'Exercise', with: { of: 5, dates: [key(9), key(4)] }, without: { of: 5, dates: [key(12)] }, text: 'Counts.' }] } }))
assert.ok(f.mind.every(x => !/^helped/.test(x.id)) && f.links[0].sub === 'Early evidence, Dec 8 to Dec 16. Counts.', text(f))
// Only that: the first thing is what was recorded.
f = run(portrait(i => ({ mood: 3 }), { theories: [t('across', 'moved', 'mood')] })); assert.equal(firstThing({ portrait: portrait(() => ({}), { theories: [t('across', 'moved', 'mood')] }), facts: f }).title, 'Your mood has been about the same as usual in the last 7 days.')
assert.equal(run(none, { links: [{ ...link, sure: 'first guess' }] }).links.length, 0)
assert.deepEqual(run(portrait(() => ({}), { theories: [t('across', 'moved', 'mood', { lag: 0 })] }), { links: [link] }).links.map(x => x.id), ['across'])

// Words in a blob are never cut short: the first that fit, or none.
assert.deepEqual(glanceOf([{ glance: 'An extraordinarily long phrase' }, { glance: 'Mood higher than usual' }], 12), ['Mood higher', 'than usual'])
assert.equal(glanceOf([{ glance: null }], 10), null)
assert.deepEqual([24, 14, 6].map(n => wrap('Migraine starts in the mornings', n)), [['Migraine starts', 'in the mornings'], ['Migraine', 'starts in', 'the mornings'], null], 'lines come out even')
assert.deepEqual(glanceOf([{ glance: { text: 'Mood between okay and good this week', short: 'Mood okay to good' } }], 11), ['Mood okay', 'to good'], 'the short way of saying it when the long one doesn’t fit')
// Goals always names what the progress was on, cut short when it has to be.
const duet = [{ glance: { text: '4h 12m toward Duet development this week', short: 'Duet development, 4h 12m this week', name: 'Duet development' } }]
assert.match(goalGlance(duet, 18).join(' '), /^4h 12m toward Duet development this week$/)
for (const n of [14, 12, 10]) { const g = goalGlance(duet, n); assert.ok(g && g.length <= 3 && g.every(x => x.length <= n) && /Duet/.test(g.join(' ')) && /4h 12m/.test(g.join(' ')), JSON.stringify([n, g])) }
assert.deepEqual([goalGlance([{ glance: null, aside: true }], 10), goalGlance([], 10)], [null, null])
// Opened, one shows what it was measured against; a symptom, what its days shared.
{ const at = (i, h) => new Date(2026, 11, 20 - i, h).toISOString(), ep = (id, i, h) => ({ effectId: id, start: at(i, h), end: at(i, h + 1) })
  const effects = [{ id: 'p', name: 'puffy' }, { id: 'b', name: 'Bloated' }], days = [1, 5, 9, 13, 16], r = (id) => ({ id, name: effects.find(e => e.id === id).name, dates: [key(16), key(9), key(1)] })
  const d = symptomDays(r('p'), { episodes: days.flatMap((i, n) => [ep('p', i, 8 + n * 3), ep('b', i, 8)]), effects, table: table(() => ({ mood: 3, energy: 3 })), today })
  assert.deepEqual(d.shared, ['Bloated']); assert.equal(d.times.length, 4); assert.equal(d.times[0].date, key(1)); assert.equal(d.times[0].mins, 60)
  assert.deepEqual(symptomDays(r('p'), { episodes: days.map(i => ep('p', i, 8)), effects, table: table(() => ({ mood: 3 })), today }).shared, [])
  const f = areaFacts({ portrait: portrait(i => ({ energy: i < 7 ? 2 : 4 })), today, now: new Date(2026, 11, 20, 15).getTime() }), e = f.body.find(x => x.id === 'avg:energy')
  assert.deepEqual([e.data.now, e.data.before, e.data.days.length, e.data.base], [2, 4, 7, [key(34), key(7)]]) }
// Three days in common, out of all there is to look at, is luck: nothing is said to go together.
{ const at = (i, h) => new Date(2026, 11, 20 - i, h).toISOString(), effects = [{ id: 'p', name: 'puffy' }, { id: 'b', name: 'Bloated' }]
  assert.deepEqual(symptomDays({ id: 'p', name: 'puffy', dates: [] }, { episodes: [1, 9, 16].flatMap(i => [{ effectId: 'p', start: at(i, 8) }, { effectId: 'b', start: at(i, 9) }]), effects, table: table(() => ({ mood: 3 })), today }).shared, [])
  assert.ok(Math.abs(byLuck(3, 3, 0, 3) - .05) < 1e-9, 'one way in twenty') }
// A blob never gives a count of days or a rating out of 5.
for (const x of ['body', 'mind', 'goals'].flatMap(k => [...seen[k]])) if (x.glance) assert.doesNotMatch(x.glance.text || x.glance, /of (5|7|28)\b|\/5/, x.id)
console.log('What each blob says: all passed')
