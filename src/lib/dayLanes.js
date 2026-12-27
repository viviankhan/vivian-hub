// src/lib/dayLanes.js
// ─────────────────────────────────────────────────────────────
// What each layer of the day draws down the right side of the timeline
// (components/DayLayers.jsx). Each lane is a list of marks:
//   { s, e, color, glyph, label, col }   s/e in ms, e === s for a moment
// `col` spreads marks that overlap in time side by side (0, 1, 2).
//
//   appMarks(sessions, day)     one per stretch an app was open
//   songMarks(plays, day)       songs played close together, five to a mark or more where they'd crowd
//   placeMarks(rows)            stays and trips (lib/dayPath.js rows)
//   moodRuns(pieces)           your moods, washed behind the lanes
//   sleepSpans(sessions, day)   the night, shaded behind the lanes
//
// Pure: tests/dayLanes.test.mjs.
// ─────────────────────────────────────────────────────────────
import { appColor, themeShade } from './usage.js'
import { cloudTint, cloudShade, moodMeta } from './wellness.js'

const MIN = 60000
export const LAYERS = [
  { id: 'apps', label: 'Apps' },
  { id: 'places', label: 'Places' },
  { id: 'songs', label: 'Songs' },
]

// How wide the sidebar is: `strip` for the buttons, then a lane for each
// layer that has something in it: a 22px icon and 16px clear before the next,
// or before the sidebar's left edge.
export const LANE_W = 38
export const laneLayout = (count, strip) => ({ laneW: LANE_W, panelW: strip + count * LANE_W + (count ? 4 : 0) })

// The parts of the sidebar with nothing in them, to fade away. In pixels down
// the day: `busy` is [top, bottom] for everything drawn and `high` the day's
// full height. What's still to come has nothing in it either, so it is clear too.
//   → [{ y0, y1, fadeIn, fadeOut }]   it fades out over fadeIn from y0, and
//     back over fadeOut before y1; 0 at an end of the day, where nothing follows
// A shorter gap fades over less. Only one too small to see through stays as it is.
// What's drawn, less the time asleep: only the night sky is behind that, even
// when a place or an app ran right through it.
export function awakeOnly(busy, asleep) {
  let out = busy
  for (const [s, e] of asleep) out = out.flatMap(([a, b]) => (b <= s || a >= e ? [[a, b]] : [[a, s], [e, b]].filter(([x, y]) => y > x)))
  return out
}
export const FADE = 90, FADE_ROOM = 14
export function clearStretches(busy, high) {
  const out = []
  let y = 0
  const gap = (a, b) => {
    const y0 = a > 0 ? a + FADE_ROOM : 0, y1 = b < high ? b - FADE_ROOM : high
    const f = Math.min(FADE, Math.round((y1 - y0) * .4)), fadeIn = a > 0 ? f : 0, fadeOut = b < high ? f : 0
    if (y1 - y0 >= 40) out.push({ y0, y1, fadeIn, fadeOut })
  }
  for (const [a, b] of [...busy].filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b)).sort((p, q) => p[0] - q[0])) {
    if (a > y) gap(y, a)
    y = Math.max(y, b)
  }
  if (high > y) gap(y, high)
  return out
}
// Those stretches as a CSS mask. `over`: how far the masked box starts above the day.
const EASE = [[0, 1], [.2, .86], [.4, .58], [.6, .3], [.8, .09], [1, 0]]
export function fadeMask(clear, over = 0) {
  const stop = (y, a) => `rgba(0,0,0,${a}) ${Math.round(y + over)}px`
  const stops = clear.flatMap(c => [
    ...(c.fadeIn ? EASE.map(([t, a]) => stop(c.y0 + t * c.fadeIn, a)) : [stop(c.y0 - over, 0)]),
    ...(c.fadeOut ? [...EASE].reverse().map(([t, a]) => stop(c.y1 - t * c.fadeOut, a)) : [stop(c.y1 + over, 0)]),
  ])
  return `linear-gradient(${stops.join(', ')})`
}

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

// "Crunchyroll" → "C, "Prime Video" → "PV": what goes in the app's badge.
export function appInitials(name) {
  const w = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!w.length) return '?'
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0][0]).toUpperCase()
}

