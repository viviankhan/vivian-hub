// The ground at the very bottom of Today, past everything: the snow or rain that
// really fell (lib/ground.js), and in spring, flowers after a shower. It's only
// there to be found. Scrolling into it makes it splash, tilting the phone makes
// it slosh or slide, and so does a tap. Part of the Weather motion in Settings →
// Look. It rests whenever it's off screen; with reduced motion it's a picture.
// The coin jar stands on it (jarScene.js), so whatever the weather does, the jar
// feels. Nothing stands beside it. Tap a coin for its name and how much it counts,
// or the glass for how much is saved up. The medal it buys isn't shown until goodnight.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { askTilt, needsTiltPermission } from './DayCoin.jsx'
import { themeRgb } from './LiveSky.jsx'
import { COINS, OPAL } from '../lib/coinJar.js'
import { drawLeaf, newLeaf } from '../lib/leafShapes.js'
import { calmed } from '../lib/ground.js'
import { turfNow } from '../lib/camp.js'

export const GROUND_H = 250, JAR_H = 340   // px of page it takes up, and with the jar
const STEP = 5, clamp = (n, a, b) => Math.max(a, Math.min(b, n))
const css = (c, a = 1) => `rgba(${c.map(v => Math.round(v * 255)).join(',')},${a})`
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
const WHITE = [1, 1, 1]
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647 }

// What Today puts behind the jar: the finished tasks that had no time. It's drawn
// under the canvas, so the glass, the snow's edge and the flowers are in front of it.
let place = null; const placeFns = new Set()
const setPlace = (el) => { place = el; placeFns.forEach(f => f()) }
export const useBehindJar = () => useSyncExternalStore(f => { placeFns.add(f); return () => placeFns.delete(f) }, () => place)
const DEEP = 96, wetOf = (g) => g.water * DEEP * (1 - .82 * g.flowers)
// Vivian (2026-12-27) wants the jar "higher up", as deep snow puts it. With less than that on the
// ground, the ground itself comes up to there (a soft rise), so the box behind the jar clears + and ⋯.
const HIGH = 84, riseOf = (g) => Math.max(0, HIGH - Math.max(g.snow * DEEP, wetOf(g))), BOX = 144

// The coins that had already dropped in, so each one drops once.
const SEEN = 'bloom_jar_seen'
const seenOn = (date) => { try { const s = JSON.parse(localStorage.getItem(SEEN) || 'null'); return new Set(s?.date === date ? s.ids : []) } catch { return new Set() } }
const sawCoin = (date, id) => { try { localStorage.setItem(SEEN, JSON.stringify({ date, ids: [...seenOn(date).add(id)] })) } catch {} }

