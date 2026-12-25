// The living map at the top of Insights: what was recorded about you, drawn as
// one cross-section. Nothing in the drawing is made up or random:
//
//   a lobe        one part of life. Its edge is the last 28 days, clockwise from
//                 the top, oldest first. A day with more recorded pushes the
//                 edge out. A day with nothing recorded is a gap in the edge.
//   strand        two lobes joined by something Bloom has noticed in both.
//                 Solid kept showing up on newer days, dashed is still early,
//                 and thicker is more days behind it. It never means a cause.
//                 One the last 28 days don't back up isn't drawn.
//   outer skin    follows the lobes; a lobe with fewer days recorded sits closer in
//
// Pure: tests/organism.test.mjs.

export const SPAN = 28
export const AREAS = [
  { id: 'body', name: 'Mind & body', lines: ['Mind &', 'body'] },
  { id: 'rhythms', name: 'Rhythms', lines: ['Rhythms'] },
  { id: 'people', name: 'People & places', lines: ['People', '& places'] },
  { id: 'do', name: 'What you do', lines: ['What', 'you do'] },
  { id: 'love', name: 'What you return to', lines: ['What you', 'return to'], says: 'Interests and music' },
]
// Which part of life something recorded belongs to.
export function areaOf(key) {
  const k = String(key || '')
  if (['wake', 'bed', 'quiet', 'phone', 'video'].includes(k)) return 'rhythms'
  if (k === 'work' || k === 'people' || k === 'did:people') return 'people'
  if (k.startsWith('genre:')) return 'love'
  if (['done', 'moved', 'wrote'].includes(k) || k.startsWith('did:')) return 'do'
  return 'body'
}

const has = (v) => v != null && Number.isFinite(v)
const n = (list) => list.filter(Boolean).length
const localDay = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
// The days a stop is a record of: the ones the phone checked in on (`days`,
// lib/placeStamps.js). One that doesn't say counts on the day it began, and on
// the day it ended when that's under 20 hours later, like a night. The days in
// between a longer one are not known.
const daysAt = (s) => s.days || [...new Set([localDay(s.start), ...(Number.isFinite(s.end) && s.end > s.start && s.end - s.start < 20 * 3600000 ? [localDay(s.end - 1)] : [])])]
// How much was recorded in each part of life on one day. 0 is nothing.
function amounts(row, { symptoms, stops, genres }) {
  const by = genres?.[row.date]?.by || {}
  return {
    body: n([has(row.mood), has(row.energy), has(row.body), has(row.dose), symptoms.has(row.date)]) + n(Object.keys(row).filter(k => k.startsWith('meal:') && row[k] === 1)),
    rhythms: n(['wake', 'bed', 'phone', 'video'].map(k => has(row[k]))),
    people: (stops.get(row.date)?.size || 0) + (row.people === 1 ? 1 : 0),
    do: (row.done || 0) + (row.wrote === 1 ? 1 : 0),
    love: Object.values(by).reduce((a, b) => a + (Number(b) || 0), 0),
  }
}

// → { days: [date], any, areas: [{ id, name, lines, recorded, cells: [{ date, level }], }], links }
//   level is 0..1 of that part's own fullest day, or null when nothing was recorded.
// The same shape before anything has loaded: the parts, and nothing said about
// how much is in them.
export const resting = () => ({ days: [], any: 0, links: [], areas: AREAS.filter(a => a.id !== 'love').map(a => ({ ...a, cells: Array.from({ length: SPAN }, () => ({ date: null, level: null })), recorded: null })) })

