// src/lib/nightSky.js
// ─────────────────────────────────────────────────────────────
// What was really in the sky on a given night: the moon's shape, a lunar
// eclipse, a supermoon or a blue moon, and any meteor shower. Drawn by
// components/NightSky.jsx behind the night you slept.
//
// The moon's shape is worked out from the date. Eclipses and supermoons are
// listed (made with the astronomy-engine package, 2025 to 2040); after the list
// runs out the moon still has its right shape, there are just no more of those.
// A shower comes back when the Earth is at the same point of its path, so it is
// found by where the sun is, and is right in any year. How fast each one fades
// either side of its peak is approximate.
// ─────────────────────────────────────────────────────────────
const DAY = 86400000, RAD = Math.PI / 180
const mod = (n, m) => ((n % m) + m) % m
const sin = (d) => Math.sin(d * RAD), cos = (d) => Math.cos(d * RAD)
const days = (ms) => ms / DAY + 2440587.5 - 2451545      // since noon on 1 Jan 2000

// How far round from the sun the moon is: 0 new, 90 first quarter, 180 full, 270 last quarter.
export function moonAngle(ms) {
  const T = days(ms) / 36525
  const D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, m = 134.9633964 + 477198.8675055 * T
  return mod(D + 6.289 * sin(m) - 2.1 * sin(M) + 1.274 * sin(2 * D - m) + .658 * sin(2 * D) + .214 * sin(2 * m) + .11 * sin(D), 360)
}
// The full moon nearest this moment.
export function fullMoonNear(ms) {
  for (let i = 0; i < 6; i++) ms -= (moonAngle(ms) - 180) / 360 * 29.530589 * DAY
  return ms
}

// Where the sun is: its longitude (in today's terms), and how high at a place.
function sunLon(ms) {
  const d = days(ms), g = 357.529 + .98560028 * d
  return mod(280.459 + .98564736 * d + 1.915 * sin(g) + .02 * sin(2 * g), 360)
}
export function sunHeight(ms, lat, lng) {
  const d = days(ms), L = sunLon(ms), tilt = 23.439
  const ra = Math.atan2(cos(tilt) * sin(L), cos(L)) / RAD, dec = Math.asin(sin(tilt) * sin(L)) / RAD
  const hour = 280.46061837 + 360.98564736629 * d + lng - ra
  return Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(hour)) / RAD
}

// How high the moon is at a place, in degrees: good to about a degree. Where it
// is along the sun's path and either side of it, then turned to where you stand.
export function moonHeight(ms, lat, lng) {
  const d = days(ms), M = 357.529 + .98560028 * d, m = 134.963 + 13.064993 * d, F = 93.272 + 13.22935 * d, D = 297.85 + 12.190749 * d, tilt = 23.439
  const L = 218.316 + 13.176396 * d + 6.289 * sin(m) + 1.274 * sin(2 * D - m) + .658 * sin(2 * D) + .214 * sin(2 * m) - .186 * sin(M) - .114 * sin(2 * F)
  const B = 5.128 * sin(F) + .281 * sin(m + F) + .278 * sin(m - F) + .173 * sin(2 * D - F)
  const dec = Math.asin(sin(B) * cos(tilt) + cos(B) * sin(tilt) * sin(L)) / RAD, ra = Math.atan2(sin(L) * cos(tilt) - Math.tan(B * RAD) * sin(tilt), cos(L)) / RAD
  const hour = 280.46061837 + 360.98564736629 * d + lng - ra
  const up = Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(hour)) / RAD
  return up - .95 * cos(up)      // it is near enough that where you stand matters
}

// What is up right now: how high the sun and moon are, and whether it's day,
// twilight (the sun is down but the sky is still light) or night.
export function skyNow(ms, at = null) {
  const lat = at?.lat ?? 40, lng = at?.lng ?? -new Date(ms).getTimezoneOffset() / 4, sun = sunHeight(ms, lat, lng)
  return { sun, moon: moonHeight(ms, lat, lng), phase: sun > -.8 ? 'day' : sun > -12 ? 'twilight' : 'night' }
}

