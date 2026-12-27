// The test itself: days that are alike in a row must not pass for a link, and a real one must be found.
import assert from 'node:assert/strict'
import { cutOf, findTheories, pairsFor, shuffleP, theoryHead, theoryText } from '../src/lib/scientist.js'

const TODAY = '2026-12-27', key = (n) => { const d = new Date(TODAY + 'T12:00:00'); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, N = () => Math.sqrt(-2 * Math.log(R())) * Math.cos(2 * Math.PI * R())
const days = (effect, alike, n = 60) => { let a = N(), b = N(), was = 0; const out = []
  for (let i = n; i > 0; i--) { const before = a; a = alike * a + Math.sqrt(1 - alike ** 2) * N(); b = alike * b + Math.sqrt(1 - alike ** 2) * N(); out.push({ date: key(i), weekend: i % 7 < 2, phone: 300 + 80 * a, mood: 3 + .8 * (b + effect * (was ? before : 0)) }); was = 1 }
  return out }
const share = (effect, alike, runs) => { let hits = 0; for (let k = 0; k < runs; k++) { const t = days(effect, alike); if (shuffleP(pairsFor(t, { driver: 'phone', outcome: 'mood', lag: 1, cut: cutOf(t.map(r => r.phone)) }), 400) <= .05) hits++ } return hits / runs }
const none = share(0, .7, 200), real = share(.6, .3, 60)
assert.ok(none < .11, `two things that only drift are rarely called linked: ${none}`)
assert.ok(real > .75, `a real one is found: ${real}`)

// A condition is tried by itself, and never beside another condition.
const table = days(0, 0).map((r, i) => ({ ...r, 'sym:x': i % 3 ? 0 : 1, sore: i % 3 ? 0 : 1, well: i % 2, body: 3 + i % 2, quiet: 400 + 60 * (i % 2) }))
Object.assign(table, { names: { 'sym:x': 'Sore knee' }, syms: ['x'], things: [], genres: [] })
const all = findTheories(table, { today: TODAY })
assert.ok(all.tried > 0)
assert.ok(![...all, ...all.others].some(t => t.driver === 'sym:x' && ['sore', 'well', 'body'].includes(t.outcome)))
assert.ok(![...all, ...all.others].some(t => ['phone', 'bed'].includes(t.driver) && t.outcome === 'quiet'), 'never one phone record against itself')
const night = { driver: 'sym:x', driverName: 'Sore knee', outcome: 'quiet', lag: 1, with: 460, without: 400, gap: 60 }
assert.match(theoryHead(night), /the night after you log sore knee/); assert.match(theoryText(night), /^The night after you logged sore knee/)
console.log('scientistTest ok', { none, real })
