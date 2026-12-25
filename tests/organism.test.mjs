// The living map: every mark comes from a record, and nothing is drawn without one. Made-up days.
import assert from 'node:assert/strict'
import { AREAS, SPAN, areaOf, cellsOf, layout, organism, sidesOf, resting } from '../src/lib/organism.js'
const key = (i) => { const d = new Date(2026, 11, 20 - i, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const table = Array.from({ length:60 }, (_, k) => { const i = 59 - k, off = [3, 4, 10].includes(i); return { date:key(i), mood:off ? null : 3 + (i % 3) * .5, bed:off ? null : 1300, phone:off ? null : 120, done:off ? null : 1 + (i % 4) } })
const th = (o) => ({ id:'t', driver:'bed', outcome:'mood', verdict:null, head:'x', evidence:{ withDates:[key(1), key(2)], withoutDates:[key(5), key(6)] }, ...o })
let o = organism({ table, theories:[th(), th({ id:'d', driver:'done', verdict:'dropped' }), th({ id:'s', driver:'energy' }), th({ id:'h', driver:'moved', verdict:'held' })] })
const at = (id) => o.areas.find(a => a.id === id)
assert.deepEqual([at('body').recorded, at('body').cells.length], [SPAN - 3, SPAN])
assert.equal(at('body').cells[SPAN - 1 - 3].level, null, 'a missing day is a gap, not a zero')
assert.equal(at('people').recorded, 0); assert.equal(at('love'), undefined, 'no part for what you love without records')
assert.deepEqual(o.links.map(l => [l.id, l.from, l.to, l.held]), [['h', 'do', 'body', true], ['t', 'rhythms', 'body', false]], 'dropped and same-part findings aren’t lines; kept ones first')
assert.equal(organism({ table, theories:[th()], hidden:() => true }).links.length, 0, 'one you put away isn’t drawn')
assert.equal(organism({ table, theories:[th({ driver:'people' })] }).links.length, 0, 'nor one to a part with nothing recorded')
for (const w of [288, 358, 398]) for (const love of [false, true]) {
  const genres = love ? Object.fromEntries(table.slice(-9).map(r => [r.date, { by:{ jazz:3 }, total:3, known:3 }])) : {}
  const org = organism({ table, genres, theories:[th()] }), m = layout(org, w)
  assert.equal(org.areas.length, love ? 5 : 4)
  for (const a of m.lobes) {
    assert.ok(a.c[0] - a.R >= 0 && a.c[0] + a.R <= w && a.c[1] - a.R >= 0 && a.c[1] + a.R <= m.height, `${a.id} fits ${w}`)
    assert.ok(a.R * 2 >= 100, 'room for a 14px label, and well over 44px to tap'); assert.ok(Math.hypot(a.c[0] - m.you[0], a.c[1] - m.you[1]) > a.R + 25, `${a.id} is clear of You at ${w}`)
    for (const b of m.lobes) if (a !== b) assert.ok(Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]) > a.R + b.R, `${a.id} and ${b.id} don’t touch at ${w}`)
    assert.equal(a.dots.length, a.recorded, 'one dot a recorded day')
  }
  assert.ok(!/NaN|undefined/.test(JSON.stringify(m)))
}
o = organism({ table:table.map(r => ({ date:r.date })) }); const e = layout(o, 358)
assert.ok(o.any === 0 && e.lobes.every(l => !l.fill && !l.edge.length && !l.dots.length), 'nothing recorded, nothing drawn')
assert.deepEqual(['bed', 'work', 'did:people', 'did:x', 'genre:jazz', 'mood', 'dose'].map(areaOf), ['rhythms', 'people', 'people', 'do', 'love', 'body', 'body'])
assert.equal(AREAS.length, 5)
assert.equal(cellsOf(table, 'mood', 5).filter(c => c.level === null).length, 2)
const s = sidesOf(th(), table); assert.deepEqual([s.lo, s.hi, s.with.length, s.without.length], [1, 5, 2, 2])
assert.equal(sidesOf(th({ outcome:'dose' }), table), null)
// Later days and the first ones stay apart, and a day that didn’t fit is marked.
const later = { withDates:[key(1)], withoutDates:[key(5), key(6), key(7)], against:[], againstWithout:[key(6)] }, l = sidesOf(th({ check:{ days:later } }), table, later)
assert.deepEqual([l.with.length, l.without.length, l.without.filter(x => x.odd).map(x => x.date)], [1, 3, [key(6)]])
// Before the records are in: the same four places, and nothing called empty.
const rest = layout(resting(), 390), bare = layout(organism({ table: table.map(r => ({ date: r.date })) }), 390)
assert.deepEqual(rest.lobes.map(l => [l.id, l.c, l.recorded]), bare.lobes.map(l => [l.id, l.c, null]))
assert.ok(rest.lobes.every(l => !l.dots.length && !l.edge.length && !l.fill) && !rest.strands.length)
console.log('The living map: gaps, lines, layout and pictures all passed')
