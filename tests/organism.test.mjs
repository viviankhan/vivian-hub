// The three blobs: size and outline come from records and nothing else. Made-up days.
import assert from 'node:assert/strict'
import { AREAS, SPAN, areaOf, cellsOf, layout, organism, outline, membrane, sidesOf, resting, pack, share } from '../src/lib/organism.js'
const key = (i) => { const d = new Date(2026, 11, 20 - i, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const table = Array.from({ length:60 }, (_, k) => { const i = 59 - k, off = [3, 4, 10].includes(i); return { date:key(i), mood:off ? null : 3 + (i % 3) * .5, bed:off ? null : 1300, phone:off ? null : 120, done:off ? null : 1 + (i % 4) } })
const th = (o) => ({ id:'t', driver:'bed', outcome:'mood', verdict:null, head:'x', evidence:{ withDates:[key(1), key(2)], withoutDates:[key(5), key(6)] }, ...o })
const o = organism({ table, theories:[th(), th({ id:'d', driver:'done', verdict:'dropped' }), th({ id:'s', driver:'phone' }), th({ id:'h', driver:'done', verdict:'held' }), th({ id:'old', driver:'energy', verdict:'held', lately:{ state:'reversed' } })] })
const at = (id) => o.areas.find(a => a.id === id)
assert.deepEqual(AREAS.map(a => a.name), ['Body', 'Mind', 'Goals'])
assert.deepEqual([at('mind').recorded, at('mind').cells.length], [SPAN - 3, SPAN])
assert.equal(at('mind').cells[SPAN - 1 - 3].level, null, 'a missing day is a gap, not a zero')
assert.deepEqual(o.links.map(l => [l.id, l.from, l.to, l.held]), [['h', 'goals', 'mind', true], ['t', 'body', 'mind', false]], 'inside one blob, not held up, or not so lately is not a link; kept ones first')
assert.equal(organism({ table, theories:[th()], hidden:() => true }).links.length, 0, 'nor one you put away')
assert.deepEqual(['bed', 'energy', 'meal:lunch', 'moved', 'dose', 'mood', 'phone', 'genre:jazz', 'feel:joy', 'did:people', 'done', 'work', 'did:learning'].map(areaOf), ['body', 'body', 'body', 'body', 'body', 'mind', 'mind', 'mind', 'mind', 'mind', 'goals', 'goals', 'goals'])
// The outline: a circle when every day is the same, out where there is more, in where there is nothing.
const same = outline(Array.from({ length:28 }, () => ({ level:.7 }))); assert.ok(Math.max(...same) - Math.min(...same) < 1e-9)
const lump = outline(Array.from({ length:28 }, (_, i) => ({ level:i < 7 ? 1 : null }))), side = (from, to) => lump.slice(from, to).reduce((a, b) => a + b, 0) / (to - from)
assert.ok(side(4, 14) > side(40, 60) + .1 && Math.max(...lump) === 1 && Math.min(...lump) >= .8, 'the first week is at the top right, and it is where it reaches out')
// The ripple never takes it past its own size, or more than 1.5% from where it is.
for (const t of [0, 1.7, 9]) { const ps = membrane(lump, [0, 0], 100, t, 1).match(/-?[\d.]+ -?[\d.]+/g).filter((_, i) => i % 3 === 0).slice(0, 72).map(x => Math.hypot(...x.split(' ').map(Number))); assert.ok(ps.every((r, i) => r <= 100.1 && Math.abs(r - lump[i] * 98.8) < 1.5)) }
assert.ok(share(0) < share(1) && share(1) < share(10) && share(10) < share(28) && share(28) === 1, 'more days recorded is always bigger')
const none = organism({ table:table.map(r => ({ date:r.date })) }); assert.ok(none.any === 0 && none.areas.every(a => a.recorded === 0))
for (const [w, h] of [[312, 258], [312, 300], [382, 466], [422, 515], [460, 561]]) {
  const some = layout(o, w, h), bare = layout(none, w, h), rest = layout(resting(), w, h)
  for (const m of [some, bare, rest]) {
    assert.ok(m && !/NaN|undefined/.test(JSON.stringify([m.tissue, m.necks, m.blobs.map(b => b.d)])))
    assert.deepEqual(m.blobs.map(b => b.c), some.blobs.map(b => b.c), 'each keeps its place whatever is recorded')
    assert.ok(m.hub.r * 2 >= 82)
    for (const b of m.blobs) {
      assert.ok(b.c[0] - b.r >= 0 && b.c[0] + b.r <= w && b.c[1] - b.r >= 0 && b.c[1] + b.r <= h, `${b.id} fits ${w}x${h}`)
      assert.ok(b.r * 2 >= 60 && Math.hypot(b.c[0] - m.hub.c[0], b.c[1] - m.hub.c[1]) >= b.r + m.hub.r, `${b.id} is clear of Synthesize at ${w}x${h}`)
      for (const c of m.blobs) if (b !== c) assert.ok(Math.hypot(b.c[0] - c.c[0], b.c[1] - c.c[1]) > b.r + c.r)
      assert.equal(b.specks.length, b.recorded || 0, 'one speck a recorded day')
    }
  }
  assert.ok(bare.blobs.every((b, i) => b.r < some.blobs[i].r) && !bare.necks.length)
  assert.deepEqual(some.necks.map(n => [n.id, n.held]), [['body', false], ['mind', true], ['goals', true]], 'joined to the middle only by a link')
}
assert.equal(cellsOf(table, 'mood', 5).filter(c => c.level === null).length, 2)
const s = sidesOf(th(), table); assert.deepEqual([s.lo, s.hi, s.with.length, s.without.length], [1, 5, 2, 2])
assert.equal(sidesOf(th({ outcome:'dose' }), table), null)
// Later days and the first ones stay apart, and a day that didn’t fit is marked.
const later = { withDates:[key(1)], withoutDates:[key(5), key(6), key(7)], against:[], againstWithout:[key(6)] }, l = sidesOf(th({ check:{ days:later } }), table, later)
assert.deepEqual([l.with.length, l.without.length, l.without.filter(x => x.odd).map(x => x.date)], [1, 3, [key(6)]])
// ── Places: a day counts when the phone checked in on it ──────
{
  const { checkinStops } = await import('../src/lib/placeStamps.js')
  const home = { name:'Home', lat:45.3929, lng:-87.8417, radius:100 }, work = { name:'Work', lat:45.4229, lng:-87.8717, radius:100 }, far = { lat:45.4641345, lng:-87.9029345 }
  const bare = table.map(r => ({ date:r.date })), last = table.slice(-SPAN).map(r => r.date), now = new Date(2026, 11, 20, 23, 30).getTime()
  const ping = (d, h, at, m = 0) => ({ kind:'ping', lat:at.lat, lng:at.lng, at:new Date(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).toISOString() })
  const places = (events) => organism({ table:bare, stops:checkinStops(events, [home, work], { now }) }).areas.find(a => a.id === 'goals')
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
  const org = organism({ table:bare, stops:checkinStops(last.flatMap(d => [ping(d, 12, far), ping(d, 15, far)]), [home], { now }) })
  assert.equal(org.areas.find(a => a.id === 'goals').recorded, 28, 'an unnamed place is still a record')
  assert.ok(!/44\.09|92\.52/.test(JSON.stringify([org, layout(org, 358, 420)])), 'without its position')
  // Stops that don't say which days they were heard from: a night is both its days, a longer one only its first.
  const stop = (a, b, name = 'Home') => organism({ table:bare, stops:[{ name, start:new Date(a).getTime(), end:b && new Date(b).getTime() }] }).areas.find(x => x.id === 'goals').recorded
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

}
console.log('organism ok')
