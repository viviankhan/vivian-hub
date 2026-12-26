// src/lib/travels.js
// ─────────────────────────────────────────────────────────────
// Everywhere you were over some days, and how you got between: what the globe
// on Insights → Places draws, and what Ask answers from (lib/placeAnswer.js).
//
//   travels({ stops, checkins, activities, episodes, effects, from, to, … }) →
//     places   [{ id, name, lat, lng, mins, visits, days, here, last,
//                 mood / energy / body: { avg, n, elsewhere } | null,
//                 doing: [{ what, n }], symptoms: [{ what, n }] }]   most time first
//     routes   [{ id, a, b, n, modes: { car: 12, … }, mins, track, last, far }]
//              most trips first, there and back counted as one route; far is
//              metres between its two ends in a straight line, last when you
//              last made it (for a place, when you were last there)
//     regions  [{ id, name, lat, lng, mins, places, areas }]         one glow on the globe each;
//              areas are the towns in it, [{ lat, lng, mins }], and main the
//              places in the one with most time: what the map opens on
//
// A place's mood is what you logged while you were there. `elsewhere` is the
// same thing for everywhere else, and is there only when both have ENOUGH
// check-ins to be worth comparing. None of it says a place made you feel anything.
//
// Pure: tests/travels.test.mjs.
// ─────────────────────────────────────────────────────────────
import { dayPath } from './dayPath.js'

export const ENOUGH = 3            // check-ins at a place, and away from it
const NEAR_M = 150                 // an unnamed spot this close to one before is the same spot
const SAME_NAME_M = 1000           // two places with one name are one place, unless they're further apart
const REGION_M = 1800000          // nearer than this, two glows on the globe would be under one finger
const AREA_M = 60000               // and this is one town, one dot in the glow
const LONGEST_TRIP = 6 * 60        // minutes; a longer gap between two places isn't one trip
const DAY = 86400000

export function metres(a, b) {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, x)))
}
const has = (v) => v != null && v !== '' && Number.isFinite(Number(v))
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const middle = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
const dayOf = (t) => new Date(t).toLocaleDateString('en-CA')
const tally = (list) => [...list.reduce((m, w) => m.set(w, (m.get(w) || 0) + 1), new Map())].map(([what, n]) => ({ what, n })).sort((a, b) => b.n - a.n || a.what.localeCompare(b.what))

