// A new note keeps clear of the ones already on the board (lib/boardSpot.js).
import assert from 'node:assert/strict'
import { freeSpot, hangOf, twoColumns } from '../src/lib/boardSpot.js'
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
let touching = 0
for (let i = 0; i < 500; i++) {
  const s = freeSpot([{ x: 5, y: 5 }, { x: 50, y: 40 }], rnd)
  assert.ok(s.x >= 3 && s.x <= 61 && s.y >= 3 && s.y <= 73)
  if ([[5, 5], [50, 40]].some(([x, y]) => Math.abs(x - s.x) < 37 && Math.abs(y - s.y) < 27)) touching++
}
assert.equal(touching, 0)
const full = Array.from({ length: 40 }, () => ({ x: 3 + rnd() * 58, y: 3 + rnd() * 70 }))
assert.ok(Number.isFinite(freeSpot(full, rnd).x), 'a full board still gives a spot')
assert.ok(Number.isFinite(freeSpot([], rnd).x))
// Sorted notes: read across, and a long one doesn't push the next ones out of order.
const ids = notes => twoColumns(notes).map(c => c.map(t => t.id).join(''))
assert.deepEqual(ids(['a', 'b', 'c', 'd'].map(id => ({ id, text: 'hi' }))), ['ac', 'bd'])
assert.deepEqual(ids([{ id: 'a', text: 'x\n'.repeat(20) }, { id: 'b', text: 'hi' }, { id: 'c', text: 'hi' }, { id: 'd' }]), ['a', 'bcd'])
assert.deepEqual(twoColumns([]), [[], []])
// Every card hangs its own way, left and right, and always the same way.
const hung = Array.from({ length: 60 }, (_, i) => hangOf({ id: 'th-' + (1798392322000 + i), rot: i % 2 ? 3 : -3 }, true))
assert.ok(hung.filter(h => h.tape < 0).length > 15 && hung.filter(h => h.tape > 0).length > 15, 'tape leans both ways')
assert.ok(new Set(hung.map(h => Math.round(h.at))).size > 20, 'tape is not all in one place')
assert.ok(hung.every(h => h.at >= 26 && h.at <= 72 && Math.abs(h.tape) <= 24 && Math.abs(h.lean) <= 3.31))
assert.deepEqual(hangOf({ id: 'th-1' }), hangOf({ id: 'th-1' }))
console.log('10 passed')
