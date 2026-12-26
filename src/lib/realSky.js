// src/lib/realSky.js
// ─────────────────────────────────────────────────────────────
// The sky over the campfire as it really is at a moment and a place: every star
// you could see with your own eyes, the constellations, the planets, the moon
// with its lit side towards the sun, and the Milky Way.
//
// Where the sun, moon and planets are comes from the astronomy-engine package.
// The stars and the lines are src/assets/stars.json (from d3-celestial; its
// licence is public/star-map-license.txt). Loaded with the fire, not with Bloom.
//
// The picture faces the moon when it's up, else the brightest planet that's up, else
// the way the zodiac stands highest. The moon is in the middle at its highest and
// towards the side it's on before and after. Pure: tests/realSky.test.mjs.
// ─────────────────────────────────────────────────────────────
import { Equator, Illumination, MakeTime, Observer, RotateVector, Rotation_EQJ_HOR, Rotation_GAL_EQJ, Vector } from 'astronomy-engine'

const RAD = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const PLANETS = [['Mercury', '#e9d9c4'], ['Venus', '#fffbe9'], ['Mars', '#ff9f6e'], ['Jupiter', '#ffeccb'], ['Saturn', '#f4dc9f']]
const onSky = (ra, dec) => new Vector(Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD), null)

// Where things are from where you stand. A place in the sky is [east, north, up].
export function skyAt(ms, at = null) {
  const lat = at?.lat ?? 40, lng = at?.lng ?? -new Date(ms).getTimezoneOffset() / 4
  const t = MakeTime(new Date(ms)), here = new Observer(lat, lng, 0), turn = Rotation_EQJ_HOR(t, here), gal = Rotation_GAL_EQJ()
  const see = (v) => { v.t = t; const h = RotateVector(turn, v), n = Math.hypot(h.x, h.y, h.z); return [-h.y / n, h.x / n, h.z / n] }
  const star = (ra, dec) => see(onSky(ra, dec)), body = (name) => see(Equator(name, t, here, false, true).vec)
  return {
    lat, star, galaxy: (l, b) => { const v = onSky(l, b); v.t = t; return see(RotateVector(gal, v)) },
    sun: body('Sun'), moon: body('Moon'), north: star(0, 90),
    planets: PLANETS.map(([name, color]) => ({ name, color, dir: body(name), mag: Illumination(name, t).mag })),
  }
}
export const heightOf = (d) => Math.asin(clamp(d[2], -1, 1)) / RAD
export const facingOf = (d) => (Math.atan2(d[0], d[1]) / RAD + 360) % 360      // 0 north, 90 east, 180 south

// The picture: w by h, with the ground at `ground` px from the top.
// dawn: a morning picture faces where the sun is coming up, before it does.
// → { x(dir) → [x, y] or null, face }
export function lookAt(sky, w, h, ground, dawn = false) {
  const south = sky.lat >= 0 ? 180 : 0, up = (d, deg) => heightOf(d) > deg
  const planet = sky.planets.filter(p => up(p.dir, 12)).sort((a, b) => a.mag - b.mag)[0]
  const to = up(sky.sun, dawn ? -12 : -.8) ? sky.sun : up(sky.moon, 4) ? sky.moon : planet?.dir || null
  const high = Math.max(40, to ? heightOf(to) - 40 : 40), k = (ground - 26) / (2 * Math.tan(20 * RAD) + 2 * Math.tan(20.5 * RAD)), mid = ground - k * 2 * Math.tan(20 * RAD)
  const from = (face) => {
    const s = Math.sin(face * RAD), c = Math.cos(face * RAD), sh = Math.sin(high * RAD), ch = Math.cos(high * RAD)
    return ([e, n, u]) => {
      const f = (e * s + n * c) * ch + u * sh; if (f < .1) return null
      const q = 2 * k / (1 + f); return [w / 2 + (e * c - n * s) * q, mid - (u * ch - (e * s + n * c) * sh) * q]
    }
  }
  let face = south
  if (to) {
    face = facingOf(to)
    const off = ((face - south + 540) % 360) - 180, want = to === sky.sun ? .5 : .5 + .2 * Math.sin(clamp(off, -90, 90) * RAD)
    for (let i = 0; i < 6; i++) { const p = from(face)(to); if (!p) break; face += clamp((p[0] - w * want) / k / Math.max(.2, Math.cos(heightOf(to) * RAD)) / RAD, -30, 30) }
  }
  return { face: (face + 360) % 360, x: from(face) }
}

// From the moon, which way on the picture its lit side is: degrees clockwise from the right.
export function litSide(sky, x) {
  const m = sky.moon, s = sky.sun, k = .02, a = x(m), n = m.map((v, i) => v + (s[i] - v * (m[0] * s[0] + m[1] * s[1] + m[2] * s[2])) * k), l = Math.hypot(...n), b = a && x(n.map(v => v / l))
  return b ? Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD : 0
}

