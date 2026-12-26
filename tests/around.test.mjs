// What tends to come with one thing: bigger for a clearer link, nothing from too few days, and nothing you put away or that didn't hold up.
import assert from 'node:assert/strict'
import { around, daysWith } from '../src/lib/around.js'
const key = (n) => { const d = new Date(2026, 11, 20 - n, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }, today = key(0)
// Exercise always goes with a better mood, people only a little, and video not at all.
const rnd = (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647 })()
const table = Array.from({ length: 80 }, (_, k) => { const i = 80 - k, moved = i % 3 === 0 ? 1 : 0, people = rnd() > .5 ? 1 : 0; return { date: key(i), weekend: i % 7 < 2, moved, people, video: Math.round(rnd() * 100), done: 2, mood: 2.4 + moved * 1.5 + people * .45 + rnd() } })
const a = around('mood', { table, today }), by = (r, d) => [...r.more, ...r.less].find(x => x.driver === d)
assert.equal(a.more[0].driver, 'moved'); assert.equal(a.days, 80)
assert.ok(a.more[0].size > .9 && (!by(a, 'people') || by(a, 'people').size < a.more[0].size), 'a clear link is big, a weak one smaller')
assert.ok([...a.more, ...a.less].every(x => x.size >= 0 && x.size <= 1 && x.nWith >= 5 && x.nWithout >= 5 && ['seen', 'loose'].includes(x.stage)))
assert.equal(a.more[0].stage, 'seen', 'rare by chance, but never checked on later days')
assert.match(a.more[0].head, /^Your mood tends to be better on days you log exercise\.$/)
// What Bloom knows of it already counts here too.
const t = { id: 't:moved>mood:0', driver: 'moved', outcome: 'mood', lag: 0, cut: null }
assert.equal(by(around('mood', { table, today, theories: [{ ...t, verdict: 'held' }] }), 'moved').stage, 'held')
assert.equal(by(around('mood', { table, today, theories: [t] }), 'moved').stage, 'checking')
assert.equal(by(around('mood', { table, today, theories: [{ ...t, verdict: 'dropped' }] }), 'moved'), undefined)
assert.notEqual(by(around('mood', { table, today, feedback: { [t.id]: 'no' } }), 'moved')?.id, t.id)
// How much was logged in all is many things added up, so it is never shown.
assert.ok(!by(around('mood', { table: table.map(r => ({ ...r, done: r.moved ? 9 : 1 })), today }), 'done'))
// Too few days say nothing.
{ const { rows, ...got } = around('mood', { table: table.slice(-8), today }); assert.deepEqual(got, { days: 8, compared: 0, more: [], less: [] }) }
// A symptom: a day with nothing recorded isn't a day without it.
const effects = [{ id: 'fx', name: 'Migraine' }], episodes = table.filter(r => r.moved).map(r => ({ effectId: 'fx', start: r.date + 'T10:00:00' }))
assert.deepEqual(daysWith([{ date: key(1), mood: 3 }, { date: key(2), mood: null, done: null }], { episodes: [{ effectId: 'fx', start: key(5) + 'T10:00:00' }] }).map(r => r['sym:fx']), [0, null])
const s = around('sym:fx', { table, today, episodes, effects }); assert.equal(s.more[0].driver, 'moved'); assert.match(s.more[0].head, /log migraine more often/); assert.ok(!by(s, 'sym:fx'))
assert.match(by(around('mood', { table: table.map(r => ({ ...r, moved: null })), today, episodes, effects }), 'sym:fx').text, /you logged migraine/)
// A feeling, from the check-ins it was tagged in.
const f = around('feel:hope', { table, today, checkins: table.map(r => ({ ts: r.date + 'T12:00:00', emotions: r.moved ? ['hope'] : [] })) }); assert.equal(f.more[0].driver, 'moved'); assert.match(f.more[0].head, /tag hope more often/)
console.log('around ok')
