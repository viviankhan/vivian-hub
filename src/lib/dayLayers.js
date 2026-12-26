// src/lib/dayLayers.js
// ─────────────────────────────────────────────────────────────
// The layers under a stretch of the day, read from what was recorded around
// it. A task on the timeline is not just its title: you were in some mood
// through it, it felt healthy or it didn't, something was playing, some app
// was open. These turn the records into what the timeline draws.
//
//   moodAt(checkins, ms)        how you were at a moment, from the check-ins
//                               either side of it → { mood, health } | null
//   taskLook(span, checkins)    how to paint a task for the mood it sat in:
//                               { from, to, shape }  — light for high, dark for
//                               low, sliding from one to the other down the
//                               task; shape 'spiky' when it was a high that
//                               felt unhealthy, 'drippy' when a low that did
//   layersFor(span, { sessions, plays })   what was on through it:
//                               { apps: [{ app, mins }], songs: n, song }
//
// Pure: tests/mindWatch.test.mjs.
// ─────────────────────────────────────────────────────────────

const HOUR = 3600000
// A check-in speaks for the time around it, not for the whole day.
const REACH_MS = 5 * HOUR

const points = (checkins) => (checkins || [])
  .map(c => ({ t: Date.parse(c.ts), mood: Number(c.moodFine ?? c.mood), health: c.health != null ? Number(c.health) : null }))
  .filter(p => Number.isFinite(p.t) && Number.isFinite(p.mood))
  .sort((a, b) => a.t - b.t)

export function moodAt(checkins, ms, pts = points(checkins)) {
  let before = null, after = null
  for (const p of pts) { if (p.t <= ms) before = p; else { after = p; break } }
  const okB = before && ms - before.t <= REACH_MS, okA = after && after.t - ms <= REACH_MS
  if (okB && okA) {
    const k = (ms - before.t) / ((after.t - before.t) || 1)
    const mix = (a, b) => (a == null ? b : b == null ? a : a + (b - a) * k)
    return { mood: before.mood + (after.mood - before.mood) * k, health: mix(before.health, after.health) }
  }
  if (okB) return { mood: before.mood, health: before.health }
  if (okA) return { mood: after.mood, health: after.health }
  return null
}

// Mood 1–5 → a veil over the task's own colour: white for high, dark for low,
// nothing at the middle. Kept gentle; the task's colour still reads through.
export function veil(mood) {
  if (!Number.isFinite(mood)) return 'transparent'
  const tone = Math.max(-1, Math.min(1, (mood - 3) / 2))
  return tone >= 0 ? `rgba(255,255,255,${(tone * 0.5).toFixed(3)})` : `rgba(22,26,48,${(-tone * 0.46).toFixed(3)})`
}

// How strongly the mood tints a moment, -1 (low, dark) to 1 (high, light).
// Between two check-ins it slides from one to the other. Away from a lone
// check-in it eases back to nothing, so the colour is deepest at the moment
// you said it and thins out the further the day gets from it. That is what
// makes it a gradient and not a flat film: the tint follows time.
export function toneAt(checkins, ms, pts = points(checkins)) {
  let before = null, after = null
  for (const p of pts) { if (p.t <= ms) before = p; else { after = p; break } }
  const near = (p) => (p ? Math.max(0, 1 - Math.abs(ms - p.t) / REACH_MS) : 0)
  const tone = (p) => Math.max(-1, Math.min(1, (p.mood - 3) / 2))
  const ease = (x) => x * x * (3 - 2 * x)
  const wB = near(before), wA = near(after)
  if (wB > 0 && wA > 0) {
    const k = ease((ms - before.t) / ((after.t - before.t) || 1))
    return tone(before) + (tone(after) - tone(before)) * k
  }
  if (wB > 0) return tone(before) * ease(wB)
  if (wA > 0) return tone(after) * ease(wA)
  return 0
}
// Low darkens, high lightens, and both stay the thing's own colour: a deeper
// shade of it, or a paler one. Never a different hue laid over the top.
const rgbOf = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim()) || /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(String(hex || '').trim())
  if (!m) return [120, 120, 130]
  const h = m.length === 2 ? m[1] : m[1] + m[1] + m[2] + m[2] + m[3] + m[3]
  return [0, 2, 4].map(n => parseInt(h.slice(n, n + 2), 16))
}
const toneColor = (tone, k, base) => {
  const [r, g, b] = rgbOf(base)
  return tone >= 0
    ? `rgba(${[r, g, b].map(v => Math.round(v + (255 - v) * 0.78)).join(',')},${(tone * 0.5 * k).toFixed(3)})`
    : `rgba(${[r, g, b].map(v => Math.round(v * 0.42)).join(',')},${(-tone * 0.6 * k).toFixed(3)})`
}
// The look as a CSS gradient down the task, in shades of `base` (the task's
// or block's own colour). `k` scales it: 1 on a small pill, less on a block.
export function veilCss(look, k = 1, base = '#78788A') {
  const t = look?.tones
  if (!t || !t.length) return 'none'
  return `linear-gradient(to bottom, ${t.map((x, i) => `${toneColor(x, k, base)} ${Math.round((i / (t.length - 1)) * 100)}%`).join(', ')})`
}

