// The living map: every mark comes from a record, and nothing is drawn without one. Made-up days.
import assert from 'node:assert/strict'
import { AREAS, SPAN, areaOf, cellsOf, layout, organism, sidesOf, resting, pack } from '../src/lib/organism.js'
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
// ── Places: a day counts when the phone checked in on it ──────
{
  const { checkinStops } = await import('../src/lib/placeStamps.js')
  const home = { name:'Home', lat:45.3929, lng:-87.8417, radius:100 }, work = { name:'Work', lat:45.4229, lng:-87.8717, radius:100 }, far = { lat:45.4641345, lng:-87.9029345 }
  const last = table.slice(-SPAN).map(r => r.date), now = new Date(2026, 11, 20, 23, 30).getTime()
  const ping = (d, h, at, m = 0) => ({ kind:'ping', lat:at.lat, lng:at.lng, at:new Date(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).toISOString() })
  const places = (events) => organism({ table, stops:checkinStops(events, [home, work], { now }) }).areas.find(a => a.id === 'people')
  const gaps = (a) => a.cells.filter(c => c.level == null).map(c => c.date), hours = Array.from({ length:24 }, (_, h) => h), weekend = (d) => [0, 6].includes(new Date(d + 'T12:00:00').getDay())
  assert.equal(places(last.flatMap(d => hours.map(h => ping(d, h, home)))).recorded, 28, '28 days at home, an hour apart')
  assert.deepEqual(gaps(places(last.flatMap(d => hours.map(h => ping(d, h, !weekend(d) && h > 8 && h < 17 ? work : home))))), [], 'work in the week, home at weekends')
  // Three days with nothing from the phone, inside what reads as one long stay.
  const quiet = [last[9], last[10], last[11]]
  assert.deepEqual(gaps(places(last.filter(d => !quiet.includes(d)).flatMap(d => hours.map(h => ping(d, h, home))))), quiet, 'days with no check-in stay empty')
  assert.deepEqual(gaps(places([ping(last[0], 9, home)])), last.slice(1), 'one check-in and then silence is one day, however long it stays open')
  assert.deepEqual(gaps(places([ping(last[0], 9, home), ping(last[27], 9, work)])), last.slice(1, 27), 'and so is a long stay that something ended')
  assert.deepEqual(gaps(places([ping(last[3], 23, home, 50), ping(last[4], 0, home, 10)])), last.filter((_, i) => i !== 3 && i !== 4), 'past midnight counts on both days, by the local clock')
  // Somewhere with no name counts, once a day, and its position goes nowhere.
  const org = organism({ table, stops:checkinStops(last.flatMap(d => [ping(d, 12, far), ping(d, 15, far)]), [home], { now }) })
  assert.equal(org.areas.find(a => a.id === 'people').recorded, 28, 'an unnamed place is still a record')
  assert.ok(!/44\.09|92\.52/.test(JSON.stringify([org, layout(org, 358)])), 'without its position')
  // Stops that don't say which days they were heard from: a night is both its days, a longer one only its first.
  const stop = (a, b, name = 'Home') => organism({ table, stops:[{ name, start:new Date(a).getTime(), end:b && new Date(b).getTime() }] }).areas.find(x => x.id === 'people').recorded
  assert.deepEqual([stop('2026-12-10T22:00', '2026-12-11T06:00'), stop('2026-12-10T22:00', '2026-12-11T00:00'), stop('2026-12-05T22:00', '2026-12-11T06:00'), stop('2026-12-05T22:00', null)], [2, 1, 1, 1])
}
// ── Dense days and lines keep clear of each other ─────────────
{
  // 50 days at the same value: every dot in the row, none on another.
  for (const at of [0, .5, 1]) for (const n of [1, 5, 50, 120]) {
    const { dots, rows } = pack(Array(n).fill(at))
    assert.equal(new Set(dots.map(d => `${d.x},${d.row}`)).size, n, `${n} days at ${at} are ${n} dots`)
    assert.ok(dots.every(d => d.x >= 0 && d.x <= 1 && d.row < rows && Math.abs(d.x - at) < .125), 'inside the row, and nearer their own rating than the next')
  }
  // Every rating at once, with halves between them.
  const mixed = pack(Array.from({ length:90 }, (_, i) => (i % 9) / 8)); assert.equal(new Set(mixed.dots.map(d => `${d.x},${d.row}`)).size, 90)

  // Every set of up to three lines, on every width, with four parts and five.
  const cells = Array.from({ length:28 }, (_, i) => ({ date:'d' + i, level:.8 })), all = AREAS.map(a => ({ ...a, cells, recorded:28 }))
  const at = (ps, w, five = true) => layout({ areas:five ? all : all.filter(a => a.id !== 'love'), links:ps.map(([from, to], i) => ({ id:i, from, to, days:40, n:i + 1 })) }, w)
  const sets = (ids) => { const p = ids.flatMap((a, i) => ids.slice(i + 1).map(b => [a, b])), out = []; p.forEach((x, i) => { out.push([x]); p.slice(i + 1).forEach((y, j) => { out.push([x, y]); p.slice(i + j + 2).forEach(z => out.push([x, y, z])) }) }); return out }
  for (const w of [288, 358, 398]) for (const five of [true, false]) for (const set of sets(all.filter(a => five || a.id !== 'love').map(a => a.id))) {
    const m = at(set, w, five), half = m.tap ? 22 : 11, ks = m.strands.map(s => s.knot), what = `${w} ${five ? 5 : 4} ${set.join(' ')} ${m.tap ? 'to tap' : 'marks'}`
    assert.equal(ks.length, set.length)
    for (const [i, k] of ks.entries()) {
      for (const o of ks.slice(i + 1)) assert.ok(Math.max(Math.abs(k[0] - o[0]), Math.abs(k[1] - o[1])) >= half * 2, `two numbers overlap: ${what}`)
      for (const l of m.lobes) assert.ok(Math.abs(k[0] - l.c[0]) >= half + 44 || Math.abs(k[1] - l.c[1]) >= half + (l.lines.length > 1 ? 32 : 23), `a number is on ${l.id}’s label: ${what}`)
      assert.ok(Math.hypot(Math.max(0, Math.abs(k[0] - m.you[0]) - half), Math.max(0, Math.abs(k[1] - m.you[1]) - half)) >= 23, `a number is on You: ${what}`)
    }
  }
  const three = [['body', 'do'], ['body', 'love'], ['body', 'rhythms']]
  assert.deepEqual([288, 358, 398].map(w => at(three, w).tap), [true, true, true], 'three lines from one part have room to be tapped at every width')
  assert.deepEqual([288, 358].map(w => at([['do', 'love']], w).tap), [false, true], 'these two are too close on the narrowest, so the number is a mark')
}
console.log('The living map: gaps, lines, layout and pictures all passed')
