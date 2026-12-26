// The list under the map on Insights → Places: its orders, its search, and the
// link that opens the way there in the device's maps.
import { listed, SORTS } from '../src/lib/travelList.js'
import { directionsUrl } from '../src/lib/placeNames.js'
let bad = 0
const eq = (n, a, b) => { const c = JSON.stringify(a) === JSON.stringify(b); console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : JSON.stringify(a)); if (!c) bad++ }
const HOME = { id: 'p0', name: 'Home', lat: 45, lng: -92, visits: 20, mins: 9000, last: 50 }, NAN = { id: 'p1', name: 'Nan’s House', lat: 46, lng: -92, visits: 2, mins: 900, last: 90 }, CAFE = { id: 'p2', name: 'Café Norte', lat: 45.01, lng: -92, visits: 5, mins: 60, last: 10 }
const places = [HOME, NAN, CAFE], routes = [{ id: 'a', a: HOME, b: CAFE, n: 9, last: 10, far: 1100, mins: 5 }, { id: 'b', a: HOME, b: NAN, n: 2, last: 90, far: 111000, mins: 116 }, { id: 'c', a: NAN, b: CAFE, n: 4, last: 60, far: 110000, mins: null }]
const ids = (rows, o) => listed(rows, { from: HOME, ...o }).map(x => x.row.id).join('')
for (const [sort, want] of [['most', 'acb'], ['least', 'bca'], ['recent', 'bca'], ['oldest', 'acb'], ['far', 'bca'], ['near', 'acb']]) eq(`routes, ${sort}`, ids(routes, { sort }), want)
for (const [sort, want] of [['most', 'p0p2p1'], ['least', 'p1p2p0'], ['recent', 'p1p0p2'], ['oldest', 'p2p0p1'], ['far', 'p1p2p0'], ['near', 'p0p2p1']]) eq(`places, ${sort}`, ids(places, { sort }), want)
eq('every order has its opposite', SORTS.length, 6)
eq('a search finds either end, without the accent or the apostrophe', [ids(routes, { find: 'cafe' }), ids(routes, { find: 'nans' }), ids(routes, { find: 'home nan' }), ids(places, { find: 'CAFÉ' }), ids(places, { find: 'zzz' })], ['ac', 'cb', 'b', 'p2', ''])
eq('and keeps each one’s place in the order', listed(routes, { find: 'nans' }).map(x => x.rank), [2, 3])
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', PIXEL = 'Mozilla/5.0 (Linux; Android 15; Pixel 9)'
eq('on an iPhone, Apple Maps', directionsUrl(45, -92.5, 'car', IPHONE), 'https://maps.apple.com/?daddr=45.000000,-92.500000&dirflg=d')
eq('by bus is transit, and not known is left to Maps', [directionsUrl(45, -92, 'bus', IPHONE).slice(-9), directionsUrl(45, -92, '', IPHONE).includes('dirflg')], ['&dirflg=r', false])
eq('anywhere else, Google Maps', directionsUrl(45, -92.5, 'walk', PIXEL), 'https://www.google.com/maps/dir/?api=1&destination=45.000000%2C-92.500000&travelmode=walking')
if (bad) process.exit(1)