export function taskLook({ startMs, endMs }, checkins, pts = points(checkins)) {
  if (!Number.isFinite(startMs)) return null
  const end = Number.isFinite(endMs) && endMs > startMs ? endMs : startMs
  const a = moodAt(null, startMs, pts), b = moodAt(null, end, pts)
  if (!a && !b) return null
  const mid = moodAt(null, (startMs + end) / 2, pts) || a || b
  const unwell = mid.health != null && mid.health <= 2.5
  const N = 6, tones = []
  for (let i = 0; i <= N; i++) tones.push(Number(toneAt(null, startMs + ((end - startMs) * i) / N, pts).toFixed(3)))
  return {
    tones,
    from: veil((a || b).mood), to: veil((b || a).mood), mood: mid.mood, health: mid.health,
    shape: unwell && mid.mood >= 3.5 ? 'spiky' : unwell && mid.mood <= 2.5 ? 'drippy' : null,
  }
}

export function layersFor({ startMs, endMs }, { sessions = [], plays = [] } = {}) {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return { apps: [], songs: 0, song: null }
  const by = new Map()
  for (const s of sessions || []) {
    const over = Math.min(s.e, endMs) - Math.max(s.s, startMs)
    if (over <= 0 || !s.app) continue
    by.set(s.app, (by.get(s.app) || 0) + over)
  }
  const apps = [...by].map(([app, ms]) => ({ app, mins: Math.round(ms / 60000) })).filter(a => a.mins >= 1).sort((x, y) => y.mins - x.mins)
  const heard = (plays || []).filter(p => p.at >= startMs && p.at < endMs)
  return { apps, songs: heard.length, song: heard.length ? { track: heard[0].track, artist: heard[0].artist, cover: heard[0].cover || null } : null }
}

// The pill's outline as an SVG path, for a pill `w` wide and `h` tall.
//   spiky:  a zigzag down both sides (a high that felt unwell)
//   drippy: rounded top, three drips of different lengths hanging off the bottom
export function pillPath(shape, w, h) {
  if (shape === 'spiky') {
    const step = 9, d = 5
    const n = Math.max(2, Math.round(h / step))
    const pts = []
    for (let i = 0; i <= n; i++) pts.push([i % 2 ? d : 0, (h * i) / n])
    for (let i = n; i >= 0; i--) pts.push([i % 2 ? w - d : w, (h * i) / n])
    return 'M' + pts.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + ' Z'
  }
  if (shape === 'drippy') {
    const r = w / 2, base = Math.max(r, h - 16)          // where the body stops and the drips begin
    const dw = w / 3, dr = dw / 2
    const drops = [7, 16, 10].map(len => Math.min(len, Math.max(2, h - base)))
    let p = `M0 ${r} A${r} ${r} 0 0 1 ${w} ${r} L${w} ${base}`
    for (let i = 2; i >= 0; i--) {
      const x1 = dw * (i + 1), x0 = dw * i, y = base + drops[i] - dr
      p += ` L${x1.toFixed(1)} ${Math.max(base, y).toFixed(1)} A${dr.toFixed(1)} ${dr.toFixed(1)} 0 0 1 ${x0.toFixed(1)} ${Math.max(base, y).toFixed(1)} L${x0.toFixed(1)} ${base}`
    }
    return p + ' Z'
  }
  return ''
}

// The same outlines for a container block's wash, whose size isn't known in
// pixels: a CSS polygon in percentages. Spiky teeth down both sides; drips
// along the bottom edge.
export function bandClip(shape) {
  if (shape === 'spiky') {
    const n = 12, pts = []
    for (let i = 0; i <= n; i++) pts.push(`${i % 2 ? '7px' : '0px'} ${((i / n) * 100).toFixed(1)}%`)
    for (let i = n; i >= 0; i--) pts.push(`${i % 2 ? 'calc(100% - 7px)' : '100%'} ${((i / n) * 100).toFixed(1)}%`)
    return `polygon(${pts.join(', ')})`
  }
  if (shape === 'drippy') {
    // [centre %, half-width %, length px]: uneven, like something running down.
    const D = 20, drops = [[9, 4.5, 20], [24, 3.5, 9], [43, 5, 16], [61, 3, 6], [77, 4.5, 20], [91, 3.5, 12]]
    const pts = ['0% 0%', '100% 0%', `100% calc(100% - ${D}px)`]
    for (let d = drops.length - 1; d >= 0; d--) {
      const [c, hw, len] = drops[d]
      for (let k = 8; k >= -8; k--) {
        const u = k / 8
        pts.push(`${(c + u * hw).toFixed(2)}% calc(100% - ${(D - len * Math.sqrt(1 - u * u)).toFixed(1)}px)`)
      }
    }
    pts.push(`0% calc(100% - ${D}px)`)
    return `polygon(${pts.join(', ')})`
  }
  return ''
}