export function travels({ stops = [], checkins = [], activities = [], episodes = [], effects = [], from, to, now = Date.now(), nameOf = () => '', modeOf = null }) {
  const clean = (stops || []).filter(s => s && Number.isFinite(s.lat) && Number.isFinite(s.lng) && Number.isFinite(s.start)).sort((a, b) => a.start - b.start)
  const rows = dayPath(clean, { from, to, now, nameOf, modeOf })
  const places = [], legs = new Map(), stays = []
  const placeFor = (r) => {
    const name = r.label === 'Unnamed spot' ? '' : r.label
    let p = places.find(q => (name ? q.name.toLowerCase() === name.toLowerCase() && metres(q, r) < SAME_NAME_M : !q.name && metres(q, r) < NEAR_M))
    if (!p) { p = { id: `p${places.length}`, name, lat: r.lat, lng: r.lng, mins: 0, visits: 0, last: 0, dates: new Set(), here: false, ratings: [], did: [], ill: [] }; places.push(p) }
    return p
  }

  let last = null, on = []   // the last stay, and the travel since
  for (const r of rows) {
    if (r.kind === 'travel') { on.push(r); continue }
    const p = placeFor(r)
    p.mins += (r.end - r.start) / 60000; p.last = r.end
    if (last?.place !== p || on.length) p.visits++
    for (let t = r.start; t < r.end; t = new Date(new Date(t).setHours(24, 0, 0, 0)).getTime()) p.dates.add(dayOf(t))
    if (r.ongoing) p.here = true
    stays.push({ place: p, a: r.start, b: r.end })
    if (last && last.place !== p && (r.start - last.end) / 60000 <= LONGEST_TRIP) {
      const [a, b] = [last.place, p].sort((x, y) => Number(x.id.slice(1)) - Number(y.id.slice(1))), id = `${a.id}-${b.id}`
      const leg = legs.get(id) || { id, a, b, n: 0, modes: {}, times: [], track: null }
      leg.n++; leg.last = r.start
      // How you went is how you went for most of it; not known when nothing says.
      const long = [...on].filter(t => t.mode).sort((x, y) => y.mins - x.mins)[0]
      if (long) leg.modes[long.mode] = (leg.modes[long.mode] || 0) + 1
      const took = (r.start - last.end) / 60000
      if (on.length && took >= 1) leg.times.push(took)
      const path = on.flatMap(t => t.stop?.track || []).filter(q => Number.isFinite(q?.[0]) && Number.isFinite(q?.[1])).map(([lat, lng]) => ({ lat, lng }))
      if (path.length >= 3 && path.length > (leg.track?.length || 0)) leg.track = last.place === a ? path : path.reverse()
      legs.set(id, leg)
    }
    last = { place: p, end: r.end }; on = []
  }

  const whereAt = (t) => stays.find(s => t >= s.a && t < s.b)?.place || null
  const rated = []
  for (const c of checkins || []) {
    const t = Date.parse(c?.ts); if (!(t >= from && t < to)) continue
    const v = { mood: c.moodFine ?? c.mood, energy: c.energy, body: c.health, place: whereAt(t) }
    rated.push(v); v.place?.ratings.push(v)
  }
  for (const x of activities || []) { const p = x?.what && Number.isFinite(x.at) && x.at >= from && x.at < to ? whereAt(x.end > x.at ? (x.at + x.end) / 2 : x.at) : null; if (p) p.did.push(x.what) }
  const nameFx = new Map((effects || []).map(f => [f.id, f.name]))
  for (const e of episodes || []) { const t = Date.parse(e?.start), what = nameFx.get(e?.effectId); if (what && t >= from && t < to) whereAt(t)?.ill.push(what) }

  const about = (p, key) => {
    const mine = p.ratings.filter(r => has(r[key])).map(r => Number(r[key]))
    if (!mine.length) return null
    const rest = rated.filter(r => r.place !== p && has(r[key])).map(r => Number(r[key]))
    return { avg: mean(mine), n: mine.length, elsewhere: mine.length >= ENOUGH && rest.length >= ENOUGH ? mean(rest) : null }
  }
  const list = places.filter(p => p.mins >= 1).sort((a, b) => b.mins - a.mins)
  const out = new Map(list.map(p => [p, { id: p.id, name: p.name, lat: p.lat, lng: p.lng, mins: Math.round(p.mins), visits: p.visits, days: p.dates.size, here: p.here, last: p.last,
    mood: about(p, 'mood'), energy: about(p, 'energy'), body: about(p, 'body'), doing: tally(p.did), symptoms: tally(p.ill) }]))

  const regions = []
  for (const p of out.values()) {
    const g = regions.find(q => metres(q, p) < REGION_M)
    if (g) { g.places.push(p); g.mins += p.mins } else regions.push({ id: `r${regions.length}`, name: p.name, lat: p.lat, lng: p.lng, mins: p.mins, places: [p], areas: [] })
  }
  for (const g of regions) for (const p of g.places) { const a = g.areas.find(q => metres(q, p) < AREA_M); if (a) a.mins += p.mins; else g.areas.push({ lat: p.lat, lng: p.lng, mins: p.mins }) }
  for (const g of regions) { const top = [...g.areas].sort((a, b) => b.mins - a.mins)[0]; g.main = g.places.filter(p => metres(top, p) < AREA_M).map(p => p.id) }
  for (const g of regions) if (!g.name) g.name = g.places.find(p => p.name)?.name || ''
  return {
    places: [...out.values()], regions: regions.sort((a, b) => b.mins - a.mins),
    routes: [...legs.values()].filter(l => out.has(l.a) && out.has(l.b)).map(l => ({ id: l.id, a: out.get(l.a), b: out.get(l.b), n: l.n, modes: l.modes, mins: l.times.length ? Math.round(middle(l.times)) : null, track: l.track, last: l.last, far: Math.round(metres(l.a, l.b)) })).sort((a, b) => b.n - a.n),
  }
}

// What the map shows first for routes: the ones you make most, together half of
// your trips or more, but no more than four. Those around `near` (place ids) if any are.
export function busiest(routes, near = null) {
  const close = near ? routes.filter(r => near.includes(r.a.id) && near.includes(r.b.id)) : [], from = close.length ? close : routes
  const total = from.reduce((s, r) => s + r.n, 0), out = []
  let n = 0
  for (const r of [...from].sort((a, b) => b.n - a.n)) { if (out.length >= 4 || (out.length && n >= total / 2)) break; out.push(r); n += r.n }
  return out
}

// What you did and when, for the things whose time is known: when it started,
// else when it was planned for. A tick on its own isn't used: things are often
// ticked later, somewhere else.
export function timedActivities({ commitments = [], recurringTasks = [], completions = {}, timeLogs = [], split = (s) => ({ title: s, time: null }) }) {
  const out = [], at = (date, hhmm) => Date.parse(`${date}T${String(hhmm).slice(0, 5)}`)
  const add = (what, a, end) => { if (what && Number.isFinite(a)) out.push({ what: String(what).trim(), at: a, end: Number.isFinite(end) && end > a ? end : a }) }
  for (const c of commitments || []) {
    if (!c || c.block || !c.date || !(c.done || completions[c.id] === true)) continue
    const s = Date.parse(c.startedAt), a = Number.isFinite(s) ? s : c.time ? at(c.date, c.time) : NaN, e = Date.parse(c.endedAt)
    add(c.text, a, Number.isFinite(s) && Number.isFinite(e) && e - s < DAY ? e : a + (c.durationMins || 0) * 60000)
  }
  const byId = new Map((recurringTasks || []).map(r => [r.id, r]))
  for (const [k, v] of Object.entries(completions || {})) {
    const m = v === true && /^(\d{4}-\d{2}-\d{2})_(.+)$/.exec(k), r = m && byId.get(m[2])
    if (!r || r.block) continue
    const { title, time } = split(r.label || r.text || r.title || ''), t = r.time || time
    if (t) { const a = at(m[1], t); add(title, a, a + (r.durationMins || 0) * 60000) }
  }
  for (const t of timeLogs || []) if (Number.isFinite(t?.startMs)) add(t.title, t.startMs, t.startMs + (t.mins || 0) * 60000)
  return out
}
