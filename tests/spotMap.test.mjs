// The small map in the layers sidebar: which pictures, and where the pins go.
import { spotMap, fitView, between, zoomed, onView, tilesFor } from '../src/lib/spotMap.js'
let bad = 0
const ok = (n, c, x = '') => { console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : x); if (!c) bad++ }
const W = 220, H = 150
const one = spotMap([{ lat: 0.001, lng: 0.001 }], W, H)
ok('one spot: its pin is in the middle, close in', Math.abs(one.pins[0].x - W / 2) < .01 && Math.abs(one.pins[0].y - H / 2) < .01 && one.zoom === 16)
ok('the pictures cover the whole map', Math.min(...one.tiles.map(t => t.left)) <= 0 && Math.min(...one.tiles.map(t => t.top)) <= 0 && Math.max(...one.tiles.map(t => t.left + t.size)) >= W && Math.max(...one.tiles.map(t => t.top + t.size)) >= H)
ok('just east and north of 0, 0 is the picture right and above the middle', one.tiles.some(t => t.url === 'https://tile.openstreetmap.org/16/32768/32767.png' && t.left <= W / 2 && t.left + t.size >= W / 2 && t.top <= H / 2 && t.top + t.size >= H / 2), JSON.stringify(one.tiles))
const two = spotMap([{ lat: 45.42, lng: -87.87 }, { lat: 45.39, lng: -87.84 }], W, H)
ok('a trip: both ends are on it', two.zoom < 16 && two.pins.every(p => p.x > 8 && p.x < W - 8 && p.y > 8 && p.y < H - 8), JSON.stringify(two.pins))
ok('north is up and east is right', two.pins[0].y < two.pins[1].y && two.pins[0].x < two.pins[1].x)
ok('nowhere known: no map', spotMap([], W, H) === null && spotMap([{ lat: NaN, lng: 1 }], W, H) === null)
const here = fitView([{ lat: 45.4, lng: -87.8 }], W, H), at = { x: 40, y: 30 }, closer = zoomed(here, -3, at, W, H), P = { lat: 45.402, lng: -87.803 }
ok('part way: the ends are the two views, and one spot holds still between them', JSON.stringify(between(here, closer, 1)) === JSON.stringify(closer) && between(here, closer, 0).z === here.z && (() => {
  const w = (v) => ({ x: v.x + (at.x - W / 2) / (180 * 2 ** v.z), y: v.y + (at.y - H / 2) / (180 * 2 ** v.z) }), a = w(here), m = w(between(here, closer, .4)); return Math.hypot(a.x - m.x, a.y - m.y) < 1e-9 })())
ok('another step’s pictures cover the same view', (() => { const t = tilesFor(here, W, H, 14); return t[0].size === 720 && Math.min(...t.map(q => q.left)) <= 0 && Math.max(...t.map(q => q.left + q.size)) >= W })())
if (bad) process.exit(1)
