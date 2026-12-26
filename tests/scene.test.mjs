// What the pictures on Insights are drawn from: made-up check-ins, and where each picture goes.
import assert from 'node:assert/strict'
import { bodyScene, boxOf, goalScene, guessRows, moodScene, pack, stageOf, twoLines } from '../src/lib/scene.js'
const today = '2026-12-20', key = (i) => { const d = new Date(2026, 11, 20 - i, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const c = (i, mood, more = {}) => ({ date: key(i), ts: `${key(i)}T12:00:00`, mood, ...more })
// ── Moods: counted, most first, this week when there are 3, the feelings with the mood they came with ──
const m = moodScene([c(0, 4, { emotions: ['hope'] }), c(1, 4, { emotions: ['hope', 'anxiety'] }), c(2, 2, { emotions: ['anxiety', 'anxiety', 'nothing-known'] }), c(3, 4), c(20, 1)], today)
assert.deepEqual([m.name, m.moods.map(x => [x.v, x.n]), m.feelings.map(x => [x.id, x.n, x.v])], ['This week', [[4, 3], [2, 1]], [['anxiety', 2, 3], ['hope', 2, 4]]])
assert.deepEqual(moodScene([c(1, 3), c(20, 5)], today).moods.map(x => x.v), [3, 5], 'too few this week: the last 28 days, and a tie goes to the latest')
assert.deepEqual(moodScene([c(40, 3)], today).moods, [])
// ── Body: levels only from answers given, your usual only with enough before ──
const b = bodyScene({ checkins: [c(1, 3, { energy: 3 }), c(2, 3, { energy: 4 }), c(3, 3, { health: 2 })], episodeDays: [{ id: 'fx-migraine', name: 'Migraine', dates: [key(1), key(5)] }], effects: [{ id: 'fx-migraine', icon: 'brain', color: '#B5838D' }], today })
assert.deepEqual([b.energy.v, b.energy.usual, b.health.v, b.symptoms], [4, null, 2, [{ kind: 'symptom', id: 'fx-migraine', name: 'Migraine', n: 2, icon: 'brain', color: '#B5838D' }]], 'an old energy of 3 left alone is not an answer')
assert.equal(bodyScene({ checkins: Array.from({ length: 20 }, (_, i) => c(i, 3, { energy: i < 7 ? 2 : 4 })), today }).energy.usual, 4)
assert.deepEqual(bodyScene({ checkins: [], today }), { energy: null, health: null, symptoms: [] })
assert.deepEqual(goalScene([{ id: 'goal:a', mins: 90, glance: { name: 'Chemistry' } }]), [{ kind: 'goal', id: 'goal:a', name: 'Chemistry', mins: 90, icon: null }])
// ── Places: inside, never over each other, the biggest first and biggest ──
for (const [w, h] of [[292, 190], [366, 240], [406, 300], [150, 150]]) for (const n of [1, 2, 5, 9]) {
  const out = pack(Array.from({ length: n }, (_, i) => ({ id: i, size: 1 / (i + 1), label: 'Contentment' })), w, h)
  assert.ok(out.length >= Math.min(n, 2) && out[0].id === 0 && out.every(o => o.s <= out[0].s && o.s >= 34), `${n} in ${w}x${h}`)
  for (const o of out) { const q = boxOf(o, o.s); assert.ok(o.x - q.w / 2 >= 0 && o.x + q.w / 2 <= w && o.y - q.h / 2 >= 0 && o.y + q.h / 2 <= h)
    for (const p of out) if (p !== o) assert.ok(Math.abs(o.x - p.x) >= (o.w + p.w) / 2 || Math.abs(o.y - p.y) >= (o.h + p.h) / 2, 'not over each other') }
}
assert.deepEqual(pack([], 100, 100), [])
// ── Guesses: the days behind it, and only earlier ones that could be checked ──
const g = guessRows({ predictions: [{ kind: 'phone', lo: 60, hi: 90 }, { kind: 'mood', lo: .4, hi: 5.6 }], records: [{ date: key(2), mood: 3, phone: null }, { date: key(1), mood: 4, phone: 70 }], past: [{ date: key(0), items: [{ kind: 'mood', hit: true }] }, { date: key(1), items: [{ kind: 'mood', hit: false }, { kind: 'phone', hit: null }] }, { date: key(2), items: [{ kind: 'mood', hit: true }] }], today })
assert.deepEqual(g.map(x => [x.kind, x.lo, x.hi, x.days.length, x.tried.map(t => t.hit)]), [['mood', 1, 5, 2, [true, false]], ['phone', 60, 90, 1, []]], 'today isn’t over, so it isn’t judged')
assert.deepEqual([stageOf({ verdict: 'held' }, 4), stageOf({ soFar: { with: 9, without: 2 } }, 4), stageOf({}, 4)], [{ at: 2, part: 1 }, { at: 1, part: .75 }, { at: 0, part: 0 }])
// ── Everything else, a row each: a day with nothing known isn't a 0, one day isn't a row, and only what was recorded is there ──
const { dayRows } = await import('../src/lib/scene.js')
const R = dayRows({ today, table: [{ date: key(1), quiet: 420, moved: 1, phone: 90, 'did:learning': 1 }, { date: key(2), quiet: 380, moved: 0, phone: null, 'did:learning': 1 }, { date: key(3), phone: 30 }, { date: key(20), moved: 1 }], plays: [1, 1, 2].map(i => ({ track: 'x', at: Date.parse(key(i) + 'T12:00:00') })), symptoms: [{ id: 'fx-migraine', name: 'Migraine', icon: 'brain', dates: [key(1), key(4)] }, { id: 'old', name: 'Old', dates: [key(30), key(31)] }] })
assert.deepEqual([R.body, R.mind, R.goals].map(l => l.map(r => r.id)), [['fx:fx-migraine', 'quiet'], ['phone', 'songs'], ['did:learning']])
assert.ok(R.body.concat(R.mind).every(r => r.days.length === 14)); assert.deepEqual([R.mind[0].days.at(-3).v, R.mind[0].days.at(-2).v, R.mind[1].days.at(-2).v], [null, 90, 2])
assert.deepEqual(dayRows({ today }), { body: [], mind: [], goals: [] })
// The longest names go on two lines, and all fit side by side on a small phone.
assert.equal(twoLines('Exercise'), 'Exercise'); assert.equal(twoLines('Longer overnight phone inactivity'), 'Longer overnight\nphone inactivity')
{ const names = ['Longer overnight phone inactivity', 'More time watching video', 'More time on phone', 'Late phone use', 'Helping others'], got = pack(names.map((n, i) => ({ id: n, size: 1 - i * .1, label: twoLines(n), sub: 'previous day' })), 288, 250, { most: 104, least: 36, gap: 8, tap: 44 })
  for (const [n, h] of [[2, 164], [3, 220]]) assert.equal(pack(names.slice(0, n).map((x, i) => ({ id: x, size: 1 - i * .1, label: twoLines(x), sub: 'previous day' })), 288, h, { most: 104, least: 36, gap: 8, tap: 44 }).length, n)
  assert.equal(got.length, 5); assert.ok(got.every(g => g.x - g.w / 2 >= 0 && g.x + g.w / 2 <= 288 && g.h >= 44)) }
console.log('scene ok')
