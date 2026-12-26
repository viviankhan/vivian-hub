// What's around the campfire in sleep mode (components/Campfire.jsx), from the
// date, where you are, what the weather is doing and what has really fallen.
//   campNow({ now, lat, weather, ground, phase }) → numbers for the painter
//     season     winter, spring, summer or fall there (June is winter in the south)
//     fire       how high it burns: low in rain, down to coals in a storm
//     wind       how far it leans, and how much the plants move
//     snow, water, flowers   on the ground, 0 to 1 (lib/ground.js)
//     rain, snowing          coming down now, 0 to 1
//     leaves     falling: only in fall, more in wind
//     fireflies  summer nights, warm and dry
//     out        burnt down to ashes: the same place in the morning
//     light      how much daylight is on it, 0 to 1
// Pure: tests/camp.test.mjs.
export function seasonAt(ms, lat = 40) {
  const names = ['winter', 'spring', 'summer', 'fall'], i = Math.floor(((new Date(ms).getMonth() + 1) % 12) / 3)
  return names[(i + (lat < 0 ? 2 : 0)) % 4]
}
const WET = ['rain', 'ice', 'storm']
export function campNow({ now = Date.now(), lat = 40, weather = null, ground = null, phase = 'night', out = false } = {}) {
  const w = weather || {}, season = seasonAt(now, lat), wet = WET.includes(w.kind), dark = phase !== 'day'
  const snowing = w.kind === 'snow' ? (w.heavy ? 1 : .65) : 0, rain = wet ? (w.heavy || w.kind === 'storm' ? 1 : .6) : 0
  return {
    season, rain, snowing, wind: w.windy ? 1 : w.kind === 'storm' ? .8 : .25,
    out, fire: out ? 0 : w.kind === 'storm' || (rain && w.heavy) ? .3 : rain ? .6 : snowing ? .85 : 1,
    snow: ground?.snow || 0, water: ground?.water || 0, flowers: ground?.flowers || 0,
    leaves: season === 'fall' ? (w.windy ? 1 : .45) : 0,
    fireflies: season === 'summer' && dark && !wet && !w.windy && (w.temp ?? 20) >= 16 ? 1 : 0,
    light: phase === 'day' ? 1 : phase === 'twilight' ? .35 : 0,
  }
}
