// src/lib/boardSpot.js
// Where a new note or folder goes on the Thoughts board, in % of its width and
// height. Still scattered, like a pinboard, but it takes the emptiest of a
// handful of random spots, so it doesn't land on top of something and cover its
// buttons. Pure: tested in tests/boardSpot.test.mjs.
const W = 37, H = 27   // about what a note takes up on a phone
export function freeSpot(taken = [], random = Math.random, tries = 60) {
  const pins = taken.filter(t => Number.isFinite(t?.x) && Number.isFinite(t?.y))
  let best = null
  for (let i = 0; i < tries; i++) {
    const spot = { x: 3 + random() * 58, y: 3 + random() * 70 }
    // How far clear of its nearest neighbour: 1 or more means not touching.
    const room = pins.length ? Math.min(...pins.map(t => Math.max(Math.abs(t.x - spot.x) / W, Math.abs(t.y - spot.y) / H))) : 1
    if (!best || room > best.room) best = { ...spot, room }
    if (!pins.length) break
  }
  return { x: best.x, y: best.y }
}
