// The three blobs at the top of Insights: Body, Mind and Goals. Their size and
// outline come only from what was recorded in the last 28 days:
//
//   size       how many of those days have something recorded
//   outline    the days run clockwise from the top, oldest first. It reaches out
//              where more was recorded and dips where nothing was.
//   specks     one for each recorded day, on that day's side
//   threads    two blobs joined through Synthesize by something noticed in both.
//              A line is solid once it has shown up again on newer days, dashed
//              before that, and it never means a cause.
//
// The slow movement on screen is a ripple of about 1% (InsightBlobs.jsx).
// Pure: tests/organism.test.mjs.

export const SPAN = 28
export const AREAS = [{ id: 'body', name: 'Body' }, { id: 'mind', name: 'Mind' }, { id: 'goals', name: 'Goals' }]
// Which of the three something recorded belongs to.
export function areaOf(key) {
  const k = String(key || '')
  if (['wake', 'bed', 'quiet', 'energy', 'body', 'dose', 'moved', 'did:body'].includes(k) || k.startsWith('meal:')) return 'body'
  if (['done', 'work', 'did:learning', 'did:making', 'did:achieve', 'did:helping'].includes(k)) return 'goals'
  return 'mind'
}

const has = (v) => v != null && Number.isFinite(v)
const n = (list) => list.filter(Boolean).length
const localDay = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
// The days a stop is a record of: the ones the phone checked in on (`days`,
// lib/placeStamps.js). One that doesn't say counts on the day it began, and on
// the day it ended when that's under 20 hours later, like a night. The days in
// between a longer one are not known.
const daysAt = (s) => s.days || [...new Set([localDay(s.start), ...(Number.isFinite(s.end) && s.end > s.start && s.end - s.start < 20 * 3600000 ? [localDay(s.end - 1)] : [])])]
// How much was recorded for each of the three on one day. 0 is nothing.
function amounts(row, { symptoms, stops, genres }) {
  return {
    body: n([has(row.energy), has(row.body), has(row.dose), has(row.wake) || has(row.bed), row.moved === 1, symptoms.has(row.date)]) + n(Object.keys(row).map(k => k.startsWith('meal:') && row[k] === 1)),
    mind: n([has(row.mood), row.wrote === 1, has(row.phone), genres?.[row.date]?.total > 0]),
    goals: (row.done || 0) + n([row.work > 0, stops.has(row.date)]),
  }
}
// A finding that joins two different blobs, or null. One the last 28 days don't
// back up, one that didn't hold up, and one you put away are never a link.
export const linkOf = (t, hidden = () => false) => {
  if (t.verdict === 'dropped' || hidden(t.id) || (t.lately && t.lately.state !== 'holds')) return null
  const from = areaOf(t.driver), to = areaOf(t.outcome)
  return from === to ? null : { id: t.id, from, to, held: t.verdict === 'held', days: (t.evidence?.withDates?.length || 0) + (t.evidence?.withoutDates?.length || 0), head: t.head }
}

// Before anything has loaded: three blobs, and nothing said about what is in them.
export const resting = () => ({ days: [], any: 0, links: [], areas: AREAS.map(a => ({ ...a, cells: Array.from({ length: SPAN }, () => ({ date: null, level: null })), recorded: null })) })

// → { days: [date], any, areas: [{ id, name, recorded, cells: [{ date, level }] }], links }
//   level is 0..1 of that blob's own fullest day, or null when nothing was recorded.
export function organism({ table = [], symptomDays = [], stops = [], genres = {}, theories = [], hidden = () => false } = {}) {
  const last = table.slice(-SPAN), out = new Set()
  // Only that you were somewhere: which place, and where it is, is never passed on.
  for (const s of stops || []) if (s && Number.isFinite(s.start)) for (const k of daysAt(s)) out.add(k)
  const ctx = { symptoms: new Set(symptomDays), stops: out, genres }, now = last.map(r => amounts(r, ctx))
  const areas = AREAS.map(a => {
    const most = Math.max(...now.map(x => x[a.id]), 1)
    const cells = last.map((r, i) => ({ date: r.date, level: now[i][a.id] > 0 ? Math.sqrt(now[i][a.id] / most) : null }))
    return { ...a, cells, recorded: cells.filter(c => c.level != null).length }
  })
  const links = theories.map(t => linkOf(t, hidden)).filter(Boolean).sort((a, b) => b.held - a.held || b.days - a.days)
  return { days: last.map(r => r.date), any: now.filter(x => Object.values(x).some(Boolean)).length, areas, links }
}

