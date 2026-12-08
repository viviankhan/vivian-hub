// src/lib/dayLanes.js
// ─────────────────────────────────────────────────────────────
// What each layer of the day draws down the right side of the timeline
// (components/DayLayers.jsx). Each lane is a list of marks:
//   { s, e, color, glyph, label, col }   s/e in ms, e === s for a moment
// `col` spreads marks that overlap in time side by side (0, 1, 2).
//
//   appMarks(sessions, day)     one per stretch an app was open
//   songMarks(plays, day)       songs played close together are one stretch
//   placeMarks(rows)            stays and trips (lib/dayPath.js rows)
//   moodStops(checkins, day)    the check-ins, for the mood ribbon
//
// Pure: tests/dayLanes.test.mjs.
// ─────────────────────────────────────────────────────────────
import { appColor } from './usage.js'
import { cloudTint, cloudShade, moodMeta } from './wellness.js'

const MIN = 60000
export const LAYERS = [
  { id: 'apps', label: 'Apps' },
  { id: 'places', label: 'Places' },
  { id: 'mood', label: 'Mood and body' },
  { id: 'songs', label: 'Songs' },
]

// Side-by-side columns for marks that overlap in time.
export function spread(marks, max = 3) {
  const ends = []
  return [...marks].sort((a, b) => a.s - b.s).map(m => {
    let col = ends.findIndex(e => e <= m.s)
    if (col < 0) col = ends.length < max ? ends.length : ends.indexOf(Math.min(...ends))
    ends[col] = Math.max(m.e, m.s + 4 * MIN)
    return { ...m, col }
  })
}

// "Crunchyroll" → "C", "Prime Video" → "PV": what goes in the app's badge.
export function appInitials(name) {
  const w = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!w.length) return '?'
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0][0]).toUpperCase()
}

export function appMarks(sessions, { from, to }) {
  return spread((sessions || []).filter(x => x.app && x.e > from && x.s < to)
    .map(x => ({ s: Math.max(x.s, from), e: Math.min(x.e, to), color: appColor(x.app), glyph: appInitials(x.app), label: x.app }))
    .filter(x => x.e - x.s >= MIN))
}

// Songs as album covers down the lane. One cover per run of plays from the
// same album (so an album played through is one cover, not twelve), placed
// where the run began. Plays with no known cover fall back to a note, and
// those within ten minutes of each other are one stretch of listening.
export function songMarks(plays, { from, to }) {
  const day = (plays || []).filter(p => p.at >= from && p.at < to).sort((a, b) => a.at - b.at)
  const out = []
  for (const p of day) {
    const last = out.at(-1)
    if (last && (last.cover || null) === (p.cover || null) && p.at - last.e <= 10 * MIN) { last.e = p.at + 3 * MIN; last.n++; continue }
    out.push({ s: p.at, e: p.at + 3 * MIN, n: 1, first: p, cover: p.cover || null })
  }
  return out.map(m => ({ s: m.s, e: Math.min(m.e, to), color: '#5FA98A', glyph: '♪', col: 0, cover: m.cover,
    label: m.n === 1 ? `${m.first.track} · ${m.first.artist}` : `${m.n} songs, from ${m.first.track} · ${m.first.artist}` }))
}

const MODE_GLYPH = { walk: '🚶', bike: '🚲', car: '🚗', bus: '🚌' }
export function placeMarks(rows) {
  return (rows || []).map(r => ({
    s: r.start, e: r.end, col: 0, travel: r.kind === 'travel',
    color: r.kind === 'travel' ? '#9AA7B5' : '#4A9EB5',
    glyph: r.kind === 'travel' ? (MODE_GLYPH[r.mode] || '→') : '📍',
    label: r.label,
  }))
}

// The check-ins as points along the day: colour from the feelings tagged,
// lightness from healthy ↔ sick, width from energy.
export function moodStops(checkins, { from, to }) {
  return (checkins || []).map(c => ({ at: Date.parse(c.ts), c }))
    .filter(x => Number.isFinite(x.at) && x.at >= from && x.at < to)
    .sort((a, b) => a.at - b.at)
    .map(({ at, c }) => ({
      at, color: cloudShade((c.emotions || []).length ? cloudTint(c.emotions) : moodMeta(c.mood).color, c.health ?? null),
      width: Math.round(4 + 3 * (Math.max(1, Math.min(5, Number(c.energy && c.energy !== 3 ? c.energy : (c.moodFine ?? c.mood)) || 3)) - 1)),
      checkin: c,
    }))
}

