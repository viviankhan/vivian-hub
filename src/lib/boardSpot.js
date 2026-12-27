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

// How a card hangs: its lean, and which way its tape leans (always in the middle). It comes from the note's
// own id, so each card differs and none of them moves by itself. The tape leans only a
// little, up to 7 degrees either way as you see it (the card's own lean is taken off). Flat now and then is fine. `inColumns` leans less, to fit.
const spin = (id, salt) => { let h = 2166136261; for (const c of salt + id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 4294967296 }
export function hangOf(t, inColumns = false) {
  const id = String(t.id), side = salt => spin(id, salt) < .5 ? -1 : 1
  const rot = Number.isFinite(t.rot) && t.rot ? t.rot : side('lean') * spin(id, 'far') * 7
  const lean = Math.sign(rot) * (inColumns ? 1.2 + Math.min(7, Math.abs(rot)) * .3 : 1.6 + Math.min(7, Math.abs(rot)) * .7)
  return { lean, tape: side('tape') * spin(id, 'angle') * 7 - lean }
}

// Sorted notes in two columns. Each goes in the column with more room, so the order still
// reads from the top down when one note is long. Heights are a guess, in lines of a card.
const linesOf = (t) => 4 + Math.min(11, (t.text || '').split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 18)), 0)) + (t.photos?.length || t.photo ? 5 : 0)
export function twoColumns(notes = []) {
  const cols = [[], []], tall = [0, 0]
  for (const t of notes) { const c = tall[1] < tall[0] ? 1 : 0; cols[c].push(t); tall[c] += linesOf(t) }
  return cols
}
