// A new note keeps clear of the ones already on the board (lib/boardSpot.js).
import assert from 'node:assert/strict'
import { freeSpot } from '../src/lib/boardSpot.js'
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
console.log('3 passed')
