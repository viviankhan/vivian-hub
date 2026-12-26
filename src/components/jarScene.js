// The coin jar's own little world, drawn by Ground.jsx on its canvas: glass, coins
// that fall, roll and pile up, and what the weather does to them. The jar rides on
// the snow and floats on the rain; rain in it lifts the coins; wind rattles it, and
// thunder makes everything in it hop. What the coins are is lib/coinJar.js.
const HALF = 56, TALL = 126, NECK = 43, CORNER = 18
export const JAR = { half: HALF, tall: TALL }
const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
// light, middle, dark for a coin worth 1 to 5: copper, silver, gold, rose gold, opal
const TONES = [['#ffd9bd', '#d98d5f', '#8a4a28'], ['#ffffff', '#bcc5d2', '#6f7a8a'], ['#fff3b8', '#e8b83a', '#97690a'], ['#ffe6de', '#e59c8c', '#9b5347'], ['#ffffff', '#cfe3f5', '#8d86c4']]
const SIZE = [9, 10.5, 12, 13.5, 15]
const halfAt = (y) => (y < 94 ? HALF : y > 112 ? NECK : HALF + (NECK - HALF) * (y - 94) / 18)

export function makeJar() {
  let coins = [], waiting = [], clock = 0, fill = 0, boom = 4, flash = 0, glint = null
  const jar = { x: 0, y: 0, a: 0, coins: () => coins }
  const sizes = () => { const all = [...coins, ...waiting], area = all.reduce((n, c) => n + SIZE[c.worth - 1] ** 2 * Math.PI, 0), k = Math.min(1, Math.sqrt(6400 / Math.max(1, area))); for (const c of all) c.r = SIZE[c.worth - 1] * k }
  // seen: ids already in the jar last time. Those are just there; the rest drop in.
  jar.set = (list, seen) => {
    const have = new Map([...coins, ...waiting].map(c => [c.id, c])), ids = new Set(list.map(c => c.id)), fresh = []
    const gone = coins.length; coins = coins.filter(c => ids.has(c.id)); waiting = waiting.filter(c => ids.has(c.id))
    if (coins.length < gone) for (const c of coins) c.vy += 90
    for (const c of list) { const h = have.get(c.id); if (h) Object.assign(h, { title: c.title, worth: c.worth }); else fresh.push({ ...c, vx: 0, vy: 0, ang: Math.random() * 6 }) }
    let n = 0
    for (const c of fresh) if (seen.has(c.id)) coins.push({ ...c, x: ((n * 37) % 70) - 35, y: 14 + n++ * 5 }); else waiting.push({ ...c, x: (Math.random() - .5) * 34, y: 235, vy: -60 })
    sizes()
    if (n) for (let i = 0; i < 150; i++) step(1 / 60, 0, 0)
  }
  jar.settle = () => { for (const c of waiting) coins.push({ ...c, y: 20 + coins.length * 5 }); waiting = []; for (let i = 0; i < 200; i++) step(1 / 60, 0, 0) }
  const step = (dt, side, wet) => {
    for (const c of coins) {
      const under = clamp((wet - c.y + c.r) / (2 * c.r), 0, 1)
      c.vx += side * 900 * (1 - under * .6) * dt; c.vy += (-900 + under * 1150) * dt
      const drag = 1 - under * 3.2 * dt; c.vx *= drag; c.vy *= drag
      c.px = c.x; c.py = c.y; c.x += c.vx * dt; c.y += c.vy * dt
    }
    for (let k = 0; k < 7; k++) {
      for (let i = 0; i < coins.length; i++) for (let j = i + 1; j < coins.length; j++) {
        const a = coins[i], b = coins[j], dx = b.x - a.x, dy = b.y - a.y, need = a.r + b.r, d2 = dx * dx + dy * dy
        if (d2 >= need * need) continue
        const d = Math.sqrt(d2) || .01, m = (need - d) / d / 2; a.x -= dx * m; a.y -= dy * m; b.x += dx * m; b.y += dy * m
      }
      for (const c of coins) {
        if (c.y < c.r) c.y = c.r
        const h = halfAt(c.y) - c.r; if (c.y < 220) c.x = clamp(c.x, -h, h)
        const cx = Math.abs(c.x) - (HALF - CORNER), cy = CORNER - c.y, room = CORNER - c.r
        if (cx > 0 && cy > 0 && room > 0) { const d = Math.hypot(cx, cy); if (d > room) { c.x = Math.sign(c.x) * (HALF - CORNER + cx / d * room); c.y = CORNER - cy / d * room } }
      }
    }
    for (const c of coins) {
      const vx = (c.x - c.px) / dt, vy = (c.y - c.py) / dt, hit = c.vy < -160 && vy > c.vy * .5
      c.vx = vx * .985; c.vy = hit ? -c.vy * .22 : clamp(vy, -900, 420)
      if (Math.abs(c.vx) + Math.abs(c.vy) < 5) { c.vx = 0; c.vy = 0 }
      c.ang += c.vx * dt / c.r
    }
  }
  // now: { x, y (its foot, in page px from the top of the canvas), slope, lean, wind, storm, rain, water, sun }
  jar.move = (dt, ms, now) => {
    clock += dt; jar.x = now.x; jar.y = now.y; jar.a += (now.slope + now.lean * .05 - jar.a) * (dt ? Math.min(1, dt * 6) : 1)
    fill += ((now.rain ? .34 : now.water * .3) - fill) * Math.min(1, dt * .25)
    if (waiting.length && clock > .32) { clock = 0; coins.push(waiting.shift()); jar.onDrop?.(coins.at(-1).id) }
    if (now.storm && (boom -= dt) < 0) { boom = 4 + Math.random() * 6; flash = 1; for (const c of coins) { c.vy += 170 + Math.random() * 200; c.vx += (Math.random() - .5) * 160 } }
    flash = Math.max(0, flash - dt * 2.2)
    const gust = now.wind > .5 ? Math.sin(ms / 700) * Math.sin(ms / 2300) * .34 * now.wind : 0
    const side = now.lean * .95 - Math.sin(jar.a) + gust
    if (dt) for (let i = 0; i < 2; i++) step(dt / 2, side, fill * TALL + Math.sin(ms / 600) * 1.5)
    if (now.sun && coins.length && (!glint || ms > glint.t + 1100)) glint = { t: ms + Math.random() * 1500, c: coins[Math.floor(Math.random() * coins.length)] }
  }
  // Nothing in it is moving, so there is nothing new to draw.
  jar.resting = (ms) => !waiting.length && !flash && !(glint && ms > glint.t && ms < glint.t + 600) && coins.every(c => Math.abs(c.vx) + Math.abs(c.vy) < 9)
  jar.shine = (ms) => { if (coins.length) glint = { t: ms + 60, c: coins[Math.floor(Math.random() * coins.length)] } }
  jar.poke = (px, py) => { const [lx, ly] = local(px, py); for (const c of coins) { const d = Math.hypot(c.x - lx, c.y - ly); if (d < 60) { c.vy += (60 - d) * 6; c.vx += (c.x - lx) * 3 } } }
  const local = (px, py) => { const dx = px - jar.x, dy = py - jar.y, s = Math.sin(-jar.a), k = Math.cos(-jar.a); return [dx * k - dy * s, -(dx * s + dy * k)] }
  jar.at = (px, py) => { const [lx, ly] = local(px, py); return coins.map(c => [c, Math.hypot(c.x - lx, c.y - ly) - c.r]).filter(([, d]) => d < 7).sort((a, b) => a[1] - b[1])[0]?.[0] || null }
  jar.inside = (px, py) => { const [lx, ly] = local(px, py); return Math.abs(lx) < HALF + 8 && ly > -8 && ly < TALL + 14 }

  const glass = (x) => {
    x.beginPath(); x.moveTo(-NECK, -TALL); x.lineTo(-NECK, -114); x.bezierCurveTo(-NECK, -104, -HALF - 2, -106, -HALF - 2, -90); x.lineTo(-HALF - 2, -CORNER); x.quadraticCurveTo(-HALF - 2, 2, -HALF + CORNER, 2)
    x.lineTo(HALF - CORNER, 2); x.quadraticCurveTo(HALF + 2, 2, HALF + 2, -CORNER); x.lineTo(HALF + 2, -90); x.bezierCurveTo(HALF + 2, -106, NECK, -104, NECK, -114); x.lineTo(NECK, -TALL)
  }
  const coin = (x, c, ms, snow, picked) => {
    const [hi, mid, low] = TONES[c.worth - 1], r = c.r; x.save(); x.translate(c.x, -c.y)
    let f = x.createLinearGradient(-r, -r, r, r); f.addColorStop(0, hi); f.addColorStop(.5, mid); f.addColorStop(1, low); x.fillStyle = f; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill()
    x.strokeStyle = low; x.globalAlpha = .55; x.lineWidth = .8; x.stroke(); x.globalAlpha = 1
    if (c.worth === 5) { const g = x.createConicGradient(c.ang, 0, 0);['#ffc4dc', '#ffe9b0', '#c2f5d8', '#b7dcff', '#d9c4ff', '#ffc4dc'].forEach((q, i) => g.addColorStop(i / 5, q)); x.fillStyle = g } else { f = x.createLinearGradient(r, r, -r, -r); f.addColorStop(0, hi); f.addColorStop(1, mid); x.fillStyle = f }
    x.beginPath(); x.arc(0, 0, r * .74, 0, 7); x.fill()
    // A small star struck into it, so you can see it roll.
    x.save(); x.rotate(c.ang); x.fillStyle = low; x.globalAlpha = .5; x.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * .19 : r * .44, a = i / 10 * Math.PI * 2; x.lineTo(Math.sin(a) * q, -Math.cos(a) * q) } x.closePath(); x.fill(); x.restore()
    if (picked) { x.strokeStyle = '#fff'; x.lineWidth = 2.4; x.beginPath(); x.arc(0, 0, r + 1.5, 0, 7); x.stroke() }
    if (snow > 0) { x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.arc(0, 0, r, Math.PI * 1.18, Math.PI * 1.82); x.quadraticCurveTo(0, -r * (.75 - snow * .2), -r * .84, -r * .54); x.fill() }
    x.restore()
  }
  const place = (x) => { x.save(); x.translate(jar.x, jar.y); x.rotate(jar.a) }
  jar.paint = (x, ms, { css, C, WHITE, mix, snow = 0, picked = null }) => {
    const tint = mix(C.teal, WHITE, .35); place(x)
    x.fillStyle = css(mix(C.forest, WHITE, .2), .13); x.beginPath(); x.ellipse(3, 4, HALF + 8, 7, 0, 0, 7); x.fill()
    glass(x); let f = x.createLinearGradient(-HALF, 0, HALF, 0); f.addColorStop(0, css(tint, .34)); f.addColorStop(.3, css(mix(tint, WHITE, .6), .22)); f.addColorStop(.75, css(mix(tint, WHITE, .5), .2)); f.addColorStop(1, css(tint, .4)); x.fillStyle = f; x.fill()
    x.strokeStyle = css(tint, .7); x.lineWidth = 1.2; x.beginPath(); x.ellipse(0, -TALL, NECK, 6, 0, Math.PI, Math.PI * 2); x.stroke()
    for (const c of coins) coin(x, c, ms, snow, c.id === picked)
    if (fill > .015) { x.save(); glass(x); x.clip(); const y = -fill * TALL; x.rotate(-jar.a * .8); x.beginPath(); x.moveTo(-80, 20); for (let i = -80; i <= 80; i += 8) x.lineTo(i, y + Math.sin(i * .09 + ms / 420) * 1.5); x.lineTo(80, 20); x.closePath(); x.fillStyle = css(mix(C.teal, [.5, .72, .95], .5), .36); x.fill(); x.restore() }
    glass(x); x.strokeStyle = css(mix(tint, C.forest, .25), .62); x.lineWidth = 2; x.stroke()
    x.lineCap = 'round'; x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 5; x.beginPath(); x.moveTo(-HALF + 8, -86); x.lineTo(-HALF + 8, -30); x.stroke(); x.lineWidth = 2.4; x.beginPath(); x.moveTo(HALF - 7, -80); x.lineTo(HALF - 7, -52); x.stroke()
    // The lip.
    f = x.createLinearGradient(-NECK, 0, NECK, 0); f.addColorStop(0, css(tint, .85)); f.addColorStop(.35, 'rgba(255,255,255,.9)'); f.addColorStop(1, css(tint, .85)); x.strokeStyle = f; x.lineWidth = 4.5; x.beginPath(); x.ellipse(0, -TALL, NECK + 2, 6.5, 0, 0, Math.PI); x.stroke()
    if (snow > 0) { x.strokeStyle = '#fff'; x.lineWidth = 4 + snow * 6; x.beginPath(); x.ellipse(0, -TALL - 2, NECK + 1, 6, 0, .1, Math.PI - .1); x.stroke(); const g = x.createLinearGradient(0, 0, 0, -70); g.addColorStop(0, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); glass(x); x.fillStyle = g; x.fill() }
    if (glint && ms > glint.t && ms < glint.t + 600 && coins.includes(glint.c)) { const k = Math.sin((ms - glint.t) / 600 * Math.PI), q = 9 * k, c = glint.c; x.save(); x.translate(c.x + c.r * .3, -c.y - c.r * .4); x.strokeStyle = '#fff'; x.lineWidth = 1.8; for (const a of [0, Math.PI / 2]) { x.beginPath(); x.moveTo(-Math.cos(a) * q, -Math.sin(a) * q); x.lineTo(Math.cos(a) * q, Math.sin(a) * q); x.stroke() } x.restore() }
    if (flash > 0) { glass(x); x.fillStyle = `rgba(255,255,255,${flash * .6})`; x.fill() }
    x.restore()
  }
  return jar
}
