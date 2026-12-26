// The campfire in sleep mode, and what grows around it (lib/camp.js says what).
// The flame is painted by the phone's graphics chip; the plants, ground, embers
// and whatever is falling are drawn over the sky. Each plant is drawn once in the
// night's colours and once in the fire's, and the second one flickers with it.
// It crackles slowly: every few seconds a handful of sparks. No sound.
// With reduced motion it is one still picture; without WebGL there are only coals.
import { useEffect, useRef } from 'react'

const FLAME = `precision mediump float;
uniform vec2 R; uniform float T, fire, wind, kick;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }
void main(){
  vec2 p = gl_FragCoord.xy / R.y; p.x -= .5 * R.x / R.y; p.y -= .08;
  float tall = .24 + .4 * fire + .05 * kick, y = max(p.y, 0.) / tall;
  float sway = (fbm(vec2(p.x * 2.2 + 4., p.y * 2.6 - T * .62)) - .47);
  float x = p.x + sway * (.1 + y * .3) - wind * y * y * .16;
  float body = 0., heart = 0.;
  // three tongues, the middle one tallest, each breathing on its own
  for (int i = 0; i < 3; i++) { float k = float(i) - 1., s = 1. - abs(k) * (.42 + .16 * sin(T * .5 + k * 2.)) + .1 * sin(T * .83 + k * 4.);
    float v = y / s, w = (.125 - abs(k) * .03) * (.6 + .4 * fire) * pow(max(1. - v, 0.), .72) * (.7 + .5 * smoothstep(0., .22, v));
    float d = abs(x - k * .075 * (1. - y * .6)) / max(w, .001);
    body = max(body, smoothstep(1.15, .25, d) * step(v, 1.)); heart = max(heart, smoothstep(.8, 0., d) * smoothstep(.72, 0., v)); }
  float lick = fbm(vec2(x * 7., p.y * 5. - T * 1.25)); body *= smoothstep(-.15, .5, lick + .42 - y * .62);
  body *= smoothstep(-.06, .05, p.y);
  vec3 c = mix(vec3(.78, .16, .04), vec3(1., .46, .1), smoothstep(.1, .6, body)); c = mix(c, vec3(1., .7, .27), smoothstep(.45, 1.2, body * (.5 + heart))); c = mix(c, vec3(1., .9, .62), heart * heart * .7);
  float a = body * (.45 + .5 * smoothstep(1., .35, y)) * mix(.45, 1., smoothstep(0., .16, y));
  gl_FragColor = vec4(c * a, a * (.55 + .4 * heart));
}`
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
const css = (c, a = 1) => `rgba(${c.map(v => Math.round(v)).join(',')},${a})`
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
const pick = (list, r) => list[Math.floor(r * list.length) % list.length]
// Leaves and grass by season, as they'd look in daylight.
const TONES = {
  winter: { leaf: [[120, 98, 78]], grass: [[150, 132, 104], [128, 112, 92]], earth: [70, 66, 74] },
  spring: { leaf: [[132, 176, 92], [160, 196, 110], [112, 160, 88]], grass: [[120, 172, 88], [148, 190, 104]], earth: [66, 88, 62] },
  summer: { leaf: [[74, 128, 72], [92, 146, 78], [60, 110, 66]], grass: [[88, 138, 74], [116, 152, 84]], earth: [54, 82, 54] },
  fall: { leaf: [[206, 104, 44], [222, 150, 54], [170, 62, 42], [192, 122, 52]], grass: [[176, 142, 82], [150, 118, 74]], earth: [92, 70, 54] },
}
const PINE = [62, 98, 80], BARK = [92, 72, 62], SNOW = [226, 234, 250], PETALS = [[240, 170, 192], [244, 226, 160], [206, 186, 240], [250, 240, 236]]

