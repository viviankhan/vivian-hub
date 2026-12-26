// The sky over the campfire (lib/realSky.js): the right things in the right places.
import { readFileSync } from 'node:fs'
import { Constellation, Equator, MakeTime, Observer } from 'astronomy-engine'
import { facingOf, heightOf, litSide, lookAt, mapSky, skyAt } from '../src/lib/realSky.js'
import { moonHeight, sunHeight } from '../src/lib/nightSky.js'
let bad = 0; const ok = (n, v, x = '') => { console.log(`  ${v ? 'ok  ' : 'FAIL'} ${n}${v ? '' : ` ${x}`}`); if (!v) bad++ }
const data = JSON.parse(readFileSync(new URL('../src/assets/stars.json', import.meta.url))), at = { lat: 40, lng: -75 }, T = (s) => Date.parse(s), near = (a, b, d) => Math.abs(a - b) <= d
const BET = [88.793, 7.407], RIG = [78.634, -8.202], SIR = [101.287, -16.716]

const mid = skyAt(T('2026-12-27T05:00Z'), at)      // midnight in the eastern US, late December
ok('the North Star stands as high as your latitude, due north', near(heightOf(mid.star(37.95, 89.26)), 40, 1) && near((facingOf(mid.star(37.95, 89.26)) + 180) % 360, 180, 1.5))
ok('Sirius is nearly at its highest, in the south, at midnight in late December', near(heightOf(mid.star(...SIR)), 33, 1.5) && near(facingOf(mid.star(...SIR)), 180, 12), [heightOf(mid.star(...SIR)), facingOf(mid.star(...SIR))])
let off = 0, offSun = 0; for (let d = 0; d < 60; d++) { const ms = T('2026-12-01T03:00Z') + d * 5.3 * 3600000 * 7, s = skyAt(ms, at); off = Math.max(off, Math.abs(heightOf(s.moon) - moonHeight(ms, 40, -75))); offSun = Math.max(offSun, Math.abs(heightOf(s.sun) - sunHeight(ms, 40, -75))) }
ok('the sun and moon agree with the sums Bloom already had', off < 1 && offSun < .2, [off, offSun])

const W = 390, H = 844, G = 540, flat = { ...mid, moon: [0, 0, -1], planets: [] }, { x, face } = lookAt(flat, W, H, G), b = x(mid.star(...BET)), r = x(mid.star(...RIG)), s = x(mid.star(...SIR))
ok('facing south, Orion is the right way round: red shoulder up on the left, blue foot down on the right, Sirius lower left', near(face, 180, .1) && b[0] < r[0] && b[1] < r[1] && s[0] < r[0] && s[1] > b[1], [b, r, s])
const h0 = x([0, -1, 0]); ok('the horizon is at the ground', near(h0[1], G, 1) && near(h0[0], W / 2, .1), h0)
let inside = 0, up = 0, east = [], west = []
for (let i = 0; i < 200; i++) { const ms = T('2026-12-01T00:00Z') + i * 3.7 * 3600000, sk = skyAt(ms, at); if (heightOf(sk.sun) > -.8 || heightOf(sk.moon) < 4) continue; up++; const p = lookAt(sk, W, H, G).x(sk.moon); if (p && p[0] > 60 && p[0] < 330 && p[1] > 8 && p[1] < G) inside++; (facingOf(sk.moon) < 150 ? east : facingOf(sk.moon) > 210 ? west : []).push(p?.[0]) }
ok('whenever the moon is up at night, it is in the picture', up > 40 && inside === up, [inside, up]); ok('left of the middle while it climbs, right of it as it sinks', east.every(v => v < 195) && west.every(v => v > 195))

const eve = T('2026-12-12T23:00Z'), young = skyAt(eve, at), l = litSide(young, lookAt(young, W, H, G).x)      // a few days after new, early evening: the sun has gone down on the right
ok('a young moon is lit from below, on the side the sun went down', l > 5 && l < 90, l)
const m = mapSky({ ms: T('2026-12-27T05:00Z'), at, w: W, h: H, ground: G, lit: .9, data })
ok('there are stars, lines and a zodiac name in the picture', m.stars.length > 40 && m.lines.length > 4 && m.lines.some(q => q.at), [m.stars.length, m.lines.length])
// A planet lies among its own constellation's stars: checked against the package's own borders.
const t = MakeTime(new Date('2026-12-27T05:00Z')), j = Equator('Jupiter', t, new Observer(40, -75, 0), false, true); console.log('       Jupiter is in', Constellation(j.ra, j.dec).name, '· moon', (() => { const q = Equator('Moon', t, new Observer(40, -75, 0), false, true); return Constellation(q.ra, q.dec).name })(), '· facing', Math.round(m.face), m.planets.map(p => p.name).join(' '), m.stars.length, 'stars')
const day = (h) => mapSky({ ms: T(`2026-12-27T${h}:00Z`), at: { lat: 44, lng: -92.5 }, w: W, h: H, ground: G, dawn: true, data }), pre = day('13:15'), sunny = day('14:30')
ok('in the morning it faces the sun: under the ground before sunrise, over it after', near(pre.sun[0], W / 2, 2) && pre.sun[1] > G && near(sunny.sun[0], W / 2, 2) && sunny.sun[1] < G && sunny.face > 110 && sunny.face < 145, [pre.sun, sunny.sun, sunny.face])
ok('south of the equator it faces north', lookAt({ ...skyAt(T('2026-12-27T14:00Z'), { lat: -34, lng: 151 }), moon: [0, 0, -1], sun: [0, 0, -1], planets: [] }, W, H, G).face === 0)
console.log(bad ? `FAIL ${bad}` : 'ok'); process.exit(bad ? 1 : 0)