// One mark per stretch on the phone (app use with no gap over ten minutes),
// not one per app opening. The mark is the app you were in most, with how
// many apps the stretch covered; tapping it opens the breakdown.
export function appMarks(sessions, { from, to }) {
  const day = (sessions || []).filter(x => x.app && x.e > from && x.s < to)
    .map(x => ({ app: x.app, s: Math.max(x.s, from), e: Math.min(x.e, to) }))
    .filter(x => x.e - x.s >= 5000).sort((a, b) => a.s - b.s)
  const runs = []
  for (const x of day) {
    const last = runs.at(-1)
    if (last && x.s - last.e <= 10 * MIN) { last.e = Math.max(last.e, x.e); last.uses.push(x); continue }
    runs.push({ s: x.s, e: x.e, uses: [x] })
  }
  return runs.filter(r => r.e - r.s >= MIN).map(r => {
    const b = appBreakdown(r.uses)
    const top = b.apps[0]
    return { s: r.s, e: r.e, col: 0, app: top.app, color: top.color, glyph: top.glyph, badge: b.apps.length > 1 ? b.apps.length : null, uses: r.uses,
      label: b.apps.length > 1 ? `${top.app} and ${b.apps.length - 1} more` : top.app }
  })
}
// A stretch's app use, two ways: per app (time and how many times opened,
// most time first), and in order (back-to-back uses of one app joined).
export function appBreakdown(uses) {
  const list = [...(uses || [])].sort((a, b) => a.s - b.s)
  const by = new Map()
  for (const u of list) { const v = by.get(u.app) || { app: u.app, ms: 0, opens: 0 }; v.ms += u.e - u.s; v.opens++; by.set(u.app, v) }
  const apps = [...by.values()].sort((a, b) => b.ms - a.ms).map(v => ({ app: v.app, mins: Math.max(1, Math.round(v.ms / MIN)), opens: v.opens, color: appColor(v.app), glyph: appInitials(v.app) }))
  const rows = []
  for (const u of list) {
    const last = rows.at(-1)
    if (last && last.app === u.app && u.s - last.e <= 2 * MIN) { last.e = Math.max(last.e, u.e); last.opens++; continue }
    rows.push({ app: u.app, s: u.s, e: u.e, opens: 1, color: appColor(u.app), glyph: appInitials(u.app) })
  }
  return { apps, rows: rows.map(r => ({ ...r, mins: Math.max(1, Math.round((r.e - r.s) / MIN)) })), totalMins: Math.max(1, Math.round(list.reduce((a, u) => a + (u.e - u.s), 0) / MIN)) }
}

// Songs, a mark for every five in a stretch of listening (plays within ten
// minutes of each other), each where it was on the day, so fifty songs are
// never one mark. Where fives would crowd each other it is tens, and so on: `y`
// gives a time's place in pixels, and marks are kept SONG_ROOM apart. The mark
// is the cover you heard most in that group; its trail runs until the next. Tapping it lists them, with a song on repeat
// as "×4" and not as four rows.
export const SONGS_EACH = 5, SONG_ROOM = 34
export function songMarks(plays, { from, to }, y = null) {
  const day = (plays || []).filter(p => p.at >= from && p.at < to).sort((a, b) => a.at - b.at)
  const runs = []
  for (const p of day) {
    const last = runs.at(-1)
    if (last && p.at - last.e <= 10 * MIN) { last.e = p.at + 3 * MIN; last.plays.push(p); continue }
    runs.push({ s: p.at, e: p.at + 3 * MIN, plays: [p] })
  }
  const groups = runs.flatMap(r => {
    let each = SONGS_EACH
    const starts = () => r.plays.filter((_, i) => i % each === 0)
    while (y && each < r.plays.length && starts().some((p, i, all) => i && y(p.at) - y(all[i - 1].at) < SONG_ROOM)) each += SONGS_EACH
    return starts().map((p, i, all) => ({ s: p.at, e: all[i + 1]?.at ?? r.e, plays: r.plays.slice(i * each, (i + 1) * each) }))
  })
  return groups.map(m => {
    const tally = (keyOf) => { const c = new Map(); for (const p of m.plays) { const k = keyOf(p); if (k) c.set(k, (c.get(k) || 0) + 1) } return [...c].sort((a, b) => b[1] - a[1]) }
    const tracks = tally(p => `${p.track} · ${p.artist}`)
    const cover = tally(p => p.cover || '')[0]?.[0] || null
    const n = m.plays.length
    const top = tracks.slice(0, 3).map(([t, k]) => (k > 1 ? `${t} ×${k}` : t))
    return { s: m.s, e: Math.min(m.e, to), color: themeShade(m.plays[0].track), glyph: '♪', col: 0, cover, plays: m.plays,
      label: n === 1 ? tracks[0][0] : `${n} songs, from ${m.plays[0].track} · ${m.plays[0].artist}`,
      lines: n === 1 ? null : [`${n} songs${tracks.length < n ? ` (${tracks.length} different)` : ''}`, ...top, ...(tracks.length > 3 ? [`and ${tracks.length - 3} more`] : [])] }
  })
}