// How faint a star still shows: a bright moon and a sky not yet dark hide the small ones.
export const faintest = (sky, lit) => 5.2 - (heightOf(sky.moon) > 0 ? .8 * lit * lit : 0) - clamp((heightOf(sky.sun) + 16) / 10, 0, 1) * 2.6

// A star's own colour, from how blue or red it was measured to be.
export const starColor = (bv) => bv < 0 ? '#b9ccff' : bv < .3 ? '#dbe6ff' : bv < .6 ? '#fbf8ff' : bv < 1 ? '#fff0d2' : bv < 1.4 ? '#ffdcae' : '#ffc08c'

// Everything on the picture, in px. `data` is stars.json.
export function mapSky({ ms, at, w, h, ground, lit = 0, dawn = false, data }) {
  const sky = skyAt(ms, at), view = lookAt(sky, w, h, ground, dawn), { x } = view, dim = faintest(sky, lit), on = (p, m = 20) => p && p[0] > -m && p[0] < w + m && p[1] > -m && p[1] < ground + 40
  const stars = [], S = data.stars
  for (let i = 0; i < S.length && S[i + 2] / 10 <= dim; i += 4) { const d = sky.star(S[i] / 100, S[i + 1] / 100), p = d[2] > 0 && x(d); if (on(p)) stars.push({ x: p[0], y: p[1], mag: S[i + 2] / 10, color: starColor(S[i + 3] / 10) }) }
  const lines = data.lines.map(([name, parts]) => {
    let all = 0, seen = [], d = ''
    for (const l of parts) { let pen = false; for (let i = 0; i < l.length; i += 2) { const v = sky.star(l[i], l[i + 1]), p = v[2] > 0 && x(v); all++; if (!p || !on(p, 160)) { pen = false; continue } if (on(p, 0)) seen.push(p); d += `${pen ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`; pen = true } }
    const mean = (k) => seen.reduce((s, p) => s + p[k], 0) / seen.length
    return { name, d, at: name && seen.length > all / 2 ? [mean(0), mean(1)] : null, seen: seen.length }
  }).filter(l => l.seen)
  const planets = sky.planets.map(p => ({ name: p.name, color: p.color, mag: p.mag, at: p.dir[2] > 0 ? x(p.dir) : null })).filter(p => on(p.at) && p.mag < dim)
  const river = []
  for (let l = 0; l < 360; l += 3) for (const b of [-5, 0, 5]) {
    const r = Math.abs(Math.sin(l * 12.9 + b * 4.1) * 43758.5) % 1, d = sky.galaxy(l + r * 3, b + (r - .5) * 5), p = d[2] > 0 && x(d); if (!on(p, 80)) continue
    river.push({ x: p[0], y: p[1], r: w * (.09 + r * .07), a: (.35 + .65 * ((1 + Math.cos(l * RAD)) / 2) ** 1.5) * (b ? .6 : 1) * (.55 + r * .45) })
  }
  const m = sky.moon[2] > 0 ? x(sky.moon) : null, n = m && x(sky.moon.map((v, i) => v + sky.north[i] * .02)), sun = heightOf(sky.sun) > (dawn ? -12 : -.8) ? x(sky.sun) : null
  return { face: view.face, sunUp: heightOf(sky.sun), stars, lines, planets, river: river.map(q => ({ ...q, a: q.a * clamp((dim - 3.4) / 1.8, 0, 1) })), sun, moon: on(m, 60) ? m : null, lit: litSide(sky, x), north: n ? Math.atan2(n[0] - m[0], m[1] - n[1]) / RAD : 0 }
}

// The stars, the planets and the Milky Way as light on black, for the painted sky (LiveSky.jsx).
export function paintSky(map, w, h, k = 1.5) {
  const el = document.createElement('canvas'); el.width = Math.round(w * k); el.height = Math.round(h * k)
  const c = el.getContext('2d'); c.scale(k, k); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'lighter'
  const glow = (x, y, r, color, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(.35, color + '66'); g.addColorStop(1, color + '00'); c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2) }
  for (const q of map.river) glow(q.x, q.y, q.r, '#5b528c', q.a * .13)
  const dot = (x, y, mag, color) => { const b = clamp((5.6 - mag) / 6, .08, 1.3), r = .7 + b * 1.5; glow(x, y, r * 1.5, color, clamp(.38 + b * .9, 0, 1)); if (mag < 2.4) glow(x, y, r * 6, color, .1 + b * .16) }
  for (const s of map.stars) dot(s.x, s.y, s.mag, s.color)
  for (const p of map.planets) dot(p.at[0], p.at[1], Math.min(1.4, p.mag) - .8, p.color)
  return el
}
