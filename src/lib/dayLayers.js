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

export function taskLook({ startMs, endMs }, checkins, pts = points(checkins)) {
  if (!Number.isFinite(startMs)) return null
  const end = Number.isFinite(endMs) && endMs > startMs ? endMs : startMs
  const a = moodAt(null, startMs, pts), b = moodAt(null, end, pts)
  if (!a && !b) return null
  const mid = moodAt(null, (startMs + end) / 2, pts) || a || b
  const unwell = mid.health != null && mid.health <= 2.5
  return {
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
  return { apps, songs: heard.length, song: heard.length ? { track: heard[0].track, artist: heard[0].artist } : null }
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
    const drips = 7, prof = [12, 5, 0, 5, 12], pts = ['0% 0%', '100% 0%']
    for (let d = drips - 1; d >= 0; d--) {
      for (let k = prof.length - 1; k >= 0; k--) {
        const x = ((d + k / (prof.length - 1)) / drips) * 100
        const lift = prof[k] + (d % 2 ? 4 : 0)      // every other drip hangs a little shorter
        pts.push(`${x.toFixed(2)}% calc(100% - ${lift}px)`)
      }
    }
    return `polygon(${pts.join(', ')})`
  }
  return ''
}
