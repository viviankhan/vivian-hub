// src/lib/astro.js
// ─────────────────────────────────────────────────────────────
// What the puddle by the campfire reflects: where the sun, moon and planets are
// along the zodiac on the day that's coming, and what they touch in the sky you
// were born under. Vivian (2026-12-28): "The campfire puddle glimpses the coming
// day's horoscope prediction and astrological charts."
//
// The places are real, from the astronomy-engine package. Signs are astrology's
// own (twelve equal parts from the spring equinox), so they are not the
// constellations of the same name overhead (lib/realSky.js). What a place means is
// astrology, said as such: never advice, never a warning, nothing about her records.
//   chartAt(ms)                     → [{ id, lon, back }]   back: going backwards
//   natalOf(birth)                  → { points: [{ id, lon }], asc } or null
//   touches(chart, natal, moons)    → [{ by, to, kind, off, score }], strongest first
//   reading({ date, birth })        → everything the puddle shows
//   moonFacts(ms)                   → { name, lit, next: { name, ms } }
// Loaded with the campfire, not with Bloom. Pure: tests/astro.test.mjs.
// ─────────────────────────────────────────────────────────────
import { Ecliptic, EclipticGeoMoon, GeoVector, Illumination, MakeTime, MoonPhase, SearchMoonPhase, SiderealTime, SunPosition, e_tilt } from 'astronomy-engine'

const RAD = Math.PI / 180, DAY = 86400000, turn = (d) => ((d % 360) + 360) % 360
export const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces']
export const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']
export const signOf = (lon) => SIGNS[Math.floor(turn(lon) / 30)]
export const apart = (a, b) => { const d = Math.abs(turn(a) - turn(b)); return d > 180 ? 360 - d : d }

export function lonOf(id, ms) {
  const t = MakeTime(new Date(ms))
  return id === 'Moon' ? turn(EclipticGeoMoon(t).lon) : id === 'Sun' ? turn(SunPosition(t).elon) : turn(Ecliptic(GeoVector(id, t, true)).elon)
}
export const chartAt = (ms) => BODIES.map(id => { const lon = lonOf(id, ms), step = turn(lonOf(id, ms + DAY / 4) - lon); return { id, lon, back: step > 180 } })

// The sign coming up in the east, which needs the minute and the place.
export function risingAt(ms, lat, lng) {
  const t = MakeTime(new Date(ms)), r = (SiderealTime(t) * 15 + lng) * RAD, e = e_tilt(t).tobl * RAD
  return turn(Math.atan2(Math.cos(r), -(Math.sin(r) * Math.cos(e) + Math.tan(lat * RAD) * Math.sin(e))) / RAD)
}
// A clock time in a place, as a moment. The zone knows what its clocks did that year.
export function momentIn(date, time, zone) {
  const want = Date.parse(`${date}T${time}:00Z`); let ms = want
  for (let i = 0; i < 3; i++) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(ms).map(x => [x.type, +x.value]))
    ms += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
  }
  return ms
}
// Without a time, noon stands in, and what moves too fast to know is left out: the moon and the rising sign.
export function natalOf(birth) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth?.date || '')) return null
  const at = birth.place, exact = !!(birth.time && at?.zone); let ms
  try { ms = momentIn(birth.date, birth.time || '12:00', at?.zone || 'UTC') } catch { return null }
  if (!Number.isFinite(ms)) return null
  const points = BODIES.filter(id => exact || id !== 'Moon').map(id => ({ id, lon: lonOf(id, ms) }))
  const asc = exact ? risingAt(ms, at.lat, at.lng) : null
  return { points: asc == null ? points : [...points, { id: 'Rising', lon: asc }], asc }
}

const KINDS = [[0, 'blend', 'on'], [60, 'soft', 'sextile'], [90, 'hard', 'square'], [120, 'soft', 'trine'], [180, 'hard', 'opposite']]
const FAST = { Moon: 1, Sun: 1.35, Mercury: 1.15, Venus: 1.25, Mars: 1.2, Jupiter: 1, Saturn: .85, Uranus: .6, Neptune: .5, Pluto: .5 }
const DEAR = { Sun: 1.25, Moon: 1.2, Rising: 1.2, Venus: 1.05, Mercury: 1.05, Mars: 1, Jupiter: .7, Saturn: .7, Uranus: .4, Neptune: .4, Pluto: .4 }
const WIDE = (id) => (id === 'Moon' ? 1 : FAST[id] >= 1.1 ? 1.5 : 1)
// moons: where the moon is through the day, as it crosses half a sign in one.
export function touches(chart, natal, moons = []) {
  const out = []
  for (const b of chart) for (const p of natal?.points || []) for (const [deg, kind, word] of KINDS) {
    const off = Math.min(...(b.id === 'Moon' && moons.length ? moons : [b.lon]).map(l => Math.abs(apart(l, p.lon) - deg)))
    if (off <= WIDE(b.id)) out.push({ by: b.id, to: p.id, kind, word, off, score: FAST[b.id] * DEAR[p.id] * (1 - .6 * off / WIDE(b.id)) })
  }
  return out.sort((a, b) => b.score - a.score)
}