// ── The plants. Each draws upward from 0,0; `ink` turns a daylight colour into the one to use. ──
const leaf = (x, r, w, l) => { x.save(); x.rotate(r); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(w, -l * .5, 0, -l); x.quadraticCurveTo(-w, -l * .5, 0, 0); x.fill(); x.restore() }
const DRAW = {
  grass(x, h, rnd, ink, t, c) {
    for (let i = 0; i < 26; i++) { const f = rnd() + rnd() - 1, b = f * h * .22, l = h * (.5 + rnd() * .5) * (1 - Math.abs(f) * .45), lean = f * l * .95 + (rnd() - .5) * l * .2, w = 1 + rnd() * 1.3; x.fillStyle = ink(pick(t.grass, rnd()), rnd())
      x.beginPath(); const dip = Math.abs(f) * -5; x.moveTo(b - w, dip); x.quadraticCurveTo(b + lean * .2, -l * .6, b + lean, -l); x.quadraticCurveTo(b + lean * .2 + w * 1.4, -l * .55, b + w, dip); x.fill()
      if (c.snow && i % 5 === 0) { x.fillStyle = ink(SNOW, .8); x.beginPath(); x.ellipse(b + lean * .8, -l * .92, 2.6, 1.3, lean / l, 0, 7); x.fill() } }
  },
  fern(x, h, rnd, ink, t) {
    for (let f = 0; f < 8; f++) { const side = f % 2 ? 1 : -1, out = side * h * (.2 + rnd() * .75), up = h * (.62 + rnd() * .38), tone = pick(t.leaf, rnd()), at = (k) => [2 * (1 - k) * k * out * .25 + k * k * out, -(2 * (1 - k) * k * up * 1.12 + k * k * up * .78)]
      x.strokeStyle = ink(tone, .3); x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(out * .25, -up * 1.12, out, -up * .78); x.stroke()
      for (let k = .14; k < 1; k += .052) { const [px, py] = at(k), [qx, qy] = at(k + .02), a = Math.atan2(qx - px, -(qy - py)), l = h * .19 * Math.sin(Math.PI * Math.min(1, .18 + k * .82)) + 1.5; x.fillStyle = ink(tone, .25 + k * .6); x.save(); x.translate(px, py); leaf(x, a - 1.15, l * .19, l); leaf(x, a + 1.15, l * .19, l); x.restore() } }
  },
  pine(x, h, rnd, ink, t, c) {
    x.fillStyle = ink(BARK, .2); x.fillRect(-h * .012, -h * .9, h * .024, h * .9)
    x.beginPath(); x.moveTo(-1.6, -h * .88); x.lineTo(0, -h * 1.03); x.lineTo(1.6, -h * .88); x.fillStyle = ink(PINE, .4); x.fill()
    const tiers = Math.round(16 + h / 14)
    for (let i = 0; i < tiers; i++) { const k = i / tiers, y = -h * (.09 + k * .88)
      for (const s of [-1, 1]) { const w = (h * .24 * (1 - k) ** .9 + 1) * (.68 + rnd() * .42), sag = w * (.16 + rnd() * .22), n = Math.max(5, Math.round(w / 2.1))
        for (let j = 0; j <= n; j++) { const q = j / n, px = s * w * q, py = y + sag * q * q - w * .05 * q, l = (h * .034 * (1.3 - q * .55) + 2) * (1 - k * .72); x.lineWidth = 1.1
          for (let m = 0; m < 3; m++) { x.strokeStyle = ink(PINE, rnd() * .7 + (m ? 0 : .25)); x.beginPath(); x.moveTo(px, py); x.lineTo(px + s * l * (.25 + rnd() * .75), py + l * (rnd() * 1.1 - .12)); x.stroke() } }
        if (c.snow && rnd() < .5 + c.snow * .5) { x.fillStyle = ink(SNOW, .6 + rnd() * .4); x.beginPath(); const a = w * (.1 + rnd() * .2), b = w * (.75 + rnd() * .25), top = (d) => y + sag * (d / w) ** 2 - d * .05 - 1.5; x.moveTo(s * a, top(a)); x.quadraticCurveTo(s * (a + b) / 2, top((a + b) / 2) - 2 - c.snow * 2.5, s * b, top(b)); x.quadraticCurveTo(s * (a + b) / 2, top((a + b) / 2) + 2.5, s * a, top(a)); x.fill() } } }
  },
  // A small tree: bare, in leaf, in blossom, or turning.
  tree(x, h, rnd, ink, t, c, side) {
    const tips = [], grow = (px, py, a, l, w, n) => { const bend = a + (rnd() - .5) * .3, ex = px + Math.sin(bend) * l, ey = py - Math.cos(bend) * l
      x.strokeStyle = ink(BARK, .35 + rnd() * .3); x.lineCap = 'round'; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.sin(a) * l * .5, py - Math.cos(a) * l * .5, ex, ey); x.stroke()
      if (c.snow && w > .9 && Math.abs(Math.sin(bend)) > .3) { x.strokeStyle = ink(SNOW, .8); x.lineWidth = Math.max(1, w * .5); x.beginPath(); x.moveTo(px, py - w * .5); x.lineTo(ex, ey - w * .5); x.stroke() }
      if (n < 4) for (let i = 1; i < 4; i++) tips.push([px + (ex - px) * i / 3, py + (ey - py) * i / 3, bend])
      if (n <= 0) return
      const kids = rnd() < .35 ? 3 : 2; for (let i = 0; i < kids; i++) grow(ex, ey, bend + (i - (kids - 1) / 2) * (.6 + rnd() * .3) - bend * .1, l * (.7 + rnd() * .14), w * .66, n - 1) }
    grow(0, 0, side * .03, h * .25, h * .026, 6)
    if (c.season === 'winter') return
    for (const [px, py, a] of tips) for (let i = 0; i < (c.season === 'fall' ? 2 : 3); i++) { x.save(); x.translate(px + (rnd() - .5) * 9, py + (rnd() - .5) * 9)
      if (c.season === 'spring' && rnd() < .5) { x.fillStyle = ink(pick([PETALS[0], PETALS[3]], rnd()), .4 + rnd() * .5); for (let q = 0; q < 5; q++) leaf(x, q * 1.257, 1.5, 3.4) }
      else { x.fillStyle = ink(pick(t.leaf, rnd()), rnd()); leaf(x, a + (rnd() - .5) * 3, 2.2 + rnd() * 1.3, 6 + rnd() * 4) } x.restore() }
  },
  flower(x, h, rnd, ink, t) {
    for (let i = 0; i < 6; i++) { const b = (rnd() - .5) * h * .9, l = h * (.5 + rnd() * .5), lean = (rnd() - .5) * 12, c = pick(PETALS, rnd()); x.strokeStyle = ink(pick(t.grass, rnd()), .5); x.lineWidth = 1.4; x.beginPath(); x.moveTo(b, 0); x.quadraticCurveTo(b, -l * .6, b + lean, -l); x.stroke()
      x.save(); x.translate(b + lean * .3, -l * .4); x.fillStyle = x.strokeStyle; leaf(x, .9, 2, 11); leaf(x, -.9, 2, 9); x.restore()
      x.save(); x.translate(b + lean, -l); for (let q = 0; q < 9; q++) { x.fillStyle = ink(c, .35 + (q % 3) * .25); leaf(x, q * .698, 2.5, 6.6) } x.fillStyle = ink([236, 180, 76], .7); x.beginPath(); x.arc(0, 0, 2, 0, 7); x.fill(); x.restore() }
  },
  mushroom(x, h, rnd, ink) {
    for (const [b, k] of [[-h * .3, .62], [h * .34, .5], [0, 1]]) { const l = h * k * .8, w = h * k * .42; x.fillStyle = ink([226, 208, 184], .6); x.beginPath(); x.moveTo(b - w * .2, 0); x.quadraticCurveTo(b - w * .1, -l * .5, b - w * .16, -l); x.lineTo(b + w * .16, -l); x.quadraticCurveTo(b + w * .12, -l * .5, b + w * .24, 0); x.fill()
      x.fillStyle = ink([176, 84, 58], .6); x.beginPath(); x.moveTo(b - w, -l * .86); x.quadraticCurveTo(b - w * .8, -l * 1.5, b, -l * 1.52); x.quadraticCurveTo(b + w * .8, -l * 1.5, b + w, -l * .86); x.quadraticCurveTo(b, -l * .72, b - w, -l * .86); x.fill() }
  },
}
// Where things stand: across (0 to 1), how far forward, how tall. Kept clear of the middle.
function planted(c) {
  const few = c.season === 'winter', low = few ? 'grass' : 'fern', bit = c.flowers > .04 ? 'flower' : c.season === 'fall' ? 'mushroom' : c.season === 'spring' ? 'grass' : 'grass'
  return [
    ['pine', .03, -.9, 250], ['pine', .2, -1.15, 165], ['pine', .97, -.95, 220], ['pine', .83, -1.2, 140], ['pine', .7, -1.35, 92],
    ['tree', .02, -.45, 225, -1], ['tree', .99, -.4, 250, 1],
    // Low and at the sides, so the logs, the clothes and the clouds have the middle (CampLife.jsx).
    ['grass', .7, -.55, 32], ['grass', .33, -.75, 20], ['grass', .62, -.75, 21], [low, .9, -.45, few ? 40 : 56], ['grass', .0, .1, 58], ['grass', 1, .1, 60],
    [bit, .3, -.5, bit === 'mushroom' ? 17 : 32], [bit, .79, -.5, bit === 'mushroom' ? 16 : 34], [low, .04, .8, few ? 52 : 84], [low, .97, .85, few ? 54 : 88], ['grass', .17, .97, 34], ['grass', .84, 1, 34],
    ['grass', .0, .42, 46], ['grass', .985, .5, 44], ['grass', .13, .66, 22], ['grass', .9, .62, 20],
  ]
}

