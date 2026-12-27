// The coin jar's own little world, drawn by Ground.jsx on its canvas: glass, coins,
// and what the weather does to them. Vivian (2026-12-26), of coins that moved like
// balls and a medal lying beside the jar: "The coins are supposed to be in the jar",
// "those aren't coin physics". So a coin here is a thin, heavy disc: it tumbles in,
// clatters, lies flat or leans on the glass, and stacks. The physics is planck
// (Box2D), seen from the side; each coin is then drawn as a disc in 3D. The jar
// rides on the snow and floats on the rain, bobbing; wind rattles the coins, and thunder
// makes them hop. What gets in (water, snow, leaves) is jarWeather.js. What the coins are
// is lib/coinJar.js.
import { Chain, Polygon, Vec2, World } from 'planck'
import { makeInside } from './jarWeather.js'

const HALF = 56, TALL = 126, NECK = 43, CORNER = 18
const M = 30, PULL = 2300   // px to a metre of the physics, and how hard things fall, in px/s²
const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
// light, middle, dark for a coin worth 1 to 5: copper, silver, gold, rose gold, opal
const TONES = [['#ffd9bd', '#d98d5f', '#8a4a28'], ['#ffffff', '#bcc5d2', '#6f7a8a'], ['#fff3b8', '#e8b83a', '#97690a'], ['#ffe6de', '#e59c8c', '#9b5347'], ['#ffffff', '#cfe3f5', '#8d86c4']]
const SIZE = [12.5, 14, 15.5, 17, 18.5], THICK = .36   // how thick, against its radius
const LOOK = .42, LS = Math.sin(LOOK), LC = Math.cos(LOOK)   // we look down into the jar this much
const halfAt = (y) => (y < 94 ? HALF : y > 112 ? NECK : HALF + (NECK - HALF) * (y - 94) / 18)
const seeded = (id) => { let s = 7; for (const q of String(id)) s = (s * 31 + q.charCodeAt(0)) % 2147483647; return () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647 } }