// When you were asleep, read off the phone: the longest stretch of at least
// three hours with no app open that begins between 8 PM the evening before
// and 6 AM. It starts when you actually put the phone down (not at a planned
// bedtime) and ends when you first picked it up. Returned cut to the day:
// [{ s, e, fullS, fullE }]. Nothing when the phone recorded nothing either
// side of the night, since then there is no way to tell.
const HOUR = 60 * MIN
export function sleepSpans(sessions, { from, to }) {
  const out = []
  // This morning's night, and tonight's once it has begun.
  for (const night of [from, to]) {
    const lo = night - 4 * HOUR, hi = night + 14 * HOUR
    const use = (sessions || []).filter(x => x.e > lo - 8 * HOUR && x.s < hi + 8 * HOUR).sort((a, b) => a.s - b.s)
    let best = null
    for (let i = 0; i < use.length - 1; i++) {
      const a = Math.max(...use.slice(0, i + 1).map(x => x.e)), b = use[i + 1].s
      if (b - a < 3 * HOUR || a < lo || a > night + 6 * HOUR) continue
      if (!best || b - a > best.fullE - best.fullS) best = { fullS: a, fullE: b }
    }
    if (!best) continue
    const s = Math.max(best.fullS, from), e = Math.min(best.fullE, to)
    if (e > s) out.push({ s, e, ...best })
  }
  return out
}

// The mood ribbon's pieces: from each check-in toward the next, but never
// through sleep. A piece that would run into the night stops where you put
// the phone down; nothing is drawn again until you check in after waking.
// A check-in logged in the small hours (you woke and said so) still shows,
// briefly, on its own.
export function ribbonPieces(stops, sleeps, until) {
  const out = []
  stops.forEach((m, i) => {
    const next = stops[i + 1]
    let e = next ? next.at : Math.min(m.at + 2 * HOUR, Math.max(until, m.at + 20 * MIN))
    let to = next ? next.color : null, w1 = next ? next.width : 2
    const inSleep = (sleeps || []).find(z => m.at >= z.s && m.at < z.e)
    const ahead = (sleeps || []).filter(z => z.s >= m.at && z.s < e).sort((a, b) => a.s - b.s)[0]
    if (inSleep) { e = Math.min(e, m.at + 20 * MIN); to = null; w1 = 2 }
    else if (ahead) { e = Math.max(ahead.s, m.at + 5 * MIN); to = null; w1 = 2 }
    out.push({ s: m.at, e, from: m.color, to, w0: m.width, w1, checkin: m.checkin })
  })
  return out
}

// The colour an album cover leaves behind it. Given the cover's pixels (RGBA
// bytes, any small size), the average of its more colourful pixels, so a
// cover that is mostly black or white with one bright shape trails in that
// shape's colour. Falls back to the plain average, then to grey.
export function coverColor(data) {
  let r = 0, g = 0, b = 0, w = 0, ar = 0, ag = 0, ab = 0, n = 0
  for (let i = 0; i + 3 < (data?.length || 0); i += 4) {
    if (data[i + 3] < 128) continue
    const R = data[i], G = data[i + 1], B = data[i + 2]
    const max = Math.max(R, G, B), min = Math.min(R, G, B)
    ar += R; ag += G; ab += B; n++
    const sat = max ? (max - min) / max : 0
    if (sat < 0.25 || max < 50) continue
    const k = sat * sat
    r += R * k; g += G * k; b += B * k; w += k
  }
  if (!n) return '#8C96A3'
  const c = w > n * 0.01 ? [r / w, g / w, b / w] : [ar / n, ag / n, ab / n]
  return '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
}
// When the picture's pixels can't be read (the image host doesn't allow it),
// a steady colour made from the album's address, so each album still has its own.
export function coverFallbackColor(url) {
  let h = 0
  for (const ch of String(url || '')) h = (h * 31 + ch.charCodeAt(0)) % 360
  return `hsl(${h}, 55%, 58%)`
}