// Deepest moment, how much of the moon goes dark then, and how many minutes
// either side of it the shadow, and the whole red moon, last.
const ECLIPSES = [
  ['2025-03-14T06:59Z', 1, 109, 33], ['2025-09-07T18:12Z', 1, 105, 41],
  ['2026-03-03T11:33Z', 1, 104, 30], ['2026-08-28T04:12Z', .97, 99, 0], ['2028-01-12T04:13Z', .03, 29, 0], ['2028-07-06T18:19Z', .33, 71, 0],
  ['2028-12-31T16:51Z', 1, 105, 36], ['2029-06-26T03:22Z', 1, 110, 51], ['2029-12-20T22:41Z', 1, 107, 27], ['2030-06-15T18:33Z', .47, 73, 0],
  ['2032-04-25T15:13Z', 1, 106, 33], ['2032-10-18T19:02Z', 1, 98, 24], ['2033-04-14T19:12Z', 1, 108, 25], ['2033-10-08T10:55Z', 1, 102, 40],
  ['2034-09-28T02:46Z', .01, 15, 0], ['2035-08-19T01:10Z', .05, 39, 0], ['2036-02-11T22:11Z', 1, 101, 38], ['2036-08-07T02:51Z', 1, 116, 48],
  ['2037-01-31T14:00Z', 1, 99, 32], ['2037-07-27T04:08Z', .85, 97, 0], ['2039-06-06T18:53Z', .93, 90, 0], ['2039-11-30T16:55Z', .98, 103, 0],
  ['2040-05-26T11:44Z', 1, 106, 46], ['2040-11-18T19:03Z', 1, 111, 44],
].map(([at, dark, part, whole]) => ({ at: Date.parse(at.replace('Z', ':00Z')), dark, part, whole }))

// Full moons closer than 360,000 km, the usual line for "supermoon" (there is no official one).
const SUPERMOONS = ['2025-11-05', '2025-12-04', '2026-12-24', '2027-01-22', '2028-02-10', '2028-03-11', '2029-02-28', '2029-03-30', '2029-04-28', '2030-04-18', '2030-05-17', '2030-06-15',
  '2031-06-05', '2031-07-04', '2031-08-03', '2032-07-22', '2032-08-21', '2032-09-19', '2033-09-09', '2033-10-08', '2033-11-06', '2034-10-27', '2034-11-25', '2034-12-25', '2035-12-15', '2036-01-13', '2036-02-11',
  '2037-01-31', '2037-03-02', '2038-03-21', '2038-04-19', '2039-05-08', '2039-06-06', '2040-06-24', '2040-07-24']

// sun: where the sun is at the peak. fade: how fast it thins out a day either
// side. rate: an hour at the peak, under a perfect sky. dec: how far north in
// the sky it comes from, so whether you'd see it from where you are.
const SHOWERS = [
  { name: 'Quadrantid', sun: 283.15, fade: 1.3, rate: 80, dec: 49 },
  { name: 'Lyrid', sun: 32.32, fade: .22, rate: 18, dec: 34 },
  { name: 'Eta Aquariid', sun: 45.5, fade: .08, rate: 50, dec: -1 },
  { name: 'Delta Aquariid', sun: 127.6, fade: .09, rate: 25, dec: -16 },
  { name: 'Perseid', sun: 140, fade: .2, rate: 100, dec: 58 },
  { name: 'Orionid', sun: 208, fade: .12, rate: 20, dec: 16 },
  { name: 'Leonid', sun: 235.27, fade: .39, rate: 12, dec: 22 },
  { name: 'Geminid', sun: 262.2, fade: .39, rate: 150, dec: 33 },
  { name: 'Ursid', sun: 270.7, fade: .61, rate: 10, dec: 76, few: 3 },
]
const FEWEST = 5      // an hour; fewer than this is just an ordinary sky

const sunOnList = (ms) => sunLon(ms) - days(ms) / 365.25 * .01397      // the lists measure from the year 2000

