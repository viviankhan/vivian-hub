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

// Songs within ten minutes of each other are one stretch of listening.
export function songMarks(plays, { from, to }) {
  const day = (plays || []).filter(p => p.at >= from && p.at < to).sort((a, b) => a.at - b.at)
  const out = []
  for (const p of day) {
    const last = out.at(-1)
    if (last && p.at - last.e <= 10 * MIN) { last.e = p.at + 3 * MIN; last.n++; last.tracks.push(p.track); continue }
    out.push({ s: p.at, e: p.at + 3 * MIN, n: 1, tracks: [p.track], first: p })
  }
  return out.map(m => ({ s: m.s, e: Math.min(m.e, to), color: '#5FA98A', glyph: '♪', col: 0,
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
