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
// Leaves, grass and earth by season, as they'd look in daylight: here, and for the ground under the coin jar.
export const TONES = {
  winter: { leaf: [[120, 98, 78]], grass: [[150, 132, 104], [128, 112, 92]], earth: [70, 66, 74] },
  spring: { leaf: [[132, 176, 92], [160, 196, 110], [112, 160, 88]], grass: [[120, 172, 88], [148, 190, 104]], earth: [66, 88, 62] },
  summer: { leaf: [[74, 128, 72], [92, 146, 78], [60, 110, 66]], grass: [[88, 138, 74], [116, 152, 84]], earth: [54, 82, 54] },
  fall: { leaf: [[206, 104, 44], [222, 150, 54], [170, 62, 42], [192, 122, 52]], grass: [[176, 142, 82], [150, 118, 74]], earth: [92, 70, 54] },
}
// The ground under the jar: the season's grass and earth, changed by the weather. Frozen, it's
// white with frost; wet, it's darker and greener; in the sun it's warm, and under cloud it's softer.
// → { grass: [rgb…], earth: rgb, frost 0 to 1 }, rgb 0 to 1.
export function turfNow({ season = 'summer', temp = null, rain = 0, snowing = 0, sun = false } = {}) {
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), t = TONES[season] || TONES.summer, warm = season === 'fall' || season === 'winter'   // straw and gold, never gray
  const frost = snowing ? .8 : temp == null || rain ? 0 : Math.max(0, Math.min(1, (2 - temp) / 6)) * .75
  const look = (c, earth) => { let q = mix(c.map(v => v / 255), [1, 1, 1], earth ? .34 : .1); if (rain) q = mix(q, [.24, .36, .34], .1 + .16 * rain); else if (sun) q = mix(q, [1, .88, .56], .16); else q = mix(q, [.8, .78, .76], .1); return mix(q, [.93, .96, 1], frost * (earth ? .7 : .6)) }
  // The earth is seen through its grass, so it takes that color.
  return { grass: t.grass.map(c => look(warm ? mix(c, [196, 140, 62], .35) : c)), earth: look(warm ? mix(t.grass[0], season === 'fall' ? [214, 158, 74] : [206, 172, 122], .55) : mix(t.earth, t.grass[0], .75), true), frost }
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