export default function Ground({ ground, rain = 0, snowing = 0, wind = .3, storm = false, sun = false, season = 'summer', temp = null, jar = null }) {
  const ref = useRef(null), want = useRef(null), scene = useRef(null), redraw = useRef(null), stirred = useRef(null), tall = jar ? JAR_H : GROUND_H
  const [open, setOpen] = useState(null), picked = open && open !== 'jar' ? jar?.coins.find(c => c.id === open) : null
  // The jar and its physics come in only once there's a jar to show.
  const [ready, setReady] = useState(false), some = !!jar
  useEffect(() => { let on = true; if (some && !scene.current) import('./jarScene.js').then(m => { if (on) { scene.current ||= m.makeJar(); setReady(true) } }).catch(() => {}); return () => { on = false } }, [some])
  want.current = { ground, rain, snowing, wind, storm, sun, season, temp, picked: picked?.id }
  const poke = useRef(null)
  useEffect(() => {
    const el = ref.current, x = el.getContext('2d'); if (!x) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, rnd = seeded(Math.floor(Date.now() / 86400000) % 99991 + 7)
    let W = 0, H = tall, floor = H, n = 0, h = [], v = [], s = [], bits = [], falls = [], plants = [], raf = 0, last = 0, tilt = 0, lean = 0, seen = 0, up = 0, C = null, sinceFall = 0, sinceLeaf = 0, lying = [], air = [], pile = [], calm = 0, nap = 0, inView = false
    const deep = (k) => k * DEEP, wet = wetOf   // flowers stand in what's left of the shower, not under it
    const colours = () => { C = { teal: themeRgb('--teal'), lav: themeRgb('--lavender'), peach: themeRgb('--peach'), pink: themeRgb('--rose') || themeRgb('--peach'), forest: themeRgb('--forest') } }
    const setUp = () => {
      const w = el.clientWidth; if (!w || w === W) return
      const k = Math.min(2, devicePixelRatio || 1); W = w; el.width = W * k; el.height = H * k; x.setTransform(k, 0, 0, k, 0, 0)
      const nav = document.querySelector('.bottom-nav'); floor = H - (nav && getComputedStyle(nav).display !== 'none' ? nav.offsetHeight : 0) - (jar ? riseOf(want.current.ground) : 0)
      el.parentNode.style.setProperty('--nav', `${H - floor}px`)
      n = Math.ceil(W / STEP) + 1; const g = want.current.ground, a = rnd() * 9, b = rnd() * 9
      h = Array(n).fill(wet(g)); v = Array(n).fill(0)
      s = Array.from({ length: n }, (_, i) => Math.max(0, deep(g.snow) * (1 + .16 * Math.sin(i * .055 + a) + .09 * Math.sin(i * .13 + b))))
      plants = g.flowers > .04 ? Array.from({ length: Math.round(W / 9) }, (_, i, all) => ({ x: (i + rnd()) / Math.round(W / 9) * W, tall: 34 + rnd() * 96, kind: rnd() < .44 ? 'grass' : ['daisy', 'tulip', 'bell', 'daisy', 'poppy'][Math.floor(rnd() * 5)], tone: rnd(), sway: rnd() * 6, late: rnd() * .5, size: 1 + rnd() * .6 })).sort((p, q) => q.tall - p.tall) : []
      falls = []; bits = []; air = []; lying = []; pile = Array(n).fill(0); colours()
      if (jar) for (let i = 0; i < n; i++) { const d = (i * STEP - W / 2 - 14) / 26, e = (i * STEP - W / 2) / 40; if (s[i]) s[i] += 9 * Math.exp(-((Math.abs(i * STEP - W / 2) - 74) ** 2) / 260) + 4 * Math.exp(-d * d) - 5 * Math.exp(-e * e) }   // drifted up against the jar
      // Leaves that came down before you looked: some anywhere, more against the jar.
      const l = g.leaves; if (l) for (let k = Math.round(l.amount * W / (l.what === 'petal' ? 3.6 : 3.4)); k > 0; k--) land({ ...newLeaf(l.what, rnd), x: jar && rnd() < .34 ? W / 2 + (rnd() < .5 ? -1 : 1) * (50 + rnd() * 62) : rnd() * W, z: rnd(), flat: .35 + rnd() * .4, turn: (rnd() - .5) * .7 })
    }
    const top = (i) => { const j = clamp(Math.round(i), 0, n - 1); return Math.max(h[j], s[j]) }
    const isSnow = () => want.current.ground.snow > 0
    const hill = (i) => (jar && riseOf(want.current.ground) > 0 ? 3 + Math.sin(i * .05 + 1) * 5 * Math.min(1, Math.abs(i * STEP - W / 2) / 90) : 0)
    // A leaf comes to rest on whatever is there, and the next one lies on it. Too steep, and it slides off.
    const land = (l) => {
      let i = clamp(Math.round(l.x / STEP), 0, n - 1); for (let k = 0; k < 6; k++) { const a = pile[i - 2] ?? 99, b = pile[i + 2] ?? 99; if (pile[i] - Math.min(a, b) < 3.5) break; i += a < b ? -2 : 2 }
      l.x = clamp(l.x + (i - Math.round(l.x / STEP)) * STEP, 3, W - 3); l.up = pile[i]; l.i = i; for (let d = -2; d <= 2; d++) if (pile[i + d] != null) pile[i + d] += l.r * .17 * (1 - Math.abs(d) / 3); lying.push(l)
    }
    // And is lifted off it again, by a tap, a splash or the wind.
    const lift = (l, vx, vy) => { lying.splice(lying.indexOf(l), 1); for (let d = -2; d <= 2; d++) if (pile[l.i + d] != null) pile[l.i + d] = Math.max(0, pile[l.i + d] - l.r * .17 * (1 - Math.abs(d) / 3)); air.push({ ...l, y: leafY(l), vx, vy, ph: Math.random() * 6 }) }
    const leafY = (l) => { const i = clamp(Math.round(l.x / STEP), 0, n - 1), wetHere = !isSnow() && h[i] > 2; return floor - Math.max(top(i), hill(i)) - (wetHere ? 0 : l.up) - 1 }
    // Something lands or stirs at x, this hard (0 to 1).
    const splash = (px, hard, count = 4) => {
      const i = clamp(Math.round(px / STEP), 0, n - 1), y = floor - top(i)
      if (want.current.ground.water > 0 && !isSnow()) for (let d = -4; d <= 4; d++) if (v[i + d] != null) v[i + d] -= hard * 150 * Math.cos(d / 4 * Math.PI / 2)
      if (isSnow() && hard > .5) for (let d = -5; d <= 5; d++) { const j = i + d, to = j + Math.sign(d || 1) * 6; if (s[j] > 6 && s[to] != null) { const m = Math.min(s[j] * .22, 6) * (1 - Math.abs(d) / 6); s[j] -= m; s[to] += m } }
      if (hard > .3) for (const l of lying.filter(q => Math.abs(q.x - px) < 46 * hard).slice(0, 9)) if (air.length < 40) lift(l, (l.x - px) * 3 + (Math.random() - .5) * 60, -(60 + Math.random() * 130) * hard)
      if (want.current.ground.water > 0 || isSnow()) for (let k = 0; k < count && bits.length < 160; k++) bits.push({ x: px + (Math.random() - .5) * 10, y, vx: (Math.random() - .5) * 150 * (.4 + hard), vy: -(50 + Math.random() * 190) * (.35 + hard), r: isSnow() ? 1.2 + Math.random() * 2.4 : 1 + Math.random() * 2.2 })
    }
    poke.current = (px) => splash(px, .9, 16)
    const move = (dt, ms) => {
      const w = want.current, g = w.ground, mid = (n - 1) / 2
      lean += (tilt - lean) * Math.min(1, dt * 5)
      if (g.water > 0 && !isSnow()) {
        const level = wet(g)
        for (let r = 0; r < 2; r++) { const d = dt / 2
          for (let i = 0; i < n; i++) { const to = Math.max(0, level + (i - mid) * STEP * lean * .55), l = h[i - 1] ?? h[i], q = h[i + 1] ?? h[i]; v[i] += ((to - h[i]) * 9 + (l + q - 2 * h[i]) * 420) * d; v[i] *= 1 - .9 * d }
          v = calmed(v); for (let i = 0; i < n; i++) h[i] = clamp(h[i] + v[i] * d, 0, H * .85) }
        // The same amount of water, wherever it has gone.
        const off = level - h.reduce((a, b) => a + b, 0) / n; for (let i = 0; i < n; i++) h[i] = Math.max(0, h[i] + off * .2)
      }
      if (isSnow()) for (let r = 0; r < 4; r++) for (let i = 0; i < n - 1; i++) {   // snow slides once it's too steep
        const drop = s[i] - s[i + 1] + lean * STEP * 1.5, over = Math.abs(drop) - STEP * .62; if (over <= 0) continue
        const m = Math.min(over * .24, (drop > 0 ? s[i] : s[i + 1])); if (drop > 0) { s[i] -= m; s[i + 1] += m } else { s[i + 1] -= m; s[i] += m } }
      sinceFall += dt; const every = w.rain ? .075 / w.rain : w.snowing ? .16 / w.snowing : 0
      if (every && sinceFall > every) { sinceFall = 0; falls.push(w.rain ? { x: Math.random() * W, y: -12, vy: 430 + Math.random() * 160, r: 0 } : { x: Math.random() * W, y: -6, vy: 24 + Math.random() * 22, r: 1.4 + Math.random() * 2, p: Math.random() * 6 }) }
      const j = jar ? scene.current : null, blow = w.wind > .5 ? .55 + .45 * Math.sin(ms / 1300) : .06
      falls = falls.filter(f => { const was = f.y; f.y += f.vy * dt; f.x += blow * (f.r ? 46 : 70) * dt; f.x += (f.r ? Math.sin(ms / 900 + f.p) * 9 : 0) * dt + lean * (f.r ? 60 : 120) * dt
        // The jar is open: what comes down over it goes in, or lands on the glass.
        const hit = j?.meet(f.x, f.y, was)
        if (hit === 'in') { f.r ? j.flake(f.x, f.y, f.r) : j.rain(f.x, f.y); return false }
        if (hit && !f.r) { for (let k = 0; k < 3; k++) bits.push({ x: f.x, y: f.y - 1, vx: (Math.random() - .5) * 110, vy: -40 - Math.random() * 70, r: .8 + Math.random() }); if (Math.random() < .6) j.bead(f.x, f.y + 6); return false }
        if (hit) return false
        const i = Math.round(f.x / STEP); if (f.y < floor - top(i)) return f.x > -20 && f.x < W + 20
        if (f.r) { if (s[i] != null) { const level = s.reduce((a, b) => a + b, 0) / n; if (level < deep(g.snow) + 9) for (let d = -3; d <= 3; d++) if (s[i + d] != null) s[i + d] += f.r * .2 * (1 - Math.abs(d) / 4) } } else splash(f.x, .13, 2)
        return false })
      bits = bits.filter(b => { b.vy += (isSnow() ? 260 : 620) * dt; b.vx += lean * 260 * dt; b.x += b.vx * dt; b.y += b.vy * dt; return b.y < floor - top(b.x / STEP) + 3 && b.x > -9 && b.x < W + 9 })
      up = Math.min(1, up + dt / 2.6)
      // Loose snow blows off the tops of the drifts.
      if (isSnow() && blow > .75 && bits.length < 90 && Math.random() < dt * 22) { const i = 2 + Math.floor(Math.random() * (n - 4)); if (s[i] > s[i + 2]) bits.push({ x: i * STEP, y: floor - s[i] - 2, vx: 70 + Math.random() * 90, vy: -18 - Math.random() * 40, r: .7 + Math.random() }) }
      if (g.leaves) {
        sinceLeaf += dt; if (g.leaves.falling && sinceLeaf > (w.wind > .5 ? .7 : 1.7) / g.leaves.falling && air.length < 40) { sinceLeaf = 0; air.push({ ...newLeaf(g.leaves.what), x: Math.random() * (W + 60) - 40, y: -12, vx: 0, vy: 30, z: Math.random(), flat: .35 + Math.random() * .4, turn: (Math.random() - .5) * .7, ph: Math.random() * 6 }) }
        if (blow > .8 && lying.length && air.length < 24 && Math.random() < dt * 2.4) lift(lying[Math.floor(Math.random() * lying.length)], 60 + Math.random() * 90, -50 - Math.random() * 70)
        if (!isSnow() && g.water > 0) for (const l of lying) { const i = clamp(Math.round(l.x / STEP), 1, n - 2); l.x = clamp(l.x + ((h[i - 1] - h[i + 1]) * 5 + blow * 5) * dt, 4, W - 4); l.turn = clamp((h[i - 1] - h[i + 1]) * .06, -.5, .5) }   // afloat
        // It swings from side to side as it comes down.
        air = air.filter(l => { l.ph += dt * 2.3; const was = l.y; l.vx += ((Math.sin(l.ph) * 44 + blow * 62 + lean * 90) - l.vx) * Math.min(1, dt * 2.6); l.vy += ((l.what === 'petal' ? 40 : 58) + Math.cos(l.ph * 2) * 18 - l.vy) * Math.min(1, dt * 2.4); l.x += l.vx * dt; l.y += l.vy * dt; l.spin += l.vx * .012 * dt
          const hit = l.vy > 0 && j?.meet(l.x, l.y, was); if (hit === 'in' && j.leaf(l, l.x, l.y, l.vx)) return false
          if (hit) { l.vy = -16; l.vx = Math.sign(l.x - W / 2 || 1) * 70 }
          if (l.x < -50 || l.x > W + 30) return false
          if (l.vy > 0 && l.y >= floor - Math.max(top(l.x / STEP), hill(l.x / STEP)) - (pile[clamp(Math.round(l.x / STEP), 0, n - 1)] || 0)) { if (lying.length < W / 2.4) land(l); return false }
          return true })
      }
      if (jar && scene.current) { const st = stand(), c = Math.round(W / 2 / STEP); scene.current.move(dt, ms, st); if (st.afloat && dt) for (const d of [-12, 12]) for (let e = -2; e <= 2; e++) if (v[c + d + e] != null) v[c + d + e] += scene.current.vy * .12 }   // bobbing makes waves
    }
    // Where the jar is: on the ground, up on the snow, or floating once the rain is deep enough.
    const stand = () => {
      const w = want.current, px = W / 2, i = Math.round(px / STEP), near = (a) => { let t = 0; for (let d = -9; d <= 9; d++) t += a[clamp(i + d, 0, n - 1)]; return t / 19 }
      const deepHere = isSnow() ? 0 : near(h), float = Math.max(0, deepHere - 19), slope = float ? clamp((h[clamp(i - 9, 0, n - 1)] - h[clamp(i + 9, 0, n - 1)]) / (18 * STEP), -.4, .4) * Math.min(1, float / 14) : 0
      return { x: px, y: floor - 3 - Math.max(near(s) * .94, float), slope, afloat: float > 0, lean, wind: w.wind, storm: w.storm, sun: w.sun }
    }
    const jarNow = (ms) => {
      const j = scene.current; j.paint(x, ms, { css, C, WHITE, mix, snow: want.current.ground.snow, picked: want.current.picked })
      el.parentNode.style.setProperty('--jar-top', `${H - j.y + j.tall + 16}px`)
    }
    const line = (a) => { x.beginPath(); x.moveTo(0, floor - a[0]); for (let i = 1; i < n - 1; i++) x.quadraticCurveTo(i * STEP, floor - a[i], (i + .5) * STEP, floor - (a[i] + a[i + 1]) / 2); x.lineTo(W, floor - a[n - 1]) }
    const body = (a) => { line(a); x.lineTo(W, H); x.lineTo(0, H); x.closePath() }
    const plant = (p, ms) => {
      const g = want.current.ground, k = clamp((Math.min(g.flowers, still ? 1 : up * 1.5) - p.late * .5) / .6, 0, 1); if (k <= 0) return
      const e = 1 - (1 - k) ** 3, tall = p.tall * e, b = (still ? 0 : Math.sin(ms / 1500 + p.sway) * (2 + want.current.wind * 3)) + lean * tall * .7, bx = p.x, by = floor + 4, tx = bx + b, ty = by - tall
      const stem = mix(mix(C.forest, [.42, .68, .4], .7), WHITE, p.tone * .22); x.lineCap = 'round'; x.strokeStyle = css(stem); x.fillStyle = css(stem)
      if (p.kind === 'grass') { x.beginPath(); x.moveTo(bx - 2, by); x.quadraticCurveTo(bx, by - tall * .4, tx * 1 + 3, ty + tall * .3); x.quadraticCurveTo(bx + 2.4, by - tall * .3, bx + 2, by); x.fill(); return }
      x.lineWidth = 2; x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo(bx, by - tall * .55, tx, ty); x.stroke()
      for (const d of [-1, 1]) { x.save(); x.translate(bx + b * .1, by - tall * (.2 + .1 * d)); x.rotate(d * .9 + lean * .3); x.beginPath(); x.ellipse(0, -8 * e, 2.6 * e, 9 * e, 0, 0, 7); x.fill(); x.restore() }
      const open = clamp((k - .45) / .55, 0, 1) * p.size; if (open <= 0) return
      x.save(); x.translate(tx, ty); x.rotate(b / Math.max(20, tall) * .8); x.scale(open, open)
      const tones = [[.96, .66, .76], C.lav, C.peach, [.98, .84, .5], mix(C.lav, [.55, .5, .9], .5)], c = mix(tones[Math.floor(p.tone * 5)], [.95, .5, .62], .12), lite = mix(c, WHITE, .55), dark = mix(c, [.45, .2, .42], .25)
      const petal = (r, w, l, y = 0) => { x.save(); x.rotate(r); const f = x.createLinearGradient(0, y, 0, y - l); f.addColorStop(0, css(dark)); f.addColorStop(.45, css(c)); f.addColorStop(1, css(lite)); x.fillStyle = f; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(-w, y - l * .35, -w * .8, y - l, 0, y - l); x.bezierCurveTo(w * .8, y - l, w, y - l * .35, 0, y); x.fill(); x.restore() }
      if (p.kind === 'daisy') { for (let i = 0; i < 11; i++) petal(i / 11 * Math.PI * 2, 3.8, 11); const f = x.createRadialGradient(-1, -1, 0, 0, 0, 4.4); f.addColorStop(0, '#ffe28a'); f.addColorStop(1, '#e8a93c'); x.fillStyle = f; x.beginPath(); x.arc(0, 0, 4, 0, 7); x.fill() }
      else if (p.kind === 'tulip') { petal(-.34, 8, 19, 5); petal(.34, 8, 19, 5); petal(0, 9, 20, 6) }
      else if (p.kind === 'poppy') { for (let i = 0; i < 5; i++) petal(i / 5 * Math.PI * 2 + .3, 9.5, 13); x.fillStyle = css(mix(dark, [.25, .15, .3], .5)); x.beginPath(); x.arc(0, 0, 2.8, 0, 7); x.fill() }
      else for (const [a, y] of [[-1.9, 4], [1.9, 9], [-2.1, 15], [2.7, 0]]) { x.save(); x.translate(0, y); petal(a, 5, 11); x.restore() }
      x.restore()
    }
    const paint = (ms) => {
      const g = want.current.ground; x.clearRect(0, 0, W, H); const before = (p) => jar && p.tall <= 62 && Math.abs(p.x - W / 2) > 66   // some grow in front of the jar, none over the coins
      if (jar && riseOf(g) > 0) {
        // Solid ground with short grass along it, by the season and the weather (turfNow), and a little of the theme.
        const t = turfNow(want.current), own = (c) => mix(c, C.teal, c[0] > c[1] ? .03 : .12), earth = own(t.earth), rise = Array.from({ length: n }, (_, i) => hill(i)), r = seeded(4211), breeze = want.current.wind > .5 && !still
        const f = x.createLinearGradient(0, floor - 10, 0, H); f.addColorStop(0, css(earth)); f.addColorStop(1, css(mix(earth, WHITE, .4)))
        const row = (from, up, big) => { x.lineCap = 'round'; x.lineWidth = 1.7; for (let px = -2; px < W + 4; px += 3.4) { const tall = big * (.4 + r() * .6), c = own(t.grass[Math.floor(r() * t.grass.length)]), k = r(), bend = (r() - .5) * 7 + lean * 6 + (breeze ? 2.5 + Math.sin(ms / 420 + px * .03) * 2.5 : 0), y = floor - from(px) + 3; x.strokeStyle = css(mix(c, WHITE, up + k * .22)); x.beginPath(); x.moveTo(px, y); x.quadraticCurveTo(px, y - tall * .6, px + bend, y - tall); x.stroke(); if (t.frost > .2 && k > .45) { x.fillStyle = `rgba(255,255,255,${.95 * Math.min(1, t.frost * 1.4)})`; x.beginPath(); x.arc(px + bend, y - tall, 1.5, 0, 7); x.fill() } } }
        const at = (px) => rise[clamp(Math.round(px / STEP), 0, n - 1)]
        row(at, 0, 15); body(rise); x.fillStyle = f; x.fill()
        x.save(); body(rise); x.clip(); for (const [d, big] of [[22, 9], [48, 10], [76, 11]]) { x.globalAlpha = .5; row((px) => at(px) - d - Math.sin(px * .021 + d) * 7, .12, big) } x.restore()
      }
      for (const p of plants) if (!before(p)) plant(p, ms)
      // Leaves lie behind the jar and around its foot, never up over the coins.
      const front = (l) => jar && l.z > .5 && Math.abs(l.x - W / 2) < 76, onWater = g.water > 0 && !isSnow()
      const lie = (l) => { x.save(); x.translate(l.x, front(l) ? Math.max(leafY(l), floor - Math.max(top(l.x / STEP), hill(l.x / STEP)) - 7) + 4 : leafY(l)); drawLeaf(x, l, l.turn, l.flat); x.restore() }
      const fly = (l) => { x.save(); x.translate(l.x, l.y); drawLeaf(x, l, Math.sin(l.ph) * .6, .35 + .65 * Math.abs(Math.cos(l.ph * .8))); x.restore() }
      if (g.water > 0 && !isSnow()) {
        const f = x.createLinearGradient(0, floor - wet(g) - 12, 0, floor + 6), blue = mix(C.teal, [.5, .72, .95], .4)
        body(h.map((a, i) => a + 3 + Math.sin(i * .09 + ms / 1700) * 1.6)); x.fillStyle = css(mix(blue, C.lav, .5), .3); x.fill()
        f.addColorStop(0, css(mix(blue, WHITE, .5), .62)); f.addColorStop(.4, css(blue, .6)); f.addColorStop(1, css(mix(blue, C.forest, .3), .78)); body(h); x.fillStyle = f; x.fill()
        x.save(); x.clip(); x.globalCompositeOperation = 'soft-light'; for (let i = 0; i < 7; i++) { const cx = ((i * 97 + ms / 60 * (i % 2 ? 1 : -1) * .5) % (W + 160) + W + 160) % (W + 160) - 80, cy = floor - 8 - (i * 37 % 60) * g.water, q = x.createRadialGradient(cx, cy, 0, cx, cy, 60); q.addColorStop(0, 'rgba(255,255,255,.6)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.save(); x.translate(0, cy); x.scale(1, .3); x.translate(0, -cy); x.fillRect(cx - 60, cy - 60, 120, 120); x.restore() } x.restore()
        line(h); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.6; x.stroke()
      }
      const ahead = (l) => (onWater ? !jar || l.z > .8 || Math.abs(l.x - W / 2) > 62 : front(l))
      for (const l of lying) if (!ahead(l)) lie(l)
      if (jar && scene.current) { jarNow(ms); for (const p of plants) if (before(p)) plant(p, ms) }
      // The jar stands in the water: a thin layer of it passes in front, so the coins keep their color.
      if (onWater && jar && scene.current) { const f = x.createLinearGradient(W / 2 - 96, 0, W / 2 + 96, 0), c = mix(C.teal, [.5, .72, .95], .4); f.addColorStop(0, css(c, 0)); f.addColorStop(.3, css(c, .2)); f.addColorStop(.7, css(c, .2)); f.addColorStop(1, css(c, 0)); body(h); x.fillStyle = f; x.fill(); x.save(); x.beginPath(); x.rect(W / 2 - 62, 0, 124, H); x.clip(); line(h); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1.4; x.stroke(); x.restore() }
      if (isSnow()) {
        const cold = mix(mix(C.lav, C.teal, .45), [.66, .76, .93], .55), f = x.createLinearGradient(0, floor - deep(g.snow) * 1.2, 0, floor + 10)
        x.save(); x.shadowColor = css(cold, .7); x.shadowBlur = 14; x.shadowOffsetY = -3; body(s); f.addColorStop(0, '#fff'); f.addColorStop(.35, css(mix(cold, WHITE, .78))); f.addColorStop(1, css(mix(cold, WHITE, .3))); x.fillStyle = f; x.fill(); x.restore()
        // Hollows and rises, from the pile's own slope.
        x.save(); body(s); x.clip(); for (let i = 2; i < n - 2; i += 2) { const sl = s[i + 2] - s[i - 2], q = x.createRadialGradient(i * STEP, floor - s[i] + 10, 0, i * STEP, floor - s[i] + 10, 26); q.addColorStop(0, sl < 0 ? css(cold, clamp(-sl * .05, 0, .3)) : `rgba(255,255,255,${clamp(sl * .08, 0, .5)})`); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(i * STEP - 26, floor - s[i] - 16, 52, 52) } x.restore()
        line(s); x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 2; x.stroke()
      }
      for (const l of lying) if (ahead(l)) lie(l)
      for (const l of air) fly(l)
      const drop = mix(C.teal, WHITE, .3)
      for (const f of falls) { if (f.r) { x.fillStyle = '#fff'; x.shadowColor = css(C.lav); x.shadowBlur = 4; x.beginPath(); x.arc(f.x, f.y, f.r, 0, 7); x.fill(); x.shadowBlur = 0 } else { const q = x.createLinearGradient(0, f.y - 16, 0, f.y); q.addColorStop(0, css(drop, 0)); q.addColorStop(1, css(drop, .75)); x.strokeStyle = q; x.lineWidth = 1.6; x.beginPath(); x.moveTo(f.x - lean * 5, f.y - 16); x.lineTo(f.x, f.y); x.stroke() } }
      for (const b of bits) { x.fillStyle = isSnow() ? '#fff' : css(drop, .8); if (isSnow()) { x.shadowColor = css(C.lav); x.shadowBlur = 3 } x.beginPath(); x.ellipse(b.x, b.y, b.r, b.r * (isSnow() ? 1 : 1.35), 0, 0, 7); x.fill(); x.shadowBlur = 0 }
    }
    const loop = (ms) => { raf = requestAnimationFrame(loop); const dt = Math.min(.033, (ms - last) / 1000 || 0); if (ms - last < 15) return; last = ms; if (ms - seen > 4000) { seen = ms; colours() }
      // On bare ground with everything settled it stops, until a coin, a tap, a tilt or a new theme. In the sun a coin glints now and then.
      const w = want.current, bare = scene.current && !w.ground.water && !w.ground.snow && !w.ground.flowers && !w.ground.leaves?.falling && !air.length && !w.rain && !w.snowing && !w.storm && w.wind <= .5
      if (bare && !bits.length && Math.abs(tilt - lean) < .01 && scene.current.resting(ms)) calm += dt; else calm = 0
      if (calm > 1) { stop(); if (w.sun) nap = setTimeout(() => { scene.current.shine(performance.now()); stir(); calm = .9 }, 4000 + Math.random() * 5000) }
      move(dt, ms); paint(ms) }
    const start = () => { setUp(); if (!W) return; if (still) { up = 1; if (jar && scene.current) { scene.current.settle(); scene.current.move(0, 0, stand()) } paint(0) } else if (!raf) { last = 0; raf = requestAnimationFrame(loop) } }
    redraw.current = () => { if (still && W) start() }
    const stop = () => { cancelAnimationFrame(raf); clearTimeout(nap); raf = 0 }
    const stir = () => { calm = 0; if (inView && !raf && !still) start() }
    stirred.current = stir
    const see = new IntersectionObserver(([e]) => { inView = e.isIntersecting; if (inView) { calm = 0; start() } else stop() }); see.observe(el)
    const size = new ResizeObserver(() => { if (raf || still) start(); else stir() }); size.observe(el)
    const theme = new MutationObserver(() => { seen = 0; stir() }); theme.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class', 'data-theme'] })
    // How fast you scrolled in is how hard it splashes.
    let sy = scrollY, st = performance.now(), hit = 0
    const onScroll = () => { const now = performance.now(), sp = (scrollY - sy) / Math.max(8, now - st); sy = scrollY; st = now; if (!raf || still || Math.abs(sp) < .15) return
      if (!isSnow() && want.current.ground.water > 0) { const f = clamp(sp, -2.5, 2.5); for (let i = 0; i < n; i++) v[i] += f * 26 * Math.sin(i * .16 + st / 300) }
      if (jar && scene.current) scene.current.jolt(clamp(sp, -2.5, 2.5) * .5)
      if (now - hit > 90 && Math.abs(sp) > .4) { hit = now; for (let k = 0; k < 3; k++) splash(Math.random() * W, clamp(Math.abs(sp) / 3, .15, .8), 5) } }
    const onTilt = (e) => { if (e.gamma != null) { const to = Math.abs(e.beta || 0) > 90 ? -e.gamma : e.gamma; const was = tilt; tilt = clamp(to / 45, -1, 1); if (Math.abs(tilt - lean) > .02) stir(); if (raf && Math.abs(tilt - was) > .12) splash(tilt > was ? W * .9 : W * .1, .5, 8) } }
    if (!still) { addEventListener('scroll', onScroll, { passive: true }); addEventListener('deviceorientation', onTilt) }
    return () => { stop(); see.disconnect(); size.disconnect(); theme.disconnect(); removeEventListener('scroll', onScroll); removeEventListener('deviceorientation', onTilt) }
  }, [Math.round(ground.water * 20), Math.round(ground.snow * 20), Math.round(ground.flowers * 10), Math.round((ground.leaves?.amount || 0) * 10), tall, ready])   // eslint-disable-line react-hooks/exhaustive-deps
  const inJar = jar ? JSON.stringify(jar.coins) : ''
  useEffect(() => {
    if (!jar || !ready) return
    scene.current.onDrop = (id) => sawCoin(jar.date, id)
    scene.current.weather(want.current.ground); scene.current.set(jar.coins, seenOn(jar.date)); stirred.current?.(); redraw.current?.()
  }, [inJar, jar?.date, ready])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { stirred.current?.(); redraw.current?.() }, [picked?.id, rain, snowing, wind, storm, sun, season, temp])
  // The box behind the jar, and the page makes room for all of it.
  const back = useRef(null), [hold] = useState(() => (el) => { back.current = el; setPlace(el) })
  // Vivian (2026-12-27): "it's okay if it sinks. Selecting the list of tasks Pops out". So a tap
  // on it lifts it out above the jar, where its rows work as usual. A tap anywhere else puts it back.
  const [out, setOut] = useState(false)
  useEffect(() => {
    if (!out) return
    const away = (e) => { if (!back.current?.contains(e.target) && !e.target.closest?.('[role=dialog], .bloom-feedback-stack')) setOut(false) }
    document.addEventListener('click', away, true); return () => document.removeEventListener('click', away, true)   // capture: not the tap that brought it out
  }, [out])
  useEffect(() => {
    const el = back.current, root = document.documentElement; if (!el) return
    const fit = () => { if (!el.offsetHeight) setOut(false); const nav = document.querySelector('.bottom-nav'); el.style.bottom = `${(nav?.offsetHeight || 0) + BOX}px`; root.style.setProperty('--behind-jar', `${el.offsetHeight ? el.offsetHeight + BOX + 24 : 0}px`) }
    const size = new ResizeObserver(fit); size.observe(el); addEventListener('resize', fit); fit()
    return () => { size.disconnect(); removeEventListener('resize', fit); root.style.removeProperty('--behind-jar') }
  }, [some])
  // An iPhone only reports its tilt after a tap and a yes; the tap is this one.
  const asked = useRef(false)
  const tap = (e) => {
    stirred.current?.()
    const r = ref.current.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, j = jar ? scene.current : null, hit = j && j.at(px, py)
    if (j?.inside(px, py)) { j.poke(px, py); const to = hit ? hit.id : 'jar'; setOpen(to === open ? null : to) } else {
      setOpen(null); poke.current?.(px)
      // The canvas is over the tasks behind the jar, so a tap beside the glass is theirs.
      if (document.elementsFromPoint(e.clientX, e.clientY).includes(back.current)) setOut(true)
    }
    if (!asked.current && needsTiltPermission()) { asked.current = true; askTilt() } }
  const canvas = <canvas ref={ref} className="ground" data-testid="ground" data-snow={ground.snow.toFixed(2)} data-water={ground.water.toFixed(2)} data-flowers={ground.flowers.toFixed(2)} aria-hidden="true" style={{ height: tall }} onClick={tap} />
  // The box is beside the ground, not in it: behind the canvas, or once it's out, in front of the whole page.
  return <>
    {jar && <div ref={hold} className={out ? 'behind-jar out' : 'behind-jar'} onFocus={() => setOut(true)} onClick={() => setOut(true)} />}
    <div className="ground-box" style={{ height: tall }}>
    {canvas}
    {jar && <div className="jar" data-testid="coin-jar" data-coins={jar.coins.length} data-total={jar.total} role="group" aria-label={`Coin jar, ${jar.coins.length} coin${jar.coins.length === 1 ? '' : 's'}`}>
      <button type="button" className="jar-ask" data-testid="jar-ask" aria-label={`${jar.total} saved up for tonight’s medal`} aria-expanded={open === 'jar'} onClick={() => setOpen(open === 'jar' ? null : 'jar')} />
      {open === 'jar' && <p className="jar-word" data-testid="jar-word">{jar.total} saved up</p>}
      {picked && <div className="jar-word" data-testid="jar-word" role="group" aria-label={`How much ${picked.title} counts`}><span>{picked.title}</span>
        {COINS.map(({ name, tones: [hi, mid, low] }, i) => <button key={name} type="button" aria-label={name} aria-pressed={picked.worth === i + 1} onClick={() => jar.onWorth(picked.title, i + 1)}>
          <i style={{ width: 14 + i * 2, height: 14 + i * 2, '--low': low, background: i === 4 ? `conic-gradient(${OPAL})` : `linear-gradient(135deg, ${hi}, ${mid} 55%, ${low})` }} /></button>)}</div>}
    </div>}
    </div>
  </>
}