export default function Campfire({ camp }) {
  const box = useRef(null), flame = useRef(null), want = useRef(camp); want.current = camp
  useEffect(() => {
    const el = box.current, x = el.getContext('2d'); if (!x) return
    const quiet = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, gl = flame.current.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }), at = {}
    if (gl) {
      const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('fire', gl.getShaderInfoLog(s)); return s }
      const pr = gl.createProgram(); gl.attachShader(pr, make(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }')); gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FLAME)); gl.linkProgram(pr); gl.useProgram(pr)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0)
      for (const k of ['R', 'T', 'fire', 'wind', 'kick']) at[k] = gl.getUniformLocation(pr, k)
    }
    let W = 0, H = 0, foot = 138, deep = 118, K = 1, fx = 0, fy = 0, plants = [], bed = null, bedLit = null, sparks = [], falls = [], drift = [], flies = [], raf = 0, last = 0, kick = 0, nextPop = 1.5, t = 20 + Math.random() * 200
    const blank = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * K); c.height = Math.ceil(h * K); const g = c.getContext('2d'); g.scale(K, K); return [c, g] }
    // The night's colour of a thing, and the fire's.
    const night = (c) => (tone, k) => css(tone === SNOW ? mix(mix(SNOW, [84, 94, 158], .62 - k * .3), SNOW, c.light) : mix(mix(mix(tone, [30, 34, 78], .74), [6, 8, 26], .5 - k * .34), tone, c.light * .8))
    const warm = (tone, k) => css(mix([tone[0] * 1.05 + 40, tone[1] * .72 + 14, tone[2] * .36], [255, 190, 104], k * .3))
    const setUp = () => {
      const c = want.current; W = el.clientWidth; H = el.clientHeight; if (!W || !H) return
      K = Math.min(2, devicePixelRatio || 1); el.width = W * K; el.height = H * K; x.setTransform(K, 0, 0, K, 0, 0)
      const wide = Math.min(1.25, Math.max(.86, W / 390)), rnd = seeded(4211), tones = TONES[c.season]; fx = W / 2
      // How high up the screen the fire stands is one number in the styles (--foot), shared with CampLife.
      foot = parseFloat(getComputedStyle(flame.current).bottom) || 138; fy = H - foot; deep = foot - 20
      const f = flame.current; f.width = Math.round(f.clientWidth * 1.25); f.height = Math.round(f.clientHeight * 1.25); gl?.viewport(0, 0, f.width, f.height)
      const rise = (px) => fy - 58 + 16 * Math.sin(px / W * 3.6 + .5) - 14 * ((px - fx) / (W / 2)) ** 2 * wide
      // the ground, in both lights
      const land = (g, ink, lit) => { g.beginPath(); g.moveTo(0, H); for (let px = 0; px <= W + 8; px += 8) g.lineTo(px, rise(px)); g.lineTo(W, H); g.closePath()
        const soil = mix(tones.earth, c.season === 'winter' || c.season === 'fall' ? [176, 142, 104] : [140, 176, 100], c.light * .6), base = c.snow ? mix(soil, SNOW, Math.min(1, .55 + c.snow * .45)) : soil,   // sunlit by day
          q = g.createLinearGradient(0, fy - 62, 0, H); q.addColorStop(0, ink(base, .85)); q.addColorStop(1, ink(base, lit ? .4 : .05 + c.light * .12)); g.fillStyle = q; g.fill(); g.save(); g.clip()
        // by day the low sun comes over the rise: bright along the top, and tufts that catch it
        if (c.light > .2 && !lit) { const s = g.createRadialGradient(fx, fy - 70, 0, fx, fy - 70, W * .8); s.addColorStop(0, css([255, 214, 150], .5 * c.light)); s.addColorStop(.45, css([255, 196, 140], .18 * c.light)); s.addColorStop(1, css([255, 190, 140], 0)); g.fillStyle = s; g.fillRect(0, 0, W, H)
          if (!c.snow) { const d = seeded(301); g.lineWidth = 1.1; for (let i = 0; i < 520; i++) { const px = d() * W, py = rise(px) + 5 + d() * (H - rise(px)), k = d(), l = 3 + (py - fy + 60) * .025 + d() * 4; g.strokeStyle = k < .5 ? css([58, 44, 44], .3 * c.light) : css(mix(pick(tones.grass, d()), [255, 236, 190], .35), .55 * c.light); g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px, py - l * .6, px + (d() - .5) * 5, py - l); g.stroke() } } }
        const r = seeded(77); for (let i = 0; i < W * 1.7 * (foot + 52) / 190; i++) { const px = r() * W, py = fy - 52 + r() * (foot + 52), k = r(); if (c.snow) { g.fillStyle = ink(SNOW, k); g.globalAlpha = .07; g.beginPath(); g.ellipse(px, py, 8 + k * 14, 1.6 + k * 2, 0, 0, 7); g.fill() } else if (c.season === 'fall' && k < .5) { g.save(); g.translate(px, py); g.fillStyle = ink(pick(tones.leaf, r()), .3 + k); leaf(g, r() * 6, 2.2, 6.5); g.restore() } else { g.globalAlpha = .7; g.strokeStyle = ink(pick(tones.grass, r()), k * .7); g.lineWidth = 1; g.beginPath(); g.moveTo(px, py); g.lineTo(px + (r() - .5) * 4, py - 3 - k * 5); g.stroke() } g.globalAlpha = 1 }
        g.restore() }
      const lightOn = (g, ox, oy, w, h, far) => { g.globalCompositeOperation = 'destination-in'; const q = g.createRadialGradient(fx - ox, fy - 30 - oy, 0, fx - ox, fy - 30 - oy, far); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(.32, 'rgba(0,0,0,.62)'); q.addColorStop(.7, 'rgba(0,0,0,.18)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h) }
      let g; [bed, g] = blank(W, H); land(g, night(c)); ;[bedLit, g] = blank(W, H); land(g, warm, true); lightOn(g, 0, 0, W, H, W * .56 + (deep - 118) * .75)
      plants = planted(c).map(([kind, px, fwd, tall, side = 0], i) => {
        const h = tall * wide * (fwd > .1 ? 1 + fwd * (deep - 118) / 420 : kind === 'pine' || kind === 'tree' ? 1 + (deep - 118) / 620 : 1), w = h * (kind === 'tree' ? 1.5 : kind === 'pine' ? .7 : 2.2) + 20, X = px * W, Y = fwd <= -.4 ? rise(X) + 26 + (fwd + 1.4) * 14 : fy + fwd * deep + 14, hh = h * 1.35 + 10, ox = X - w / 2, oy = Y - hh + 6, make = (ink) => { const [cv, q] = blank(w, hh); q.translate(w / 2, hh - 6); DRAW[kind](q, h, seeded(91 + i * 53), ink, tones, c, side); return [cv, q] }
        const [cold] = make(night(c)), [hot, q] = make(warm); q.setTransform(K, 0, 0, K, 0, 0); lightOn(q, ox, oy, w, hh, W * (fwd < -.8 ? .5 : .62))
        return { cold, hot, X, Y, w, hh, fwd, lit: fwd > .5 ? .5 : fwd < -.8 ? .55 : 1, stiff: kind === 'pine' ? .012 : kind === 'tree' ? .018 : kind === 'mushroom' ? 0 : .06, p: rnd() * 6 }
      })
      flies = c.fireflies ? Array.from({ length: 9 }, () => ({ x: rnd() * W, y: fy + 18 - rnd() * 230, p: rnd() * 9, s: .3 + rnd() * .5 })) : []
    }
    const glow = (px, py, r, c, a) => { const q = x.createRadialGradient(px, py, 0, px, py, r); q.addColorStop(0, css(c, a)); q.addColorStop(.4, css(c, a * .36)); q.addColorStop(1, css(c, 0)); x.fillStyle = q; x.fillRect(px - r, py - r, r * 2, r * 2) }
    const log = (x1, y1, x2, y2, w, heat) => { x.save(); x.translate(x1, y1); const l = Math.hypot(x2 - x1, y2 - y1); x.rotate(Math.atan2(y2 - y1, x2 - x1)); const q = x.createLinearGradient(0, -w / 2, 0, w / 2); q.addColorStop(0, css(mix([92, 48, 30], [255, 132, 44], heat * .5))); q.addColorStop(.5, '#2c1a1a'); q.addColorStop(1, '#130d16'); x.fillStyle = q; x.beginPath(); x.roundRect(0, -w / 2, l, w, w * .4); x.fill()
      x.strokeStyle = css([255, 122, 38], .2 + heat * .55); x.lineWidth = 1; for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(l * (.3 + i * .1), -w * .32); x.lineTo(l * (.33 + i * .1), w * (.1 + (i % 2) * .16)); x.stroke() }
      x.fillStyle = '#5e4034'; x.beginPath(); x.ellipse(1, 0, w * .2, w * .46, 0, 0, 7); x.fill(); x.restore() }
    // What's left in the morning: a soft heap of ash, and the ends of the logs that didn't burn.
    const ashes = (c) => {
      const rnd = seeded(613), day = (tone, k = .5) => night(c)(tone, k)
      for (const [w, h, y, tone] of [[47, 13, 5, [112, 108, 112]], [39, 12, 1, [158, 154, 156]], [26, 9, -4, [196, 192, 190]]]) { x.fillStyle = day(tone, .9); x.beginPath(); x.moveTo(fx - w, fy + y + 6); for (let i = 1; i < 12; i++) { const a = Math.PI * (1 - i / 12); x.lineTo(fx + Math.cos(a) * w * (.94 + rnd() * .1), fy + y + 6 - Math.sin(a) * h * (.9 + rnd() * .22)) } x.lineTo(fx + w, fy + y + 6); x.ellipse(fx, fy + y + 6, w, h * .5, 0, 0, Math.PI); x.fill() }
      const stub = (X, Y, l, r, a) => { x.save(); x.translate(X, Y); x.rotate(a); const q = x.createLinearGradient(0, -r, 0, r); q.addColorStop(0, day([96, 88, 90], .8)); q.addColorStop(.45, day([44, 38, 42], .7)); q.addColorStop(1, day([22, 18, 24], .6)); x.fillStyle = q; x.beginPath(); x.moveTo(0, -r); x.lineTo(l * .7, -r * .86); x.lineTo(l * .86, -r * .3); x.lineTo(l, -r * .1); x.lineTo(l * .84, r * .5); x.lineTo(l * .6, r * .9); x.lineTo(0, r); x.ellipse(0, 0, r * .42, r, 0, Math.PI / 2, Math.PI * 1.5); x.fill()
        x.strokeStyle = day([150, 144, 146], .9); x.globalAlpha = .5; x.lineWidth = .8; for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(l * i * .16, -r * .8); x.lineTo(l * (i * .16 + .03), r * .7); x.stroke() } x.globalAlpha = 1; x.fillStyle = day([128, 102, 86], .8); x.beginPath(); x.ellipse(0, 0, r * .4, r * .94, 0, 0, 7); x.fill(); x.restore() }
      stub(fx - 45, fy + 7, 34, 6, -.24); stub(fx + 45, fy + 6, 30, 5.6, Math.PI + .3); stub(fx - 8, fy + 11, 27, 4.8, .1)
      for (let i = 0; i < 46; i++) { const a = rnd() * 6.3, d = Math.sqrt(rnd()) * 42, k = rnd(); x.fillStyle = day(k < .4 ? [48, 42, 46] : [214, 210, 208], .9); x.globalAlpha = .75; x.beginPath(); x.ellipse(fx + Math.cos(a) * d, fy + 5 + Math.sin(a) * d * .22, .7 + k * 1.7, .5 + k * .8, a, 0, 7); x.fill() } x.globalAlpha = 1
    }
    const paint = (dt) => {
      const c = want.current, s = c.fire, flick = quiet ? .85 : .8 + .1 * Math.sin(t * 2.1) + .06 * Math.sin(t * 5.3 + 1) + .05 * Math.sin(t * 9.1) + kick * .16, lit = Math.min(1, flick * (.45 + .55 * s)) * (1 - c.light * .55) * (c.out ? 0 : 1)
      x.clearRect(0, 0, W, H)
      const plant = (p) => { const b = quiet ? 0 : p.stiff * (.5 + c.wind * 1.4) * (Math.sin(t * .7 + p.p) + .4 * Math.sin(t * 1.7 + p.p * 2)) + p.stiff * c.wind * .4; x.save(); x.translate(p.X, p.Y); x.transform(1, 0, -b, 1, 0, 0); x.drawImage(p.cold, -p.w / 2, 6 - p.hh, p.w, p.hh); x.globalAlpha = lit * p.lit; x.drawImage(p.hot, -p.w / 2, 6 - p.hh, p.w, p.hh); x.restore() }
      for (const p of plants) if (p.fwd <= -.8) plant(p)
      x.drawImage(bed, 0, 0, W, H); x.globalAlpha = lit; x.drawImage(bedLit, 0, 0, W, H); x.globalAlpha = 1
      // puddles, holding a little of the fire
      if (c.water > 0 && !c.snow) for (const [px, py, r] of [[.29, 24, 46], [.71, 40, 56], [.44, 62, 34]]) { const X = px * W, Y = fy + py, k = .5 + c.water * .6; x.save(); x.translate(X, Y); x.scale(1, .2); x.fillStyle = css(mix([34, 40, 86], [150, 180, 214], c.light), .8); x.beginPath(); x.arc(0, 0, r * k, 0, 7); x.fill(); x.clip(); x.globalCompositeOperation = 'lighter'; glow((fx - X) * .35, -r * .3, r * 1.1, [255, 136, 54], .5 * lit); if (c.rain) { const q = (t * .9 + px * 7) % 1; x.strokeStyle = `rgba(210,222,255,${.4 * (1 - q)})`; x.lineWidth = 1.4; x.beginPath(); x.arc(r * .3 * Math.sin(px * 40 + Math.floor(t * .9 + px * 7)), 0, r * .5 * q, 0, 7); x.stroke() } x.restore() }
      for (const p of plants) if (p.fwd > -.8 && p.fwd < .1) plant(p)
      x.globalCompositeOperation = 'lighter'; glow(fx, fy - 34, W * .5, [255, 122, 46], .3 * lit); x.globalCompositeOperation = 'source-over'
      // stones and logs
      x.fillStyle = 'rgba(6,5,16,.55)'; x.beginPath(); x.ellipse(fx, fy + 12, 62, 13, 0, 0, 7); x.fill()
      const stone = (i, all) => { const a = i / all * Math.PI * 2 + .2, X = fx + Math.cos(a) * 56, Y = fy + 9 + Math.sin(a) * 13, r = 9.5 + (i * 7 % 5), q = x.createRadialGradient(X + (fx - X) * .22, Y - r * .6, 0, X, Y, r * 1.2); q.addColorStop(0, css(mix(mix([84, 80, 112], [150, 138, 132], c.light), [236, 142, 84], lit * (Math.sin(a) > .3 ? .5 : .85)))); q.addColorStop(1, css(mix([20, 20, 42], [92, 90, 104], c.light))); x.fillStyle = q; x.beginPath(); x.ellipse(X, Y, r, r * .72, i, 0, 7); x.fill(); if (c.snow && Math.sin(a) > -.2) { x.fillStyle = css(mix([150, 160, 206], [255, 214, 176], lit * .6), .9); x.beginPath(); x.ellipse(X, Y - r * .45, r * .66, r * .26, 0, 0, 7); x.fill() } }
      for (let i = 0; i < 13; i++) if (Math.sin(i / 13 * Math.PI * 2 + .2) <= .1) stone(i, 13)
      if (c.out) ashes(c); else { log(fx - 44, fy + 9, fx + 24, fy - 12, 13, lit); log(fx + 45, fy + 8, fx - 22, fy - 13, 13, lit); log(fx - 34, fy + 13, fx + 38, fy + 11, 14, lit * .8)
      x.globalCompositeOperation = 'lighter'; glow(fx, fy + 2, 34, [255, 88, 28], .55 * flick); x.globalCompositeOperation = 'source-over' }
      for (let i = 0; i < 13; i++) if (Math.sin(i / 13 * Math.PI * 2 + .2) > .1) stone(i, 13)
      if (gl && c.out) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT) } else if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(at.R, flame.current.width, flame.current.height); gl.uniform1f(at.T, t); gl.uniform1f(at.fire, s); gl.uniform1f(at.wind, c.wind); gl.uniform1f(at.kick, kick); gl.drawArrays(gl.TRIANGLES, 0, 3); x.globalCompositeOperation = 'lighter'; const f = flame.current, fw = f.clientWidth, fh = f.clientHeight; x.globalCompositeOperation = 'source-over'; x.drawImage(f, fx - fw / 2, fy + 4 - fh * .92, fw, fh); }
      // smoke, more of it when it's wet
      const puffs = c.out ? (c.rain ? 0 : 4) : c.rain ? 5 : 2; for (let i = 0; i < puffs; i++) { const q = (t * .07 + i / puffs) % 1, r = c.out ? 5 + q * 26 : 16 + q * 46; glow(fx + Math.sin(t * .3 + i * 2) * 10 * q + c.wind * 80 * q * q, fy - (c.out ? 8 : 60) - 60 * s - q * 170, r, mix([120, 118, 160], [220, 220, 226], c.light), (c.out ? .2 : c.rain ? .16 : .06) * Math.sin(Math.PI * q)) }
      x.globalCompositeOperation = 'lighter'
      for (const p of sparks) { const a = Math.min(1, p.life * 1.4) * (.6 + .4 * Math.sin(t * 14 + p.p)); x.fillStyle = css([255, 176, 84], a); x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill(); glow(p.x, p.y, p.r * 6, [255, 128, 40], a * .4) }
      for (const f of flies) { const a = Math.max(0, Math.sin(t * f.s + f.p)) ** 3, X = f.x + Math.sin(t * .23 + f.p) * 26, Y = f.y + Math.sin(t * .31 + f.p * 2) * 16; glow(X, Y, 13, [206, 240, 110], a * .75); x.fillStyle = css([240, 255, 180], a); x.beginPath(); x.arc(X, Y, 1.5, 0, 7); x.fill() }
      x.globalCompositeOperation = 'source-over'
      for (const p of plants) if (p.fwd >= .1) plant(p)
      const near = (X, Y) => Math.max(0, 1 - Math.hypot(X - fx, Y - fy + 30) / (W * .45)) * lit
      for (const f of falls) { const k = near(f.x, f.y); x.globalAlpha = f.snow ? Math.min(1, (t - f.born) / 1.6, (f.end - f.y) / 14) : 1; if (f.snow) { x.fillStyle = css(mix(mix([176, 186, 226], [255, 255, 255], c.light), [255, 206, 156], k), .88); x.beginPath(); x.arc(f.x, f.y, f.r, 0, 7); x.fill() } else { x.strokeStyle = css(mix([170, 190, 232], [255, 190, 130], k), .3 + k * .25); x.lineWidth = 1; x.beginPath(); x.moveTo(f.x, f.y); x.lineTo(f.x - c.wind * 5, f.y - 15); x.stroke() } }
      x.globalAlpha = 1
      for (const l of drift) { x.save(); x.translate(l.x, l.y); x.rotate(l.a); x.scale(1, .35 + .65 * Math.abs(Math.sin(l.a * 1.3))); const k = near(l.x, l.y); x.fillStyle = css(mix(mix(mix(l.c, [30, 32, 74], .55), l.c, c.light), [255, 150, 70], k * .6)); leaf(x, 0, 3.4, 10); x.restore() }
    }
    const move = (dt) => {
      const c = want.current; t += dt; kick *= Math.exp(-dt * 2.2); nextPop -= dt
      const spark = (v) => sparks.length < 40 && sparks.push({ x: fx + (Math.random() - .5) * 38, y: fy - 14 - Math.random() * 30, vx: (Math.random() - .5) * 34 * v, vy: -(26 + Math.random() * 44) * v, r: .7 + Math.random() * .9, life: 1 + Math.random() * 1.6, p: Math.random() * 9 })
      if (c.out) sparks = []
      else if (nextPop < 0) { nextPop = (2.4 + Math.random() * 5) / (.4 + c.fire * .6); kick = 1; for (let i = 0; i < 4 + Math.random() * 7 * c.fire; i++) spark(1.5) }
      if (Math.random() < dt * 1.1 * c.fire) spark(.9)
      sparks = sparks.filter(p => { p.life -= dt * .62; p.vx += (Math.sin(t * 2 + p.p) * 16 + c.wind * 22) * dt; p.vy += 3 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return p.life > 0 })
      const many = c.snowing ? c.snowing * W * .11 : c.rain ? c.rain * W * .13 : 0; for (let i = 0; i < 3 && falls.length < many; i++) if (Math.random() < .6) falls.push({ snow: !!c.snowing, x: Math.random() * (W + 60) - 40, y: c.snowing ? Math.random() * H * .6 : -14, born: t, r: .9 + Math.random() * 1.7, v: c.snowing ? 20 + Math.random() * 22 : 470 + Math.random() * 160, p: Math.random() * 9, end: fy - 32 + Math.random() * (foot + 32) })
      falls = falls.filter(f => { f.y += f.v * dt; f.x += (f.snow ? Math.sin(t * .8 + f.p) * 9 + c.wind * 24 : f.v * c.wind * .3) * dt; return f.y < f.end && !(f.snow && Math.hypot(f.x - fx, f.y - fy + 40) < 34) })
      if (c.leaves && drift.length < 7 && Math.random() < dt * .55 * c.leaves) drift.push({ x: (Math.random() < .5 ? .02 + Math.random() * .2 : .78 + Math.random() * .2) * W, y: fy - 282 + Math.random() * 90, a: Math.random() * 6, s: .5 + Math.random(), p: Math.random() * 9, c: pick(TONES.fall.leaf, Math.random()), end: fy - 12 + Math.random() * (foot - 18) })
      drift = drift.filter(l => { l.y += (17 + 7 * Math.sin(t * 1.5 + l.p)) * dt; l.x += (Math.sin(t * 1.2 + l.p) * 24 + c.wind * 30) * dt; l.a += l.s * Math.cos(t + l.p) * dt; return l.y < l.end })
    }
    // About 24 pictures a second is plenty for a slow fire, and kinder to the battery all night.
    const loop = (ms) => { raf = requestAnimationFrame(loop); if (ms - last < 38) return; const dt = Math.min(.08, (ms - last) / 1000 || .04); last = ms; if (W) { move(dt); paint(dt) } }
    const start = () => { setUp(); if (!W) return; if (quiet) paint(0); else if (!raf) raf = requestAnimationFrame(loop) }
    const size = new ResizeObserver(start); size.observe(el)
    return () => { cancelAnimationFrame(raf); size.disconnect(); gl?.getExtension('WEBGL_lose_context')?.loseContext() }
  }, [camp.season, camp.light, camp.out, Math.round(camp.snow * 5), camp.flowers > .04])   // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="camp" data-testid="campfire" aria-hidden="true" data-season={camp.season} data-fire={camp.fire} data-ashes={camp.out ? '1' : ''} data-snow={camp.snow > 0 ? '1' : ''} data-wet={camp.water > 0 ? '1' : ''} data-falling={camp.snowing ? 'snow' : camp.rain ? 'rain' : camp.leaves ? 'leaves' : ''}>
    <canvas ref={box} key="land" /><canvas ref={flame} className="camp-flame" />
  </div>
}
