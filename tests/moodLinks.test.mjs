// What goes with your mood (src/lib/moodLinks.js): moods after each factor
// against moods at other times, only from when Bloom could see that factor,
// and the break ask that a found link can bring.
import assert from 'node:assert/strict'
import { allMoods, moodPoints, linkFactors, moodLinks, breakAsk, LINK } from '../src/lib/moodLinks.js'
import { careFor } from '../src/lib/care.js'

const at = (date, h, m = 0) => new Date(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime()
const day = (n) => `2026-12-${String(n).padStart(2, '0')}`
const ci = (d, h, mood) => ({ ts: new Date(at(d, h)).toISOString(), mood })

// Mood points from check-ins and journal entries; no mood, no point.
const pts0 = moodPoints({ checkins: [ci(day(1), 9, 4), { ts: 'x', mood: 3 }, ci(day(1), 10, null)], journal: [{ at: new Date(at(day(1), 8)).toISOString(), mood: '2' }, { at: at(day(1), 7), mood: null }] })
assert.deepEqual(pts0.map(p => p.v), [2, 4])

// A mood kept on a journal entry or a task's note is a mood too, once.
const kept = allMoods({ checkins: [ci(day(1), 9, 4)], journal: [{ id: 'a', at: at(day(1), 9, 2), mood: 4 }, { id: 'b', at: at(day(2), 9), mood: 2 }], dayNotes: { x: { date: day(3), time: '20:40:00', mood: 5 }, y: { date: day(3), text: 'no mood' } } })
assert.deepEqual(kept.map(c => [c.date || day(1), c.mood]), [[day(1), 4], [day(2), 2], [day(3), 5]])
assert.equal(moodPoints({ checkins: kept, journal: [{ at: at(day(2), 9), mood: 2 }] }).length, 3, 'never counted twice')

// Tasks: moods an hour after something toward a goal, beside others the same days.
{
  const goals = [{ id: 'art', name: 'Art', words: 'painting', cats: [], projects: [] }], tasks = [], good = [], flat = []
  for (let d = 1; d <= 8; d++) { tasks.push({ title: 'Painting', start: at(day(d), 12), mins: 60 }); for (const [h, v] of [[9, 2], [11, 2], [14, 5], [20, 2]]) { good.push(ci(day(d), h, v)); flat.push(ci(day(d), h, d % 2 ? 2 : 5)) } }
  const f = linkFactors({ tasks, goals, now: at(day(20), 9) })
  assert.deepEqual(moodLinks(moodPoints({ checkins: good }), f).map(l => l.factor), ['goal:art'])
  assert.deepEqual(moodLinks(moodPoints({ checkins: flat }), f), [], 'a good day is not something the task did')
  assert.equal(linkFactors({ tasks: [{ title: 'Climbing', start: at(day(1), 18), mins: 60 }], now: at(day(2), 9) }).find(x => x.id === 'move').spans.length, 1, 'climbing you checked off counts')
}

// Six days: an evening sitting of two hours, then a mood of 2 an hour later;
// a morning mood of 4 with nothing before it.
const sittings = [], checkins = []
for (let d = 1; d <= 6; d++) {
  sittings.push({ s: at(day(d), 19), e: at(day(d), 21), mins: 120 })
  sittings.push({ s: at(day(d), 12), e: at(day(d), 12, 20), mins: 20 })     // short: not long
  checkins.push(ci(day(d), 22, 2), ci(day(d), 9, 4))
}
// A mood from before Bloom could see Claude or ChatGPT isn't "other times".
checkins.push(ci('2026-11-01', 9, 1), ci('2026-11-01', 10, 1), ci('2026-11-01', 11, 1))
const effects = [{ id: 'fx-sleepy', name: 'Sleepy' }, { id: 'fx-calm', name: 'Calm' }]
const F = linkFactors({ sittings, effects, episodes: [{ effectId: 'fx-calm', start: new Date(at(day(2), 8)).toISOString(), end: new Date(at(day(2), 10)).toISOString() }], now: at(day(7), 9) })
assert.equal(F.find(f => f.id === 'ai-long').spans.length, 6, 'only sittings of an hour or more')
assert.equal(F.find(f => f.id === 'tiring').spans.length, 0, 'Calm is not tiring')
const L = moodLinks(moodPoints({ checkins }), F)
const ai = L.find(l => l.id === 'link-ai-long')
assert.ok(ai, 'a link once both sides have moods')
assert.equal(ai.withMean, 2); assert.equal(ai.withoutMean, 4)
assert.equal(ai.nWithout, 5, 'the November moods, and the first morning, are before Bloom could see the apps')
assert.equal(ai.sure, 'early pattern')
assert.equal(ai.text, 'You rated your mood low on average within 3 hours after a Claude or ChatGPT sitting of an hour or more, compared with good at other times.')
assert.equal(ai.level, 4)
for (const l of L) assert.doesNotMatch(l.text, /\b(because|causes?|should|proud|allowed|deserve)\b/i, 'says what was recorded, not why')

// Too little on one side: nothing said.
assert.equal(moodLinks(moodPoints({ checkins: checkins.slice(0, 4) }), F).length, 0)
// A small difference: nothing said.
const flat = sittings.map(x => x.mins >= 60).length && moodLinks(moodPoints({ checkins: checkins.map(c => ({ ...c, mood: 3 })) }), F)
assert.equal(flat.length, 0)

// The break ask: a running sitting of 90 minutes or more, with the link found.
const now = at(day(7), 15, 40)
const running = [...sittings, { s: at(day(7), 14), e: at(day(7), 15, 38), mins: 98 }]
const ask = breakAsk({ links: L, sittings: running, now })
assert.ok(ask)
assert.match(ask.lines[0], /since 2:00 PM, 1h 38m so far/)
assert.match(ask.lines[1], /were low on average, and good at other times \(early pattern/)
assert.equal(breakAsk({ links: L, sittings: running, now: at(day(7), 15) }), null, 'an hour in is not yet')
assert.equal(breakAsk({ links: L, sittings: running, now, feedback: { 'link-ai-long': 'no' } }), null, '"Not me" stops it')
assert.equal(breakAsk({ links: L.map(l => ({ ...l, sure: 'first guess' })), sittings: running, now }), null, 'a first guess is not acted on')
assert.equal(breakAsk({ links: [], sittings: running, now }), null)
assert.equal(breakAsk({ links: L, sittings: running, now: at(day(7), 16, 30) }), null, 'over once the sitting ended')

// Through the Look after me limits.
const today = day(7)
const base = { today, now, hour: 15, breakAsk: ask }
assert.equal(careFor(base).kind, 'break')
assert.equal(careFor({ ...base, on: false }), null, 'the off switch')
assert.equal(careFor({ ...base, hour: 22 }), null, 'not after 10 PM')
assert.equal(careFor({ ...base, hour: 7 }), null, 'not before 8 AM')
assert.equal(careFor({ ...base, answered: { [`care:${today}:a`]: 1, [`care:${today}:b`]: 2 } }), null, 'two a day')
assert.equal(careFor({ ...base, answered: { [`care:${today}:break-off`]: 1 } }), null, '"Not today" for breaks')
assert.equal(careFor({ ...base, saidGoodnight: true }), null)
assert.equal(LINK.breakAfterMins, 90)

console.log('moodLinks: ok')
