// The one-tap OwnTracks setup link (src/lib/owntracks.js).
import assert from 'node:assert/strict'
import { owntracksSetupLink, regionsFrom } from '../src/lib/owntracks.js'
const url = 'https://x.supabase.co/functions/v1/place-hook?k=ab12~z>'
const read = link => { assert.match(link, /^owntracks:\/\/\/config\?inline=[A-Za-z0-9]+$/); return JSON.parse(Buffer.from(link.split('inline=')[1], 'base64').toString('utf8')) }
const places = [{ name: 'Home', lat: 44.0121, lng: -92.4802 }, { name: 'Café “Nöe” 🌸?', lat: 44.02, lng: -92.47, radius: 40 }, { name: 'Home', lat: 45, lng: -93, radius: 400 }, { name: '', lat: 1, lng: 1 }]
const c = read(owntracksSetupLink(url, places))
assert.deepEqual([c._type, c.mode, c.url, c.auth, c.tid], ['configuration', 3, url, false, 'me'])
assert.ok(!('monitoring' in c), 'how often it reports is left alone')
assert.deepEqual(c.waypoints.map(w => [w.desc, w.rad]), [['Home', 150], ['Café “Nöe” 🌸?', 100], ['Home 2', 400]])
assert.deepEqual([c.waypoints[0]._type, c.waypoints[0].lat, c.waypoints[0].lon], ['waypoint', 44.0121, -92.4802])
assert.equal(new Set(c.waypoints.map(w => w.tst)).size, 3)
assert.equal(regionsFrom([places[1], places[0]])[1].tst, c.waypoints[0].tst, 'the same place keeps its number')
assert.ok(!('waypoints' in read(owntracksSetupLink(url))), 'no saved places: the regions there are left alone')
assert.equal(regionsFrom(Array.from({ length: 40 }, (_, i) => ({ name: 'P' + i, lat: i, lng: i }))).length, 18)
for (let n = 0; n < 60; n++) read(owntracksSetupLink(url + 'é'.repeat(n % 4) + 'a'.repeat(n), places))
console.log('owntracks: all passed')