// ms: the middle of the night. s, e: its ends, to tell whether the peak itself fell in it.
export function meteorsOn(ms, lat = 40, s = ms, e = ms) {
  const at = sunOnList(ms), from = sunOnList(s), to = sunOnList(e)
  const up = SHOWERS.map(q => {
    const off = Math.abs(mod(at - q.sun + 180, 360) - 180), high = Math.max(0, sin(90 - Math.abs(lat - q.dec)))
    return { name: q.name, few: q.few || FEWEST, rate: q.rate * high * 10 ** (-q.fade * off), near: off <= .5, peak: mod(q.sun - from, 360) <= mod(to - from, 360) }
  }).filter(q => q.rate >= q.few).sort((a, b) => b.rate - a.rate)
  return up[0] || null
}

const NAMES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent']

// The sky for a night. s, e: when it began and ended; at: { lat, lng } or null
// when Bloom doesn't know where you were (then the clock says roughly where).
export function skyFor(s, e, at = null) {
  const mid = (s + e) / 2
  const lat = at?.lat ?? 40, lng = at?.lng ?? -new Date(mid).getTimezoneOffset() / 4
  const angle = moonAngle(mid), near = (a) => Math.abs(mod(angle - a + 180, 360) - 180) < 6.2      // half a day either side
  const named = [0, 90, 180, 270].findIndex(near)
  const name = NAMES[named >= 0 ? named * 2 : Math.floor(angle / 90) * 2 + 1]
  const lit = (1 - cos(angle)) / 2, full = named === 2
  const moment = full ? fullMoonNear(mid) : 0
  const same = (a, b) => new Date(a).getMonth() === new Date(b).getMonth()
  // An eclipse counts only if the moon was up where you are. In one, the moon is
  // exactly across from the sun: it is up when the sun is down.
  let eclipse = null
  const x = ECLIPSES.find(q => Math.abs(q.at - mid) < DAY / 2)
  if (x) {
    const upIn = (mins) => { for (let k = -4; k <= 4; k++) if (sunHeight(x.at + k / 4 * mins * 60000, lat, lng) < 0) return true; return false }
    if (x.whole && upIn(x.whole)) eclipse = { at: x.at, total: true, dark: 1 }
    else if (upIn(x.part)) eclipse = { at: x.at, total: false, dark: x.whole ? .7 : x.dark }
  }
  return {
    angle, lit, name, south: lat < 0, eclipse,
    supermoon: full && SUPERMOONS.some(d => Math.abs(Date.parse(d + 'T12:00:00Z') - moment) < DAY),
    bluemoon: full && same(moment, fullMoonNear(moment - 29.53 * DAY)),
    meteors: meteorsOn(mid, lat, s, e), placed: !!at,
  }
}

// The same, in words, a line each. clock(ms) → "5:33 AM".
export function skyWords(sky, clock) {
  const plain = /moon$/.test(sky.name) ? sky.name : `${sky.name} moon`
  const moon = /^W/.test(sky.name) ? `${plain}, ${Math.max(1, Math.min(99, Math.round(sky.lit * 100)))}% lit` : [plain, sky.supermoon && 'supermoon', sky.bluemoon && 'blue moon'].filter(Boolean).join(' · ')
  return [
    moon,
    sky.eclipse && `${sky.eclipse.total ? 'Total' : 'Partial'} lunar eclipse · maximum at ${clock(sky.eclipse.at)}`,
    sky.meteors && `${sky.meteors.name} meteor shower${sky.meteors.peak ? ' · at its peak' : sky.meteors.near ? ' · near its peak' : ''}`,
  ].filter(Boolean)
}

// On a night with something special in it, what the picture is and isn't.
export function skyNote(sky) {
  if (!sky.eclipse && !sky.meteors && !sky.bluemoon) return sky.cloud >= 40 ? 'Clouds are from the weather forecast.' : ''
  return `Illustrated night sky, based on the date${sky.placed ? ' and location' : ''}. ${sky.cloud == null ? `${sky.bluemoon ? 'Blue-moon color is artistic; clouds' : 'Clouds'} aren’t included.` : `${sky.bluemoon ? 'Blue-moon color is artistic; clouds' : 'Clouds'} are from the weather forecast.`}`
}