export function organism({ table = [], symptomDays = [], stops = [], genres = {}, theories = [], hidden = () => false } = {}) {
  const last = table.slice(-SPAN), places = new Map()
  for (const s of stops || []) {
    if (!s || !Number.isFinite(s.start)) continue
    // A place you haven't named (or the way somewhere) counts once a day, as
    // somewhere. Its position is never passed on.
    for (const k of daysAt(s)) places.set(k, (places.get(k) || new Set()).add(s.name || ''))
  }
  const ctx = { symptoms: new Set(symptomDays), stops: places, genres }
  const now = last.map(r => amounts(r, ctx))
  const areas = AREAS.map(a => {
    const most = Math.max(...now.map(x => x[a.id]), 1)
    const level = (x) => (x[a.id] > 0 ? Math.sqrt(x[a.id] / most) : null)
    const cells = last.map((r, i) => ({ date: r.date, level: level(now[i]) }))
    return { ...a, cells, recorded: cells.filter(c => c.level != null).length }
    // Something you return to needs days behind it before it is a part of the map.
  }).filter(a => a.id !== 'love' || a.recorded >= 5)
  const on = new Set(areas.filter(a => a.recorded).map(a => a.id)), pairs = new Set()
  // The map is about these days, so a line needs them to go that way too
  // (`lately`, lib/scientist.js), however well it held up before.
  const links = theories.filter(t => t.verdict !== 'dropped' && !hidden(t.id) && (!t.lately || t.lately.state === 'holds'))
    .map(t => ({ id: t.id, from: areaOf(t.driver), to: areaOf(t.outcome), held: t.verdict === 'held', days: (t.evidence?.withDates?.length || 0) + (t.evidence?.withoutDates?.length || 0), head: t.head }))
    .filter(l => l.from !== l.to && on.has(l.from) && on.has(l.to))
    .sort((a, b) => b.held - a.held || b.days - a.days)
    .filter(l => { const p = [l.from, l.to].sort().join(); if (pairs.has(p)) return false; pairs.add(p); return true })
    .slice(0, 3).map((l, i) => ({ ...l, n: i + 1 }))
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
// The same closed line as `smooth`, as 8 points between each pair.
function trace(ps, step = 8) {
  const n = ps.length, out = []
  for (let i = 0; i < n; i++) {
    const [a, b, c, e] = [-1, 0, 1, 2].map(k => ps[(i + k + n) % n]), p1 = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], p2 = [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6]
    for (let k = 0; k < step; k++) { const s = k / step, q = 1 - s; out.push([0, 1].map(d => q ** 3 * b[d] + 3 * q * q * s * p1[d] + 3 * q * s * s * p2[d] + s ** 3 * c[d])) }
  }
  return out
}
const angle = (i, count) => -Math.PI / 2 + ((i + 0.5) / count) * Math.PI * 2
const around = (c, r, a) => [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]

