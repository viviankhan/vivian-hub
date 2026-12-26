// The roads a route follows: unpacking the route finder's line, and which way is taken.
import { unpack, offLine, roadUrl, lookUp } from '../src/lib/roads.js'
let bad = 0
const eq = (n, a, b) => { const c = JSON.stringify(a) === JSON.stringify(b); console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : JSON.stringify(a)); if (!c) bad++ }
const pack = (pts) => { let s = '', la = 0, ln = 0; const one = (v) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { s += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5 } s += String.fromCharCode(v + 63) }; for (const [a, b] of pts) { const x = Math.round(a * 1e5), y = Math.round(b * 1e5); one(x - la); one(y - ln); la = x; ln = y } return s }
eq('the format’s own example', unpack('_p~iF~ps|U_ulLnnqC_mqNvxq`@'), [{ lat: 38.5, lng: -120.2 }, { lat: 40.7, lng: -120.95 }, { lat: 43.252, lng: -126.453 }])
const a = { lat: 45, lng: -87 }, b = { lat: 45, lng: -86.9 }, north = pack([[45, -87], [45.03, -86.95], [45, -86.9]]), south = pack([[45, -87], [44.97, -86.95], [45, -86.9]]), far = [{ lat: 45.2, lng: -86.95 }]
eq('how far a check-in is from a line', [Math.round(offLine([{ lat: 45.03, lng: -86.95 }], unpack(north))), offLine([{ lat: 45.03, lng: -86.95 }], unpack(south)) > 4000], [0, true])
eq('by car, both ends and the other ways there', roadUrl('car', [a, b]), 'https://routing.openstreetmap.de/routed-car/route/v1/driving/-87.00000,45.00000;-86.90000,45.00000?overview=full&geometries=polyline&alternatives=3')
let asked = []
const answers = (f) => { asked = []; globalThis.fetch = async (u) => { asked.push(u); const g = f(u); return { ok: !!g, json: async () => ({ code: 'Ok', routes: g.map(geometry => ({ geometry })) }) } } }
const none = async () => {}
answers(() => [south, north])
eq('the way closest to the check-ins', await lookUp({ a, b, modes: { car: 2 }, track: [{ lat: 45.029, lng: -86.951 }] }, none), north)
eq('no check-ins along the way: the first one offered', await lookUp({ a, b, modes: {}, track: null }, none), south)
eq('on foot, by footpaths', (await lookUp({ a, b, modes: { walk: 3, car: 1 } }, none), asked.at(-1).includes('/routed-foot/')), true)
const round = pack([[45, -87], [45.2, -86.95], [45, -86.9]])
answers((u) => (u.includes('45.20000') ? [round] : [south]))
eq('none close: by way of the check-ins', [await lookUp({ a, b, modes: { car: 1 }, track: far }, none), asked.length], [round, 2])
answers(() => null)
eq('no answer: nothing', await lookUp({ a, b, modes: { car: 1 } }, none), null)
if (bad) process.exit(1)
