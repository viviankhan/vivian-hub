// src/lib/ground.js
// What the weather has left on the ground, worked out hour by hour from what
// really fell where you are over the last three days: snow piles up and melts,
// rain makes a puddle that drains, and in spring flowers come up after a shower.
// The jar standing in it is open, so what falls goes in too, and doesn't drain. Leaves
// (fall) and petals (spring) build up over their season.
// The picture is components/Ground.jsx. Pure: tests/ground.test.mjs.
const HOUR = 3600000, clamp = (n) => Math.max(0, Math.min(1, n))
// March to May in the north, September to November in the south.
export const isSpring = (ms, lat = 40) => { const m = new Date(ms).getMonth(); return lat >= 0 ? m >= 2 && m <= 4 : m >= 8 && m <= 10 }
// Leaves from September to November and petals from March to May (the other way round in the
// south): more on the ground every day of it, then gone within three weeks.
// → { what: 'leaf' | 'petal', amount 0 to 1, falling 0 to 1 } or null.
export function leavesNow(ms, lat = 40) {
  const y = new Date(ms).getFullYear()
  for (const [what, month] of [['leaf', lat >= 0 ? 8 : 2], ['petal', lat >= 0 ? 2 : 8]]) {
    const d = (ms - new Date(y, month, 1).getTime()) / 86400000; if (d < 3 || d > 112) continue
    return { what, amount: d <= 91 ? clamp((d - 3) / 72) : clamp(1 - (d - 91) / 21), falling: d <= 91 ? .3 + .7 * Math.sin(Math.PI * d / 91) : 0 }
  }
  return null
}
// → { snow, water, flowers } each 0 to 1, with snowCm and waterMm; or null with no forecast.
export function groundNow(fc, now = Date.now(), lat = 40) {
  const past = (fc?.hours || []).filter(h => h.ms <= now); if (!past.length) return null
  let snow = 0, water = 0, bloom = 0, dryFor = Infinity, jarSnow = 0, jarWater = 0
  for (const h of past) {
    // This hour has only partly happened.
    const part = clamp((now - h.ms) / HOUR), temp = h.temp ?? 5, fell = (h.snow || 0) * part, rain = Math.max(0, (h.wet || 0) - (h.snow || 0) / .7) * part   // 7 cm of snow is about 10 mm of water
    const melt = Math.min(snow, Math.max(0, temp) * .12 * part + rain * .15)
    snow = (snow - melt) * (1 - .006 * part) + fell
    water = (water + melt / .7) * (1 - (temp > 0 ? .13 : .02) * part) + rain
    const thaw = Math.min(jarSnow, Math.max(0, temp) * .12 * part + rain * .15)
    jarSnow = jarSnow - thaw + fell; jarWater = (jarWater + thaw / .7) * (1 - .006 * part) + rain
    if (rain >= .1) dryFor = 0
    else { dryFor += part; if (temp > 2) bloom = dryFor <= 60 ? clamp(bloom + part / 7) : clamp(bloom - part / 12) }
  }
  return { snowCm: snow, waterMm: water, snow: snow < .15 ? 0 : clamp(.16 + Math.sqrt(snow / 18) * .84), water: water < .25 ? 0 : clamp(.14 + Math.sqrt(water / 14) * .86), flowers: isSpring(now, lat) && snow < .15 ? bloom : 0, leaves: leavesNow(now, lat),
    jar: { snow: jarSnow < .15 ? 0 : Math.min(.46, .08 + Math.sqrt(jarSnow / 18) * .38), water: jarWater < .3 ? 0 : Math.min(.5, .05 + Math.sqrt(jarWater / 40) * .45) } }
}
export const hasGround = (g) => !!g && (g.snow > 0 || g.water > 0 || g.flowers > .04 || !!g.leaves || g.jar?.snow > 0 || g.jar?.water > 0)
// Water is a little thick: each column drags on the ones beside it, so a wave stays round and never turns to teeth.
export const calmed = (v) => v.map((q, i) => q + ((v[i - 1] ?? q) + (v[i + 1] ?? q) - 2 * q) * .16)