// Where everything sits for a given width. Labels get the room first.
export function layout(org, width) {
  const R = Math.min(72, width * 0.2), w = width, love = org.areas.some(a => a.id === 'love'), side = R + 3, gap = 2 * R + 8
  const top = R + 10, xs = [side, w - side], sag = 9, low = top + gap
  // The fifth sits in the hollow under the other two, as high as it fits.
  const cx = w * 0.5 - 4, under = Math.max(low + Math.sqrt(Math.max(0, gap ** 2 - (cx - xs[0]) ** 2)), low + sag + Math.sqrt(Math.max(0, gap ** 2 - (xs[1] - cx) ** 2)))
  const spots = { body: [xs[0], top], rhythms: [xs[1], top + sag], people: [xs[0], low], do: [xs[1], low + sag], love: [cx, under] }
  const you = [w * 0.5, top + gap / 2 + sag / 2], height = (love ? under : low + sag) + R + 20
  const lobes = org.areas.map(a => {
    const c = spots[a.id], base = R * 0.8, span = R * 0.2, count = a.cells.length || 1
    const edge = (levels) => levels.map((v, i) => around(c, base + (v ?? 0) * span, angle(i, count)))
    const outer = edge(a.cells.map(x => x.level))
    // The edge is drawn only along recorded days, so a missing one leaves a gap.
    const curve = trace(outer), step = 8, runs = []
    a.cells.forEach((x, i) => { if (x.level == null) return; if (i && a.cells[i - 1].level != null) runs.at(-1).push(i); else runs.push([i]) })
    const whole = runs.length === 1 && runs[0].length === a.cells.length
    const along = (from, to) => { const n = curve.length, ps = []; for (let k = Math.round(from * step); k <= Math.round(to * step); k++) ps.push(curve[((k % n) + n) % n]); return 'M' + ps.map(pt).join('L') }
    return { ...a, c, R, base,
      fill: a.recorded ? smooth(outer, true) : '',
      edge: whole ? [smooth(outer, true)] : runs.map(r => along(r[0] - 0.3, r.at(-1) + 0.3)),
      dots: a.cells.map((x, i) => x.level == null ? null : { p: around(c, base + x.level * span - 5.5, angle(i, count)), r: 1.4 + x.level * 1.5, today: i === count - 1 }).filter(Boolean),
    }
  })
  const at = Object.fromEntries(lobes.map(l => [l.id, l]))
  // The words in each lobe, which nothing else may cover.
  const label = (l) => ({ c: l.c, w: 46, h: l.lines?.length > 1 ? 34 : 25 })
  const over = (p, b, by) => Math.min(b.w + by - Math.abs(p[0] - b.c[0]), b.h + by - Math.abs(p[1] - b.c[1]))   // above 0 is on it
  const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1])
  const strands = org.links.map(l => {
    const a = at[l.from].c, b = at[l.to].c, turn = Math.atan2(b[1] - a[1], b[0] - a[0]), u = [Math.cos(turn), Math.sin(turn)]
    const w = 2.5 + Math.min(1, l.days / 60) * 4
    // Of the ways it could bend, the straightest that is clear of "You", of every
    // label, and of the parts it isn't about: it is between two parts, not from you.
    const others = lobes.filter(x => x.id !== l.from && x.id !== l.to)
    const ways = []
    for (const lean of [0, -0.45, 0.45]) for (const reach of [0, -0.45, 0.45]) for (let push = -120; push <= 120; push += 5) {
      // Where it leaves one part and meets the other can shift a little round the edge.
      const p = around(a, R * 0.86, turn + lean), q = around(b, R * 0.86, turn + Math.PI + reach)
      const m = [(p[0] + q[0]) / 2 - u[1] * push, (p[1] + q[1]) / 2 + u[0] * push]
      const line = Array.from({ length: 25 }, (_, i) => { const t = i / 24, k = 1 - t; return [0, 1].map(d => k * k * p[d] + 2 * k * t * m[d] + t * t * q[d]) })
      const hits = line.reduce((sum, x) => sum + 30 * Math.max(0, 27 + w / 2 - far(x, you))
        + lobes.reduce((z, o) => z + 30 * Math.max(0, over(x, label(o), w / 2 + 2)), 0) + others.reduce((z, o) => z + 6 * Math.max(0, o.base + 4 - far(x, o.c)), 0), 0)
      ways.push({ cost: Math.abs(push) * 0.2 + (lean ? 4 : 0) + (reach ? 4 : 0) + hits, hits, line, d: `M${pt(p)}Q${pt(m)} ${pt(q)}` })
    }
    ways.sort((x, y) => x.cost - y.cost)
    // Any other bend that is as clear may be used, if it leaves room for the number.
    return { ...l, w: f1(w), ways: ways.filter(x => x.hits <= ways[0].hits + 1).slice(0, 24) }
  })
  // Each line's number goes where nothing is under it, as near the middle as it
  // can. `half` is half the room it needs, to be tapped (22) or only read (12).
  const place = (half, clear) => {
    const spots = strands.map(s => s.ways.flatMap(way => way.line.map((p, i) => ({ p, way, off: Math.abs(i - 12) + way.cost - s.ways[0].cost }))).filter(({ p }) =>
      Math.hypot(Math.max(0, Math.abs(p[0] - you[0]) - half), Math.max(0, Math.abs(p[1] - you[1]) - half)) >= 24
      && lobes.every(l => over(p, label(l), half) <= 0 && far(p, l.c) >= clear)).sort((x, y) => x.off - y.off))
    let best = null
    const pick = (i, taken, off) => {
      if (best && off >= best.off) return
      if (i === strands.length) { best = { off, at: taken }; return }
      for (const s of spots[i]) {
        if (best && off + s.off >= best.off) return
        if (taken.every(k => Math.max(Math.abs(k.p[0] - s.p[0]), Math.abs(k.p[1] - s.p[1])) >= half * 2)) pick(i + 1, [...taken, s], off + s.off)
      }
    }
    pick(0, [], 0)
    return best?.at
  }
  // Too little room for every number to be tapped: they are marks, and the map
  // has a list of its lines under it instead.
  const tap = place(22, R), marks = tap || place(12, 0) || strands.map(s => ({ p: s.ways[0].line[12], way: s.ways[0] }))
  strands.forEach((s, i) => { s.knot = marks[i].p; s.d = marks[i].way.d; delete s.ways })
  // The skin: the outermost line around the lobes at three depths.
  // Tissue also runs in to You, so it stays one body.
  const ties = lobes.flatMap(l => [.3, .62].map(k => ({ c: [you[0] + (l.c[0] - you[0]) * k, you[1] + (l.c[1] - you[1]) * k], r: R * .5 }))).concat({ c: you, r: R * .55 })
  const mid = [w / 2, height / 2], size = (l) => R * (0.8 + 0.2 * (l.recorded / SPAN))
  const field = (x, y) => [...lobes.map(l => ({ c: l.c, r: size(l) })), ...ties].reduce((s, l) => s + (l.r / Math.max(1, Math.hypot(x - l.c[0], y - l.c[1]))) ** 4, 0)
  const skin = [0.3, 0.48, 0.74].map(level => smooth(Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2
    let r = Math.max(w, height)
    while (r > 20 && field(mid[0] + Math.cos(a) * r, mid[1] + Math.sin(a) * r) < level) r -= 2
    return [Math.max(-13, Math.min(w + 13, mid[0] + Math.cos(a) * r)), mid[1] + Math.sin(a) * r]
  }), true))
  return { width: w, height, R, you, lobes, strands, tap: !!tap, skin }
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