// ── Drawing ───────────────────────────────────────────────────
const f1 = (v) => Math.round(v * 10) / 10
const pt = (p) => `${f1(p[0])} ${f1(p[1])}`
// A smooth line through points (Catmull-Rom); `closed` joins the ends.
export function smooth(ps, closed = false) {
  if (ps.length < 2) return ''
  const at = (i) => (closed ? ps[(i + ps.length) % ps.length] : ps[Math.max(0, Math.min(ps.length - 1, i))])
  let d = `M${pt(ps[0])}`
  for (let i = 0; i < ps.length - (closed ? 0 : 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    d += `C${pt([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${pt([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${pt(c)}`
  }
  return d + (closed ? 'Z' : '')
}
const POINTS = 72, TAU = Math.PI * 2
const angle = (i, count) => -Math.PI / 2 + ((i + 0.5) / count) * TAU
// How far out the outline is at each of 72 angles, 0.8 to 1 of the blob's size.
// Each day pushes on its own side and a little on its neighbours'. With every
// day the same, or none, it is a circle.
export function outline(cells) {
  const count = cells.length || 1, levels = cells.map(c => c.level ?? 0)
  const at = Array.from({ length: POINTS }, (_, i) => {
    let sum = 0, all = 0
    for (let d = 0; d < count; d++) { let gap = Math.abs(i / POINTS * count - (d + .5)); gap = Math.min(gap, count - gap); const w = Math.exp(-((gap / 1.25) ** 2)); sum += w * levels[d]; all += w }
    return all ? sum / all : 0
  })
  const hi = Math.max(...at), lo = Math.min(...at)
  return at.map(v => 1 - Math.min(.2, (hi - v) * .36) * (hi > lo ? 1 : 0))
}
// The outline as a path. `t` is the ripple's time in seconds, or null for still.
export function membrane(shape, c, r, t = null, seed = 0) {
  return smooth(shape.map((v, i) => {
    const a = -Math.PI / 2 + (i / POINTS) * TAU, ripple = t == null ? 0 : .007 * Math.sin(3 * a + t * .9 + seed) + .005 * Math.sin(5 * a - t * .7 + seed * 2)
    return [c[0] + Math.cos(a) * r * (v * .988 + ripple), c[1] + Math.sin(a) * r * (v * .988 + ripple)]
  }), true)
}
// Bigger with more days recorded: two days is about two thirds of a full one, and
// an empty one is the smallest, still big enough to read and tap.
export const share = (n) => (n == null ? .8 : n ? .68 + .32 * Math.sqrt(n / SPAN) : .58)
const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1])