// ── The words ─────────────────────────────────────────────────
// Written for Bloom from what astrology has each one stand for.
const YOURS = { Sun: 'what makes you feel like you', Moon: 'your feelings', Mercury: 'how you put things', Venus: 'the people and things you love', Mars: 'your energy', Jupiter: 'your hopes', Saturn: 'what you take seriously', Uranus: 'your independent side', Neptune: 'your imagination', Pluto: 'the deeper stuff', Rising: 'how you come across' }
const SAYS = {
  Moon: { blend: 'The moon passes right over {d}. It may all feel closer for a while.', soft: 'The moon is kind to {d} for a few hours.', hard: 'The moon tugs at {d} for a few hours, then lets go.' },
  Sun: { blend: 'The sun lands on {d}.', soft: 'The sun warms {d}.', hard: 'The sun shines straight at {d}. That can be a lot of light.' },
  Mercury: { blend: 'Words gather around {d}. A good one may turn up.', soft: 'Talk comes easily, and it’s good for {d}.', hard: 'Words and {d} cross wires a little.' },
  Venus: { blend: 'Something sweet settles on {d}.', soft: 'Venus goes easy on {d}. Small pleasures count.', hard: 'Venus wants one thing, and {d} another.' },
  Mars: { blend: 'Mars lights a fire under {d}.', soft: 'Mars gives {d} a push in a good direction.', hard: 'Mars rubs against {d}. Sparks, mostly small ones.' },
  Jupiter: { blend: 'Jupiter makes {d} bigger.', soft: 'Jupiter opens a door for {d}.', hard: 'Jupiter asks a little too much of {d}.' },
  Saturn: { blend: 'Saturn sits down beside {d}. Slow and steady.', soft: 'Saturn holds {d} steady.', hard: 'Saturn leans on {d}. It’s slow, and it does move on.' },
  Uranus: { blend: 'Uranus shakes up {d}. Something may surprise you.', soft: 'A small surprise suits {d}.', hard: 'Uranus makes {d} restless.' },
  Neptune: { blend: 'Neptune puts {d} in soft focus.', soft: 'Neptune lets {d} drift somewhere nice.', hard: 'Neptune fogs up {d} a little.' },
  Pluto: { blend: 'Pluto goes deep into {d}.', soft: 'Pluto quietly feeds {d}.', hard: 'Pluto digs around in {d}.' },
}
const ABOUT = { Sun: 'The day', Moon: 'Moods', Mercury: 'Words', Venus: 'Love and taste', Mars: 'Energy', Jupiter: 'Luck', Saturn: 'Effort', Uranus: 'Surprises', Neptune: 'Dreams', Pluto: 'Deep change', Rising: 'First impressions' }
const LIKE = { Aries: 'quick and direct', Taurus: 'slow and comfortable', Gemini: 'curious and chatty', Cancer: 'close to home', Leo: 'warm and showy', Virgo: 'careful and exact', Libra: 'fair and sociable', Scorpio: 'private and strong', Sagittarius: 'restless and hopeful', Capricorn: 'patient and practical', Aquarius: 'a little apart', Pisces: 'dreamy and soft' }
export const sayTouch = (t) => SAYS[t.by][t.kind].replace('{d}', YOURS[t.to])
export const sayPlace = (id, lon) => `${ABOUT[id]}: ${LIKE[signOf(lon)]}.`
export const nameTouch = (t) => `${t.by} ${t.word} your ${t.to === 'Rising' ? 'rising sign' : t.to}`

// date: the day that's coming, by the clock where you are.
export function reading({ date, birth }) {
  const at = (h) => new Date(`${date}T${String(h).padStart(2, '0')}:00:00`).getTime(), chart = chartAt(at(12)), natal = natalOf(birth)
  const all = touches(chart, natal, Array.from({ length: 15 }, (_, i) => lonOf('Moon', at(8 + i)))), top = all[0] || null, moon = chart[1]
  const best = (id) => all.find(t => t.by === id)
  return {
    natal, turn: natal?.asc ?? 0, top, main: top ? sayTouch(top) : sayPlace('Moon', moon.lon), under: top ? nameTouch(top) : `Moon in ${signOf(moon.lon)}`,
    sky: chart.map(b => ({ ...b, sign: signOf(b.lon), text: best(b.id) ? sayTouch(best(b.id)) : sayPlace(b.id, b.lon), under: `${b.id} in ${signOf(b.lon)}${b.back ? ', going backwards' : ''}` })),
    yours: (natal?.points || []).map(p => ({ ...p, sign: signOf(p.lon), text: sayPlace(p.id, p.lon), under: p.id === 'Rising' ? `${signOf(p.lon)} rising` : `Your ${p.id} in ${signOf(p.lon)}` })),
  }
}

const PHASES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent']
// The four named moments last about a day; between them it's growing or shrinking.
export function moonFacts(ms) {
  const at = MoonPhase(new Date(ms)), near = [0, 90, 180, 270].findIndex(q => apart(at, q) < 6.1), name = near >= 0 ? PHASES[near * 2] : PHASES[Math.floor(at / 90) * 2 + 1]
  const to = at < 174 || at > 354 ? 180 : 0, next = SearchMoonPhase(to, new Date(ms), 30)
  return { name, lit: Math.round(Illumination('Moon', new Date(ms)).phase_fraction * 100), next: next && { name: to ? 'Full' : 'New', ms: next.date.getTime() } }
}
