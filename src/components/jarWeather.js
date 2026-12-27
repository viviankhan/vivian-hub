// The weather inside the coin jar (jarScene.js), which is open at the top. Vivian
// (2026-12-27): "The jar itself needs better snow and water or weather physics. The
// weather can get in the jar. Leaves during fall and petals in the spring can accumulate
// over time". Water is a row of columns that push on each other, so it sloshes and keeps
// its amount; snow is a heap that slides once it's too steep, and holds a coin up; leaves
// and petals are light bodies in the coins' own physics, and float. How much of each
// there is comes from what really fell (lib/ground.js).
import { Polygon, Vec2 } from 'planck'
import { drawLeaf, newLeaf } from '../lib/leafShapes.js'
import { calmed } from '../lib/ground.js'

const STEP = 4, clamp = (n, a, b) => Math.max(a, Math.min(b, n)), LIGHT = .14   // how heavy a leaf is, against a coin
const MOST = 20   // leaves it holds, so the coins can still be seen

export function makeInside({ world, M, PULL, HALF, TALL, NECK, halfAt, coins, pose, glass }) {
  const N = Math.round(HALF * 2 / STEP) + 1, mid = (N - 1) / 2, zero = () => Array(N).fill(0)
  let h = zero(), v = zero(), s = zero(), water = 0, snow = 0, begun = false, side = 0
  let drops = [], bits = [], beads = [], leaves = []
  const col = (x) => clamp(Math.round((x + HALF) / STEP), 0, N - 1)
  const at = (a, x) => { const q = clamp((x + HALF) / STEP, 0, N - 1), i = Math.floor(q), k = q - i; return a[i] * (1 - k) + a[Math.min(N - 1, i + 1)] * k }
  const mean = (a) => a.reduce((n, b) => n + b, 0) / N
  const lean = () => clamp(side / Math.sqrt(1 - side * side), -1.3, 1.3)
  const heap = (i) => 1 + .3 * Math.cos((i - mid) / mid * 2.6)   // it came in through the neck, so it's highest in the middle
  const spray = (x, y, hard, count, r = 0) => { for (let k = 0; k < count && bits.length < 70; k++) bits.push({ x, y: y + 1, vx: (Math.random() - .5) * 120 * hard, vy: (40 + Math.random() * 130) * hard, r: r || .8 + Math.random() * 1.3, snow: !!r }) }
  const kick = (x, hard) => { const i = col(x); for (let d = -3; d <= 3; d++) if (v[i + d] != null) v[i + d] -= hard * 120 * Math.cos(d / 3 * Math.PI / 2) }
  const dent = (x, deep) => { const i = col(x); for (let d = -2; d <= 2; d++) { const j = i + d, to = clamp(j + Math.sign(d || 1) * 4, 0, N - 1); if (s[j] == null || to === j) continue; const m = Math.min(s[j] * .3, deep) * (1 - Math.abs(d) / 3); s[j] -= m; s[to] += m } }

  const addLeaf = (l, x, y, vx = 0, vy = -2) => {
    const r = l.r / M, t = Math.max(.9, l.r * .13) / M, i = r * .62
    const b = world.createBody({ type: 'dynamic', position: new Vec2(x / M, y / M), angle: (Math.random() - .5) * 1.6, linearDamping: 4, angularDamping: 3, gravityScale: LIGHT })
    b.createFixture({ shape: new Polygon([[r, 0], [i, t], [-i, t], [-r, 0], [-i, -t], [i, -t]].map(([q, w]) => new Vec2(q, w))), density: .2, friction: .6, restitution: .05 })
    b.setLinearVelocity(new Vec2(vx, vy)); leaves.push({ ...l, body: b, yaw: Math.random() * 6, x, y, a: 0, ph: Math.random() * 6 })
  }

  const inside = {
    // What fell in before you looked. True the first time, when it's all put in place at once.
    set(g) {
      const j = g?.jar || {}, was = water + snow; water = j.water || 0; snow = j.snow || 0
      if (Math.abs(water + snow - was) > .01) for (const b of [...coins(), ...leaves]) b.body?.setAwake(true)
      if (begun) return false
      begun = true; h = h.map(() => water * TALL); s = s.map((_, i) => snow * TALL * heap(i))
      const l = g?.leaves
      if (l) { const n = Math.round(l.amount * (l.what === 'petal' ? MOST : MOST * .7)); for (let k = 0; k < n; k++) addLeaf(newLeaf(l.what), (Math.random() - .5) * 74, 14 + k * 4.5) }
      return leaves.length > 0
    },
    // Before the physics moves: how thick the air, water or snow is around each thing.
    drag(dt) {
      for (const c of coins()) {
        const wet = clamp((at(h, c.x) - c.y + c.r * .3) / (c.r * .6), 0, 1), deepSnow = at(s, c.x), sunk = deepSnow > 3 ? at(h, c.x) + deepSnow - (c.y - c.r * .3) : 0, held = sunk > 0 ? clamp(sunk / (c.r * .9), 0, 1) : 0
        c.body.setLinearDamping(wet * 11 + held * held * 130); c.body.setAngularDamping(.4 + wet * 7 + held * 16)
        const g = 1 - held; if (Math.abs((c.g ?? 1) - g) > .02) { c.g = g; c.body.setGravityScale(g); if (g > .3) c.body.setAwake(true) }
        // Going in, it splashes, or thumps into the snow.
        const vy = c.body.getLinearVelocity().y, isIn = wet > .3 || held > .2
        if (isIn && c.isIn === false && vy < -2.5) { const hard = clamp(-vy / 14, .25, 1.2); if (deepSnow > 3) { dent(c.x, 5); spray(c.x, at(h, c.x) + deepSnow, .5 * hard, 9, 1.5) } else { kick(c.x, hard * 1.5); spray(c.x, at(h, c.x), hard, 9) } }
        c.isIn = isIn
      }
      const down = Math.sqrt(1 - side * side), pull = PULL / M * LIGHT, stirred = v.some(q => Math.abs(q) > 9)
      for (const l of leaves) {
        const b = l.body, y = l.y, deepSnow = at(s, l.x), depth = at(h, l.x) + deepSnow - y
        if (depth > -1 && (at(h, l.x) > 2 || deepSnow > 2)) {
          if (stirred) b.setAwake(true); if (!b.isAwake()) continue
          const m = b.getMass(), up = pull * clamp(depth / 4, 0, 1.8), drift = deepSnow > 2 ? 0 : (at(h, l.x - 7) - at(h, l.x + 7)) * .5
          b.setLinearDamping(9); b.setAngularDamping(9); b.applyForceToCenter(new Vec2(m * (drift - side * up), m * down * up), false)
          b.setAngularVelocity(b.getAngularVelocity() - Math.sin(b.getAngle() * 2) * 12 * dt)   // it lies flat on it
        } else { b.setLinearDamping(4); b.setAngularDamping(3); if (b.isAwake() && b.getLinearVelocity().y < -1.2) { l.ph += dt * 5; b.applyForceToCenter(new Vec2(Math.sin(l.ph) * b.getMass() * 9, 0), false) } }
      }
    },
    // After it: where the leaves are now.
    read() { for (const l of leaves) { if (!l.body.isAwake()) continue; const p = l.body.getPosition(); l.x = p.x * M; l.y = p.y * M; l.a = l.body.getAngle(); l.yaw += l.body.getAngularVelocity() * .006; if (l.y < -30 || Math.abs(l.x) > 170) l.body.setPosition(new Vec2(0, 100 / M)) } },
    move(dt, tilt) {
      side = tilt; if (!dt) return
      const t = lean()
      if (water > 0 || mean(h) > .3) {
        // Coins under it push it up.
        const under = coins().reduce((n, c) => n + (c.y < at(h, c.x) ? c.r * c.r * 1.2 : 0), 0) / (HALF * 2), level = water * TALL + Math.min(under, water * TALL * .5)
        for (let r = 0; r < 2; r++) { const d = dt / 2
          for (let i = 0; i < N; i++) { const to = Math.max(0, level + (i - mid) * STEP * t), l = h[i - 1] ?? h[i], q = h[i + 1] ?? h[i]; v[i] = (v[i] + ((to - h[i]) * 55 + (l + q - 2 * h[i]) * 520) * d) * (1 - 1.5 * d) }
          v = calmed(v); for (let i = 0; i < N; i++) h[i] = clamp(h[i] + v[i] * d, 0, TALL - 4) }
        const off = level - mean(h); for (let i = 0; i < N; i++) h[i] = Math.max(0, h[i] + off * .15)
      }
      if (snow > 0 || mean(s) > .2) {
        for (let r = 0; r < 4; r++) for (let i = 0; i < N - 1; i++) {
          const d = s[i] - s[i + 1] + t * STEP * 1.3, over = Math.abs(d) - STEP * .6; if (over <= 0) continue
          const m = Math.min(over * .22, d > 0 ? s[i] : s[i + 1]); s[i] -= Math.sign(d) * m; s[i + 1] += Math.sign(d) * m }
        const off = (snow * TALL - mean(s)) * Math.min(1, dt * .3); for (let i = 0; i < N; i++) s[i] = Math.max(0, s[i] + off * heap(i))
      }
      drops = drops.filter(d => {
        d.x += (d.vx + (d.r ? Math.sin(d.y / 9) * 7 : 0)) * dt; d.y += d.vy * dt; const room = halfAt(d.y) - 2; if (Math.abs(d.x) > room) { d.x = Math.sign(d.x) * room; d.vx *= -.2 }
        const on = coins().find(c => Math.abs(d.x - c.x) < c.r * .85 && d.y < c.y + 4 && d.y > c.y - 8), top = at(h, d.x) + at(s, d.x)
        if (!on && d.y > top) return true
        if (d.r) { const i = col(d.x); if (mean(s) < snow * TALL + 5) for (let q = -2; q <= 2; q++) if (s[i + q] != null) s[i + q] += d.r * .22 * (1 - Math.abs(q) / 3) }
        else if (on && on.y > top) spray(d.x, on.y + 3, .35, 3); else if (at(h, d.x) > 2) { kick(d.x, .22); spray(d.x, top, .4, 2) } else spray(d.x, 2, .3, 2)
        return false })
      bits = bits.filter(b => { b.vy -= (b.snow ? 300 : 620) * dt; b.vx += side * 300 * dt; b.x += b.vx * dt; b.y += b.vy * dt; const room = halfAt(b.y) - 1; if (Math.abs(b.x) > room) { b.x = Math.sign(b.x) * room; b.vx *= -.3 } return b.y > at(h, b.x) + at(s, b.x) - 1 && b.y < TALL + 30 })
      // Drops on the outside of the glass: they hang, then run.
      beads = beads.filter(b => { b.wait -= dt; if (b.wait < 0) { b.vy = Math.min(90, b.vy + 60 * dt); if (Math.random() < dt * 1.6) { b.wait = Math.random() * .8; b.vy = 6 } b.y -= b.vy * dt; b.tail = Math.min(16, b.tail + b.vy * dt * .5) } else b.tail *= 1 - dt * 1.5; return b.y > 4 })
    },
    // Something from the sky came through the neck. A leaf is turned away once there's no room.
    rain: (x) => drops.push({ x, y: TALL, vx: 0, vy: -430, r: 0 }),
    flake: (x, r) => drops.push({ x, y: TALL, vx: 0, vy: -38, r }),
    leaf: (l, x, vx) => { if (leaves.length >= MOST + 6) return false; addLeaf(l, clamp(x, -NECK + l.r, NECK - l.r), TALL + 4, vx / M, -2); return true },
    bead: (x, y) => { if (beads.length < 16) beads.push({ x: clamp(x, -HALF + 3, HALF - 3), y, vy: 10, r: 1.3 + Math.random() * 1.3, wait: Math.random() * .7, tail: 0 }) },
    // Scrolled, bumped or poked.
    jolt(k) { for (let i = 0; i < N; i++) v[i] += k * (i - mid) / mid * 60; if (Math.abs(k) > .6) for (const l of leaves) l.body.setLinearVelocity(new Vec2(k * (1 + Math.random() * 2), 1 + Math.random() * 3)) },
    poke(x, y) {
      if (y < at(h, x) + 12) { kick(x, .9); spray(x, at(h, x), .7, 7) } if (at(s, x) > 3) { dent(x, 7); spray(x, at(h, x) + at(s, x), .5, 10, 1.5) }
      for (const l of leaves) { const d = Math.hypot(l.x - x, l.y - y); if (d < 48) { l.body.setLinearVelocity(new Vec2((l.x - x) * .1, (52 - d) * .28)); l.body.setAngularVelocity((l.x - x) * -.2) } }
    },
    quiet: () => !drops.length && !bits.length && !beads.length && v.every(q => Math.abs(q) < 1) && leaves.every(l => !l.body.isAwake() || l.body.getLinearVelocity().length() < .06),
    leaves: () => leaves, snowy: () => mean(s) > 3,

    // Behind the coins: the snow's far side, and the far edge of the water.
    paintBack(x, { css, C, WHITE, mix }) {
      const cold = mix(mix(C.lav, C.teal, .45), [.66, .76, .93], .55)
      if (mean(s) > .3) { x.save(); glass(x); x.clip(); edge(x, i => h[i] + s[i] + 3); const f = x.createLinearGradient(0, -mean(s) - mean(h) - 14, 0, 0); f.addColorStop(0, css(mix(cold, WHITE, .72))); f.addColorStop(1, css(mix(cold, WHITE, .35))); x.fillStyle = f; x.fill(); x.restore() }
      if (mean(h) > .5) { x.save(); glass(x); x.clip(); edge(x, i => h[i] + 4.5); x.fillStyle = css(mix(C.teal, [.5, .72, .95], .5), .2); x.fill(); x.restore() }
    },
    leaf1(x, l) { const p = pose(l); x.save(); x.translate(p.x, -l.y); drawLeaf(x, l, p.turn, .3 + p.open * .7); x.restore() },
    // In front of them.
    paintFront(x, ms, { css, C, WHITE, mix }) {
      const blue = mix(C.teal, [.5, .72, .95], .5), cold = mix(mix(C.lav, C.teal, .45), [.66, .76, .93], .55)
      x.save(); glass(x); x.clip()
      if (mean(h) > .5) {
        const top = mean(h), wave = (i) => h[i] + Math.sin(i * .5 + ms / 420) * .5, f = x.createLinearGradient(0, -top - 6, 0, 2)
        f.addColorStop(0, css(mix(blue, WHITE, .45), .26)); f.addColorStop(.35, css(blue, .17)); f.addColorStop(1, css(mix(blue, C.forest, .2), .2)); edge(x, wave); x.fillStyle = f; x.fill()
        // Its surface, seen a little from above, with the light on it.
        x.beginPath(); for (let i = 0; i < N; i++) x.lineTo(i * STEP - HALF, -wave(i)); for (let i = N - 1; i >= 0; i--) x.lineTo(i * STEP - HALF, -wave(i) - 4.5 * Math.sqrt(Math.max(0, 1 - ((i - mid) / mid) ** 2))); x.closePath(); x.fillStyle = css(mix(blue, WHITE, .7), .5); x.fill()
        x.beginPath(); for (let i = 0; i < N; i++) x.lineTo(i * STEP - HALF, -wave(i)); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.2; x.stroke()
      }
      if (mean(s) > .3) {
        // Lower at the glass than behind, so what lies in it shows.
        const near = (i) => h[i] + s[i] * .66 + Math.sin(i * 1.7) * .7, f = x.createLinearGradient(0, -mean(s) - mean(h), 0, 0); f.addColorStop(0, 'rgba(255,255,255,.97)'); f.addColorStop(1, css(mix(cold, WHITE, .45), .93))
        edge(x, near, i => (mean(h) > .5 ? h[i] - 3 : -4)); x.fillStyle = f; x.fill(); x.beginPath(); for (let i = 0; i < N; i++) x.lineTo(i * STEP - HALF, -near(i)); x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.stroke()
      }
      x.restore()
      for (const d of drops) { if (d.r) { x.fillStyle = '#fff'; x.beginPath(); x.arc(d.x, -d.y, d.r, 0, 7); x.fill() } else { x.strokeStyle = css(mix(C.teal, WHITE, .3), .7); x.lineWidth = 1.5; x.beginPath(); x.moveTo(d.x, -d.y - 12); x.lineTo(d.x, -d.y); x.stroke() } }
      for (const b of bits) { x.fillStyle = b.snow ? '#fff' : css(mix(C.teal, WHITE, .35), .85); x.beginPath(); x.arc(b.x, -b.y, b.r, 0, 7); x.fill() }
    },
    paintBeads(x, { css, C, WHITE, mix }) {
      for (const b of beads) { x.strokeStyle = css(mix(C.teal, WHITE, .5), .4); x.lineWidth = b.r; x.beginPath(); x.moveTo(b.x, -b.y - b.tail); x.lineTo(b.x, -b.y); x.stroke(); x.fillStyle = css(mix(C.teal, WHITE, .25), .75); x.beginPath(); x.ellipse(b.x, -b.y, b.r, b.r * 1.35, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.arc(b.x - b.r * .3, -b.y - b.r * .5, b.r * .35, 0, 7); x.fill() }
    },
    // Snow lying on the jar itself: `far` is the back of the rim, drawn before what's inside.
    paintCap(x, snowOut, far, { css, C, WHITE, mix }) {
      if (!(snowOut > 0)) return
      const cold = mix(mix(C.lav, C.teal, .45), [.66, .76, .93], .55), thick = 4 + snowOut * 9, rx = NECK + 3, a0 = far ? Math.PI : 0, lump = (q) => .72 + .2 * Math.sin(q * 5 + 1) + .14 * Math.sin(q * 11)
      x.save(); x.lineJoin = 'round'
      const f = x.createLinearGradient(0, -TALL - thick, 0, -TALL + 8); f.addColorStop(0, '#fff'); f.addColorStop(1, css(mix(cold, WHITE, far ? .4 : .62))); x.fillStyle = f
      x.beginPath(); for (let k = 0; k <= 24; k++) { const q = a0 + k / 24 * Math.PI; x.lineTo(Math.cos(q) * (rx + 1), -TALL + Math.sin(q) * 6.5 + (far ? 0 : 2.5)) }
      for (let k = 24; k >= 0; k--) { const q = a0 + k / 24 * Math.PI, end = Math.min(1, k / 3, (24 - k) / 3); x.lineTo(Math.cos(q) * rx, -TALL + Math.sin(q) * 6.5 - thick * (far ? .6 : .8) * lump(q) * (.45 + .55 * end)) } x.closePath(); x.fill()
      if (!far) for (const d of [-1, 1]) { const up = thick * (d > 0 ? .95 : .7); x.beginPath(); x.moveTo(d * (NECK - 1), -114); x.bezierCurveTo(d * (NECK + 3), -113 - up * .5, d * (HALF - 2), -104 - up * .45, d * (HALF + 2.5), -90); x.bezierCurveTo(d * (HALF + 1), -101, d * (NECK + 2), -102, d * (NECK - 1), -110); x.closePath(); x.fill() }
      x.restore()
    },
  }
  // From one height for each column down to another.
  const edge = (x, up, low = null) => { x.beginPath(); for (let i = 0; i < N; i++) x.lineTo(i * STEP - HALF, -up(i)); if (low) for (let i = N - 1; i >= 0; i--) x.lineTo(i * STEP - HALF, -low(i)); else { x.lineTo(HALF + 4, 6); x.lineTo(-HALF - 4, 6) } x.closePath() }
  return inside
}