// Where the three and Synthesize sit in a space of this size: as big as fits
// with all three full, none touching another. The places and the scale are the
// same whatever is recorded, so a small blob is small because little was.
export function layout(org, width, height) {
  const gap = 6, edge = 4
  for (let R = Math.min(124, width / 2); R > 30; R -= 1) {
    const hub = Math.max(41, Math.min(56, R * .52))
    let best = null
    for (let drop = 0; drop <= 5; drop++) for (const lean of [-.06, 0, .06]) {
      const spots = [[edge + R, edge + R + drop * height * .035], [width - edge - R, edge + R], [width * (.5 + lean), height - edge - R]], [body, mind, goals] = spots
      if (goals[1] < R || body[1] + R > height || [[body, mind], [body, goals], [mind, goals]].some(([p, q]) => far(p, q) < R * 2 + gap)) continue
      // The middle: the point as far from all three.
      const [[ax, ay], [bx, by], [cx, cy]] = spots, D = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)), A = ax * ax + ay * ay, B = bx * bx + by * by, C = cx * cx + cy * cy
      const c = [(A * (by - cy) + B * (cy - ay) + C * (ay - by)) / D, (A * (cx - bx) + B * (ax - cx) + C * (bx - ax)) / D], spare = far(c, body) - R - hub - gap
      if (spare >= 0 && (!best || spare > best.spare)) best = { spare, spots, hub: { c, r: hub } }
    }
    if (!best) continue
    const blobs = org.areas.map((a, i) => cell(a, best.spots[i], Math.max(44, R * share(a.recorded)))), linked = new Map()
    for (const l of org.links) for (const id of [l.from, l.to]) linked.set(id, linked.get(id) || l.held)
    return { width, height, R, hub: best.hub, blobs, tissue: tissue(blobs, best.hub),
      // A blob is joined to Synthesize only when something links it to another.
      necks: blobs.filter(b => linked.has(b.id)).map(b => ({ id: b.id, held: linked.get(b.id), d: neck(b, best.hub) })) }
  }
  return null
}
// The bridge between a blob and the middle, wide where it meets each and narrow between.
function neck(b, hub) {
  const turn = Math.atan2(hub.c[1] - b.c[1], hub.c[0] - b.c[0]), on = (c, r, a) => [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]
  const p = [on(b.c, b.r * .86, turn - .42), on(b.c, b.r * .86, turn + .42)], q = [on(hub.c, hub.r * .9, turn + Math.PI + .62), on(hub.c, hub.r * .9, turn + Math.PI - .62)]
  const mid = on(b.c, (b.r + far(b.c, hub.c) - hub.r) / 2, turn), pull = (u, v) => { const m = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]; return [mid[0] + (m[0] - mid[0]) * .3, mid[1] + (m[1] - mid[1]) * .3] }
  return `M${pt(p[0])}Q${pt(pull(p[0], q[0]))} ${pt(q[0])}L${pt(q[1])}Q${pt(pull(p[1], q[1]))} ${pt(p[1])}Z`
}
// One blob, placed.
export function cell(a, c, r) {
  const shape = outline(a.cells), count = a.cells.length || 1
  return { ...a, c, r, shape, d: membrane(shape, c, r),
    // Inside the edge, clear of the words, at depths and sizes that repeat every seven
    // days so they don't sit in a row. Among those, more recorded is bigger.
    specks: a.cells.map((x, i) => {
      if (x.level == null) return null
      const t = angle(i, count), depth = r * (shape[Math.round((i + .5) / count * POINTS) % POINTS] - [.1, .2, .13, .24, .08, .17, .22][i % 7])
      return { p: [f1(c[0] + Math.cos(t) * depth), f1(c[1] + Math.sin(t) * depth)], r: f1((1.4 + x.level * [2.2, 4, 1.6, 3, 4.6, 2, 3.4][i % 7]) * r / 90) }
    }).filter(Boolean) }
}
// Each pair of blobs that something links, once: from one, through the middle, to the other.
export function threads(links, at, via) {
  const seen = new Map()
  for (const l of links) { const k = [l.from, l.to].sort().join(), old = seen.get(k); if (!old || (l.held && !old.held)) seen.set(k, { ...l, k }) }
  return [...seen.values()].map(l => ({ k: l.k, from: l.from, to: l.to, held: l.held, w: f1(2.5 + Math.min(1, l.days / 60) * 3.5), d: smooth([at[l.from], via, at[l.to]]) }))
}
// The soft sheet they all sit in: a line followed around them, close in.
function tissue(blobs, hub) {
  // Small beads between each blob and the middle keep it one piece.
  const balls = [...blobs.map(b => ({ c: b.c, r: b.r })), hub, ...blobs.flatMap(b => [.4, .6, .8].map(k => ({ c: [0, 1].map(i => b.c[i] + (hub.c[i] - b.c[i]) * k), r: hub.r * .62 })))]
  const field = (x, y) => balls.reduce((s, b) => s + (b.r / Math.max(1, Math.hypot(x - b.c[0], y - b.c[1]))) ** 6, 0)
  const slope = (x, y) => [field(x + .5, y) - field(x - .5, y), field(x, y + .5) - field(x, y - .5)]
  return [.5, .8].map(level => {
    let [x, y] = [blobs[0].c[0], blobs[0].c[1] - blobs[0].r]
    const ps = [], onto = (times = 6) => { for (let i = 0; i < times; i++) { const g = slope(x, y), n = g[0] ** 2 + g[1] ** 2 || 1, k = Math.max(-9, Math.min(9, (level - field(x, y)) / n)); const far = Math.hypot(k * g[0], k * g[1]), cap = far > 6 ? 6 / far : 1; x += k * g[0] * cap; y += k * g[1] * cap } }
    onto(60)
    for (let i = 0; i < 900; i++) {
      onto(); ps.push([x, y])
      if (i > 20 && Math.hypot(x - ps[0][0], y - ps[0][1]) < 3.2) break
      const g = slope(x, y), n = Math.hypot(...g) || 1; x += g[1] / n * 4; y -= g[0] / n * 4
    }
    return smooth(ps.filter((_, i) => i % 2 === 0 && i < ps.length - 2), true)
  })
}