export function makeJar() {
  const world = new World({ gravity: new Vec2(0, -PULL / M), allowSleep: true })
  // The inside of the glass. Past the lip it opens like a funnel, so a coin that clips the rim still goes in.
  const wall = []; for (let i = 0; i <= 6; i++) { const q = i / 6 * Math.PI / 2; wall.push([HALF - CORNER + Math.sin(q) * CORNER, CORNER - Math.cos(q) * CORNER]) }
  wall.push([HALF, 92], [NECK, 112], [NECK, TALL], [NECK + 60, TALL + 190])
  world.createBody().createFixture({ shape: new Chain([...wall.map(([x, y]) => [-x, y]).reverse(), ...wall].map(([x, y]) => new Vec2(x / M, y / M)), false), friction: .25, restitution: .3 })

  let coins = [], waiting = [], clock = 0, vy = 0, va = 0, put = false, boom = 4, flash = 0, glint = null, was = 0
  const jar = { x: 0, y: 0, a: 0, tall: TALL, coins: () => coins }
  const shape = (c) => {
    for (let f = c.body.getFixtureList(); f; f = c.body.getFixtureList()) c.body.destroyFixture(f)
    // The rim comes to a blunt point, so a coin can't stand on its edge by itself.
    const r = c.r / M, t = r * THICK / 2, i = r * .9
    c.body.createFixture({ shape: new Polygon([[r, 0], [i, t], [-i, t], [-r, 0], [-i, -t], [i, -t]].map(([x, y]) => new Vec2(x, y))), density: 4, friction: .32, restitution: .24 })
    c.body.setAwake(true)
  }
  // As many as there are, they fit under the neck.
  const sizes = () => {
    const all = [...coins, ...waiting], area = all.reduce((n, c) => n + SIZE[c.worth - 1] ** 2 * 2 * THICK, 0), k = Math.min(1, Math.sqrt(4600 / Math.max(1, area)))
    for (const c of all) { const r = SIZE[c.worth - 1] * k; if (Math.abs((c.r || 0) - r) < .01) continue; c.r = r; if (c.body) shape(c) }
  }
  const read = (c) => { const p = c.body.getPosition(); c.x = p.x * M; c.y = p.y * M; c.a = c.body.getAngle() }
  const drop = (c, high) => {
    const q = seeded(c.id), side = q() - .5
    c.yaw = q() * 6; c.spin = q() * 6
    c.body = world.createBody({ type: 'dynamic', bullet: true, position: new Vec2(side * (inside.snowy() ? 58 : 34) / M, high / M), angle: (q() - .5) * 2.4, angularDamping: .4 })
    c.body.setLinearVelocity(new Vec2(-side * 2, -4)); c.body.setAngularVelocity((q() < .5 ? -1 : 1) * (5 + q() * 9)); shape(c); read(c); coins.push(c)
  }
  const step = (dt) => {
    inside.drag(dt); world.step(dt, 10, 6); inside.read()
    for (const c of coins) {
      if (!c.body.isAwake()) continue
      read(c); const w = c.body.getAngularVelocity(); c.yaw += w * dt * .45; c.spin += w * dt * .3
      if (c.y < -30 || Math.abs(c.x) > 160) { c.body.setPosition(new Vec2(0, 200 / M)); c.body.setLinearVelocity(new Vec2(0, 0)); read(c) }   // never lost
    }
  }
  const rest = (n) => { for (let i = 0; i < n; i++) step(1 / 100) }
  const wake = () => { for (const c of coins) c.body.setAwake(true) }
  // What fell in it before you looked goes in first, so the coins land on that.
  jar.weather = (g) => { if (inside.set(g)) rest(160) }
  // seen: ids already in the jar last time. Those are just there; the rest drop in.
  jar.set = (list, seen) => {
    const have = new Map([...coins, ...waiting].map(c => [c.id, c])), ids = new Set(list.map(c => c.id)), there = [], count = coins.length
    coins = coins.filter(c => ids.has(c.id) || (world.destroyBody(c.body), false)); waiting = waiting.filter(c => ids.has(c.id))
    if (coins.length < count) wake()
    for (const c of list) { const h = have.get(c.id); if (h) Object.assign(h, { title: c.title, worth: c.worth }); else if (seen.has(c.id)) there.push({ ...c }); else waiting.push({ ...c }) }
    waiting.push(...there); sizes(); waiting = waiting.filter(c => !there.includes(c))
    for (const c of there) { drop(c, 105); rest(22) }
    if (there.length) rest(220)
  }
  jar.settle = () => { for (const c of waiting) { drop(c, 105); rest(22) } waiting = []; rest(260) }
  // now: { x, y (its foot, in page px from the top of the canvas), slope, afloat, lean, wind, storm, sun }
  jar.move = (dt, ms, now) => {
    clock += dt; jar.x = now.x; const to = now.slope + now.lean * .05
    // Afloat it has weight: it bobs and rocks before it settles. On the ground it just stands.
    if (now.afloat && put && dt) { vy += ((now.y - jar.y) * 42 - vy * 2.6) * dt; jar.y += vy * dt; va += ((to - jar.a) * 34 - va * 2.2) * dt; jar.a += va * dt } else { vy = va = 0; jar.y = now.y; jar.a += (to - jar.a) * (dt ? Math.min(1, dt * 6) : 1) }
    put = true; jar.vy = vy
    if (waiting.length && clock > .3) { clock = 0; drop(waiting.shift(), 250); jar.onDrop?.(coins.at(-1).id) }
    if (now.storm && (boom -= dt) < 0) { boom = 4 + Math.random() * 6; flash = 1; for (const c of coins) { const v = c.body.getLinearVelocity(); c.body.setLinearVelocity(new Vec2(v.x + (Math.random() - .5) * 7, v.y + 9 + Math.random() * 9)); c.body.setAngularVelocity((Math.random() - .5) * 16) } }
    flash = Math.max(0, flash - dt * 2.2)
    const gust = now.wind > .5 ? Math.sin(ms / 90) * Math.max(0, Math.sin(ms / 1900)) ** 3 * .5 * now.wind : 0
    // Which way is down, for the coins: the phone's tilt, and the jar's own.
    const side = clamp(now.lean * (now.afloat ? .5 : .74) + Math.sin(jar.a) + gust, -.95, .95)
    if (Math.abs(side - was) > .012) { was = side; world.setGravity(new Vec2(side * PULL / M, -Math.sqrt(1 - side * side) * PULL / M)); wake() }
    inside.move(dt, side)
    if (dt) for (let i = 0; i < 3; i++) step(dt / 3)
    if (now.sun && coins.length && (!glint || ms > glint.t + 1100)) glint = { t: ms + Math.random() * 1500, c: coins[Math.floor(Math.random() * coins.length)] }
  }
  // Nothing in it is moving, so there is nothing new to draw.
  jar.resting = (ms) => !waiting.length && inside.quiet() && !flash && !(glint && ms > glint.t && ms < glint.t + 600) && coins.every(c => !c.body.isAwake())
  jar.shine = (ms) => { if (coins.length) glint = { t: ms + 60, c: coins[Math.floor(Math.random() * coins.length)] } }
  jar.poke = (px, py) => { const [lx, ly] = local(px, py); inside.poke(lx, ly); for (const c of coins) { const d = Math.hypot(c.x - lx, c.y - ly); if (d < 60) { c.body.setLinearVelocity(new Vec2((c.x - lx) * .06, (60 - d) * .16)); c.body.setAngularVelocity((c.x - lx) * -.12) } } }
  const local = (px, py) => { const dx = px - jar.x, dy = py - jar.y, s = Math.sin(-jar.a), k = Math.cos(-jar.a); return [dx * k - dy * s, -(dx * s + dy * k)] }
  // Something falling from `was` to py at px: 'in' through the neck, 'lip', 'glass' (a shoulder), or nothing.
  jar.meet = (px, py, was) => {
    const [lx, ly] = local(px, py), [, l0] = local(px, was), ax = Math.abs(lx)
    if (l0 > TALL + 2 && ly <= TALL + 2) return ax < NECK - 3 ? 'in' : ax < NECK + 5 ? 'lip' : null
    const top = 114 - (ax - NECK) * 1.4; return ax >= NECK && ax < HALF + 2 && l0 > top && ly <= top ? 'glass' : null
  }
  jar.rain = (px, py) => inside.rain(local(px, py)[0]); jar.flake = (px, py, r) => inside.flake(local(px, py)[0], r); jar.bead = (px, py) => inside.bead(...local(px, py))
  jar.leaf = (l, px, py, vx) => inside.leaf(l, local(px, py)[0], vx); jar.jolt = (k) => inside.jolt(k)
  // How a coin is turned toward us: `open` is how much of its face shows (0 edge on, 1 full), `turn` which way it leans on screen.
  const pose = (c) => {
    const n = -Math.sin(c.a), up = Math.cos(c.a), nx = n * Math.cos(c.yaw), nz = n * Math.sin(c.yaw)
    let sx = nx, sy = up * LC - nz * LS, open = up * LS + nz * LC
    if (open < 0) { sx = -sx; sy = -sy; open = -open }
    const flat = Math.hypot(sx, sy), wide = c.r * Math.sqrt(Math.max(0, 1 - sx * sx)), room = Math.max(0, halfAt(c.y) - 1 - wide), over = c.y > TALL ? c.x : clamp(c.x, -room, room)
    return { x: over, turn: flat > .001 ? Math.atan2(sx, sy) : 0, open, edge: flat * c.r * THICK, lit: clamp(.5 + sy * .3 - sx * .35 + open * .2, 0, 1) }
  }
  jar.at = (px, py) => {
    const [lx, ly] = local(px, py)
    return coins.map(c => { const p = pose(c), dx = lx - p.x, dy = ly - c.y, k = Math.cos(p.turn), s = Math.sin(p.turn), along = dx * k - dy * s, off = dx * s + dy * k; return [c, Math.hypot(along / (c.r + 3), off / (c.r * p.open + p.edge / 2 + 3))] }).filter(([, d]) => d < 1).sort((a, b) => a[1] - b[1])[0]?.[0] || null
  }
  jar.inside = (px, py) => { const [lx, ly] = local(px, py); return Math.abs(lx) < HALF + 8 && ly > -8 && ly < TALL + 14 }

  const glass = (x) => {
    x.beginPath(); x.moveTo(-NECK, -TALL); x.lineTo(-NECK, -114); x.bezierCurveTo(-NECK, -104, -HALF - 2, -106, -HALF - 2, -90); x.lineTo(-HALF - 2, -CORNER); x.quadraticCurveTo(-HALF - 2, 2, -HALF + CORNER, 2)
    x.lineTo(HALF - CORNER, 2); x.quadraticCurveTo(HALF + 2, 2, HALF + 2, -CORNER); x.lineTo(HALF + 2, -90); x.bezierCurveTo(HALF + 2, -106, NECK, -104, NECK, -114); x.lineTo(NECK, -TALL)
  }
  const coin = (x, c, picked) => {
    const [hi, mid, low] = TONES[c.worth - 1], r = c.r, p = pose(c), up = p.edge / 2, ry = Math.max(.01, r * p.open)
    x.save(); x.translate(p.x, -c.y); x.rotate(p.turn)
    // Its edge, milled like a real coin's.
    x.beginPath(); x.ellipse(0, up, r, ry, 0, 0, Math.PI); x.lineTo(-r, -up); x.ellipse(0, -up, r, ry, 0, Math.PI, 0); x.closePath()
    let f = x.createLinearGradient(-r, 0, r, 0); f.addColorStop(0, low); f.addColorStop(.3, mid); f.addColorStop(.42, hi); f.addColorStop(.6, mid); f.addColorStop(1, low); x.fillStyle = f; x.fill()
    x.strokeStyle = low; x.lineWidth = .7; x.globalAlpha = .4; x.beginPath(); for (let i = 1; i < 14; i++) { const q = -Math.cos(i / 14 * Math.PI), y = Math.sqrt(1 - q * q) * ry; x.moveTo(q * r, y - up); x.lineTo(q * r, y + up) } x.stroke(); x.globalAlpha = 1
    // Its face. The light slides over it as it turns.
    x.translate(0, -up); x.scale(1, Math.max(.001, p.open))
    f = x.createLinearGradient(-r, -r, r, r); f.addColorStop(0, hi); f.addColorStop(clamp(p.lit * .9, .05, .95), mid); f.addColorStop(1, low); x.fillStyle = f; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill()
    if (c.worth === 5) { const g = x.createConicGradient(c.spin, 0, 0);['#ffc4dc', '#ffe9b0', '#c2f5d8', '#b7dcff', '#d9c4ff', '#ffc4dc'].forEach((q, i) => g.addColorStop(i / 5, q)); x.fillStyle = g } else { f = x.createLinearGradient(r, r, -r, -r); f.addColorStop(0, hi); f.addColorStop(1, mid); x.fillStyle = f }
    x.beginPath(); x.arc(0, 0, r * .78, 0, 7); x.fill(); x.strokeStyle = low; x.globalAlpha = .4; x.lineWidth = .8; x.stroke()
    // A small star struck into it.
    x.rotate(c.spin); x.fillStyle = low; x.globalAlpha = .5; x.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * .2 : r * .48, a = i / 10 * Math.PI * 2; x.lineTo(Math.sin(a) * q, -Math.cos(a) * q) } x.closePath(); x.fill(); x.globalAlpha = 1
    x.restore()
    x.save(); x.translate(p.x, -c.y); x.rotate(p.turn); x.beginPath(); x.ellipse(0, -up, r, ry, 0, 0, 7); x.strokeStyle = picked ? '#fff' : hi; x.globalAlpha = picked ? 1 : .7; x.lineWidth = picked ? 2.6 : .8; x.stroke(); x.restore()
  }
  const inside = makeInside({ world, M, PULL, HALF, TALL, NECK, halfAt, coins: () => coins, pose, glass })
  const place = (x) => { x.save(); x.translate(jar.x, jar.y); x.rotate(jar.a) }
  jar.paint = (x, ms, { css, C, WHITE, mix, snow = 0, picked = null }) => {
    const tint = mix(C.teal, WHITE, .35), k = { css, C, WHITE, mix }; place(x)
    x.fillStyle = css(mix(C.forest, WHITE, .2), .13); x.beginPath(); x.ellipse(3, 4, HALF + 8, 7, 0, 0, 7); x.fill()
    glass(x); let f = x.createLinearGradient(-HALF, 0, HALF, 0); f.addColorStop(0, css(tint, .34)); f.addColorStop(.3, css(mix(tint, WHITE, .6), .22)); f.addColorStop(.75, css(mix(tint, WHITE, .5), .2)); f.addColorStop(1, css(tint, .4)); x.fillStyle = f; x.fill()
    x.strokeStyle = css(tint, .7); x.lineWidth = 1.2; x.beginPath(); x.ellipse(0, -TALL, NECK, 6, 0, Math.PI, Math.PI * 2); x.stroke()
    inside.paintCap(x, snow, true, k); inside.paintBack(x, k)
    for (const c of [...coins, ...inside.leaves()].sort((a, b) => a.y - b.y)) c.what ? inside.leaf1(x, c) : coin(x, c, c.id === picked)
    inside.paintFront(x, ms, k)
    glass(x); x.strokeStyle = css(mix(tint, C.forest, .25), .62); x.lineWidth = 2; x.stroke()
    x.lineCap = 'round'; x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 5; x.beginPath(); x.moveTo(-HALF + 8, -86); x.lineTo(-HALF + 8, -30); x.stroke(); x.lineWidth = 2.4; x.beginPath(); x.moveTo(HALF - 7, -80); x.lineTo(HALF - 7, -52); x.stroke()
    // The lip.
    f = x.createLinearGradient(-NECK, 0, NECK, 0); f.addColorStop(0, css(tint, .85)); f.addColorStop(.35, 'rgba(255,255,255,.9)'); f.addColorStop(1, css(tint, .85)); x.strokeStyle = f; x.lineWidth = 4.5; x.beginPath(); x.ellipse(0, -TALL, NECK + 2, 6.5, 0, 0, Math.PI); x.stroke()
    inside.paintCap(x, snow, false, k); inside.paintBeads(x, k)
    if (glint && ms > glint.t && ms < glint.t + 600 && coins.includes(glint.c)) { const k = Math.sin((ms - glint.t) / 600 * Math.PI), q = 9 * k, c = glint.c; x.save(); x.translate(pose(c).x + c.r * .4, -c.y - c.r * THICK / 2); x.strokeStyle = '#fff'; x.lineWidth = 1.8; for (const a of [0, Math.PI / 2]) { x.beginPath(); x.moveTo(-Math.cos(a) * q, -Math.sin(a) * q); x.lineTo(Math.cos(a) * q, Math.sin(a) * q); x.stroke() } x.restore() }
    if (flash > 0) { glass(x); x.fillStyle = `rgba(255,255,255,${flash * .6})`; x.fill() }
    x.restore()
  }
  return jar
}