// Bloom icons for each way of getting somewhere; DayLayers draws them.
const MODE_GLYPH = { walk: 'glyph:walk', bike: 'glyph:bike', car: 'glyph:car', bus: 'glyph:bus', train: 'glyph:train' }
export function placeMarks(rows) {
  // Where it is on the map: the spot itself, or a trip's two ends (the stay
  // before it, and the one after or, still going, the last place it was seen).
  const at = (r) => (r && Number.isFinite(r.lat) && Number.isFinite(r.lng) ? { lat: r.lat, lng: r.lng } : null)
  return (rows || []).map((r, i, all) => ({
    spots: (r.kind === 'travel' ? [at(all[i - 1]), at(all[i + 1]) || at(r)] : [at(r)]).filter(Boolean),
    ongoing: !!r.ongoing, unnamed: r.label === 'Unnamed spot',
    s: r.start, e: r.end, col: 0, travel: r.kind === 'travel',
    color: r.kind === 'travel' ? 'color-mix(in srgb, var(--forest) 45%, #C3C8CC)' : 'var(--teal)',
    glyph: r.kind === 'travel' ? (MODE_GLYPH[r.mode] || '→') : 'glyph:pin',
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
// What you logged yourself (`nights`, lib/sleep.js) comes first. The Sleep block
// uses these same times (Today.jsx), so the two always line up.
const evening = (ms) => { const d = new Date(ms - 12 * HOUR); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export function sleepSpans(sessions, { from, to }, nights = []) {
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
    const said = (nights || []).find(n => n && n.date === evening(night))
    const bed = said?.bedSrc === 'you' && Number.isFinite(said.bedMs) ? said.bedMs : best?.fullS
    const wake = said?.wakeSrc === 'you' && Number.isFinite(said.wakeMs) ? said.wakeMs : best?.fullE
    if (!(wake > bed)) continue
    best = { fullS: bed, fullE: wake, night }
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

// The same pieces joined into unbroken stretches, as points down the day:
// `w` is how far it swells across the sidebar (0 to 1, your energy) and
// `color` how you felt. A stretch ends by thinning out and fading.
export function moodRuns(pieces) {
  const runs = []
  let run = null
  for (const p of pieces) {
    if (!run) { run = []; runs.push(run) }
    run.push({ at: p.s, color: p.from, w: p.w0 / 16, fade: false })
    if (!p.to) { run.push({ at: p.e, color: p.from, w: p.w1 / 16, fade: true }); run = null }
  }
  return runs
}
// A stretch softened, so no colour or width ever starts, stops or changes at a
// line: it eases in, melts from one feeling to the next however close together
// they were logged, and eases out. `points` are moodRuns' with `y` in pixels.
//   → [{ y, w, color, a }] every few pixels, `a` how strong it is there (0 to 1)
export const MELT = 130   // how far it spreads either side, in pixels
const rgb = (c) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
export function meltRun(points, { reach = MELT, step = 12 } = {}) {
  const pts = points.map(p => ({ ...p, c: rgb(p.color), a: p.fade ? 0 : 1 }))
  const first = pts[0], last = pts[pts.length - 1]
  // How it was before softening, at any height.
  const raw = (y) => {
    if (y < first.y) return { ...first, a: 0 }
    const i = pts.findIndex(p => p.y > y)
    if (i < 0) return { ...last, a: 0 }
    const p = pts[i - 1], q = pts[i], t = (y - p.y) / (q.y - p.y), s = t * t * (3 - 2 * t), mix = (m, n, k) => m + (n - m) * k
    return { w: mix(p.w, q.w, s), a: mix(p.a, q.a, t), c: p.c.map((v, k) => mix(v, q.c[k], t)) }
  }
  // Each height is the average of what's around it, the nearest counting most.
  // Read finely, so a feeling that lasted only minutes isn't stepped over.
  const fine = step / 4, n = Math.round(reach / fine)
  const near = Array.from({ length: 2 * n + 1 }, (_, i) => (1 + Math.cos(Math.PI * (i - n) / (n + 1))) / 2)
  const out = []
  for (let y = first.y - reach; y < last.y + reach + step; y += step) {
    let sum = 0, a = 0, w = 0; const c = [0, 0, 0]
    near.forEach((k, i) => { const r = raw(y + (i - n) * fine), ka = k * r.a; sum += k; a += ka; w += k * r.w; r.c.forEach((v, j) => { c[j] += v * ka }) })
    out.push({ y, w: w / sum, a: a / sum, c: a > 0 ? c.map(v => v / a) : null })
  }
  // A short one stays as strong as a long one; it only spreads out.
  const top = Math.max(...out.map(o => o.a)) || 1
  return out.map(o => ({ y: o.y, w: o.w, a: o.a / top, color: `rgb(${(o.c || (o.y < first.y ? first.c : last.c)).map(Math.round).join(',')})` }))
}
// Its outline: a smooth swell, `y` for each point and the middle at 50.
export function swellPath(points) {
  const n = v => Math.round(v * 100) / 100
  const side = (list, sign) => list.slice(1).map(q => `L${n(50 + sign * q.w * 50)} ${n(q.y)}`).join('')
  const back = [...points].reverse(), a = points[0], z = back[0]
  return `M${n(50 - a.w * 50)} ${n(a.y)}${side(points, -1)}L${n(50 + z.w * 50)} ${n(z.y)}${side(back, 1)}Z`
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
// A stretch of listening as a readable timeline, for the popup. Repeats fold:
//   one song played again and again       → one row, "×6"
//   the same few songs going round (2–4)  → one row, "these 2 on repeat ×8"
// How long each was listened to is the time until the next song began (at
// most ten minutes; three for the last one, whose end isn't known).
//   plays: [{ at, track, artist, cover }]  in order
// → [{ kind: 'song'|'loop', songs: [{ track, artist, cover }], times, s, e, mins }]
export function songTimeline(plays) {
  const list = [...(plays || [])].sort((a, b) => a.at - b.at)
  const key = (p) => `${p.track} · ${p.artist}`.toLowerCase()
  const endOf = (i) => (i + 1 < list.length ? Math.min(list[i + 1].at, list[i].at + 10 * MIN) : list[i].at + 3 * MIN)
  const out = []
  let i = 0
  while (i < list.length) {
    let took = 1, period = 1
    for (let p = 1; p <= 4; p++) {
      if (i + p > list.length) break
      const unit = list.slice(i, i + p).map(key)
      if (p > 1 && new Set(unit).size !== p) continue
      let len = p
      while (i + len < list.length && key(list[i + len]) === unit[len % p]) len++
      const cycles = Math.floor(len / p)
      if (cycles >= 2 && cycles * p > took) { took = cycles * p; period = p }
      if (p === 1 && len >= 2) break            // a plain run of one song: no need to look for longer patterns
    }
    const s = list[i].at, e = endOf(i + took - 1)
    out.push({
      kind: took > 1 && period > 1 ? 'loop' : 'song',
      songs: list.slice(i, i + period).map(p => ({ track: p.track, artist: p.artist, cover: p.cover || null })),
      times: took / period, s, e, mins: Math.max(1, Math.round((e - s) / MIN)),
    })
    i += took
  }
  return out
}