// The values behind a small picture: one cell a day, null when nothing was recorded.
export function cellsOf(table, key, days = 35) {
  const rows = table.slice(-days), vals = rows.map(r => r[key]).filter(has), lo = Math.min(...vals), hi = Math.max(...vals)
  return rows.map(r => ({ date: r.date, v: has(r[key]) ? r[key] : null, level: has(r[key]) ? (hi > lo ? (r[key] - lo) / (hi - lo) : 0.5) : null }))
}
// Both sides of a finding, day by day, on one scale, for one set of days (`d`):
// the ones it was noticed on, or the later ones. Null when it is only yes or no.
export function sidesOf(t, table, d = t.evidence) {
  const by = new Map(table.map(r => [r.date, r[t.outcome]])), read = (ks) => (ks || []).map(k => ({ date: k, v: by.get(k) })).filter(x => has(x.v))
  const odd = new Set([...(d?.against || []), ...(d?.againstWithout || [])]), a = read(d?.withDates), b = read(d?.withoutDates), all = [...a, ...b].map(x => x.v)
  if (!a.length || !b.length || all.every(v => v === 0 || v === 1)) return null
  const rated = ['mood', 'energy', 'body'].includes(t.outcome), lo = rated ? 1 : Math.min(...all), hi = rated ? 5 : Math.max(...all)
  const place = (list) => list.map(x => ({ ...x, odd: odd.has(x.date), at: hi > lo ? (x.v - lo) / (hi - lo) : 0.5 })), avg = (l) => l.reduce((s, x) => s + x.v, 0) / l.length
  return { lo, hi, mean: [avg(a), avg(b)], with: place(a), without: place(b), withAvg: hi > lo ? (avg(a) - lo) / (hi - lo) : .5, withoutAvg: hi > lo ? (avg(b) - lo) / (hi - lo) : .5 }
}

// Where each day's dot goes in one row of a picture: as near its value as it
// fits, days with about the same value in one block. `at` is 0..1. A dot is never dropped, never
// lands on another, and never leaves the row: the pile only gets taller.
// → { dots: [{ x: 0..1, row }], rows, wide }, in the order given. `wide` when a
//   block is more than one dot across, so the picture can say what that means.
export const DOT_COLUMNS = 37   // 9 to each point of a 1 to 5 rating, so two whole ratings can't mix
export function pack(ats) {
  const taken = new Set(), end = DOT_COLUMNS - 1, homes = ats.map(at => Math.round(Math.max(0, Math.min(1, at)) * end)), same = new Map()
  for (const h of homes) same.set(h, (same.get(h) || 0) + 1)
  const dots = homes.map(home => {
    // Its block: a column for every six days, nearest first, at most four away.
    const cols = [0, -1, 1, -2, 2, -3, 3, -4, 4].map(d => home + d).filter(c => c >= 0 && c <= end).slice(0, Math.ceil(same.get(home) / 6))
    let best = null
    for (const col of cols) { let row = 0; while (taken.has(`${col},${row}`)) row++; if (!best || row < best.row) best = { col, row } }
    taken.add(`${best.col},${best.row}`)
    return { x: best.col / end, row: best.row }
  })
  return { dots, rows: Math.max(0, ...dots.map(d => d.row + 1)), wide: [...same.values()].some(n => n > 6) }
}
