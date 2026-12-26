// What the pictures on Insights are drawn from, and where each one goes.
//
//   moodScene    the moods and feelings you checked in with, each with how many
//                check-ins it had. The most logged comes first.
//   bodyScene    your energy and how your body felt, as levels, and the days
//                each symptom was logged
//   goalScene    the time each goal got this week
//   dayRows      the last two weeks of everything else recorded: a row for each
//                kind of thing, a value for each day
//   pack         puts pictures in a space: area is the amount, the biggest in
//                the middle, none over another, the smallest left out before
//                any is too small to see
//   inRows       the same, but like with like: each group in its own rows, in the
//                order given, standing on one line
//   guessRows    each guess about tomorrow, with the days it comes from and how
//                the earlier ones went
//
// Nothing here is a score. A size is how much was logged, never how well it went.
// Pure: tests/scene.test.mjs.
import { emotionMeta } from './wellness.js'
import { energyOf } from './energy.js'

const back = (key, n) => { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const has = (v) => v != null && Number.isFinite(Number(v)), mean = (a) => a.reduce((x, y) => x + Number(y), 0) / a.length
const step = (v) => Math.max(1, Math.min(5, Math.round(v)))

// This week when it has at least 3 check-ins, or else the last 28 days.
export function window(checkins, today, pick = () => true) {
  const all = (checkins || []).filter(c => c?.date <= today && pick(c)), week = all.filter(c => c.date > back(today, 7))
  return week.length >= 3 ? { list: week, name: 'This week' } : { list: all.filter(c => c.date > back(today, 28)), name: 'The last 28 days' }
}

export function moodScene(checkins, today) {
  const w = window(checkins, today, c => has(c.moodFine ?? c.mood)), moods = new Map(), felt = new Map()
  for (const c of w.list) {
    const v = step(c.moodFine ?? c.mood); moods.set(v, (moods.get(v) || 0) + 1)
    for (const id of new Set(c.emotions || [])) if (emotionMeta(id)) { const f = felt.get(id) || { n: 0, sum: 0 }; f.n++; f.sum += v; felt.set(id, f) }
  }
  const feelings = [...felt].map(([id, f]) => ({ kind: 'feeling', id, name: emotionMeta(id).name, v: step(f.sum / f.n), n: f.n })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id))
  // A tie goes to the mood logged last.
  const last = (v) => Math.max(...w.list.filter(c => step(c.moodFine ?? c.mood) === v).map(c => Date.parse(c.ts) || 0))
  return { name: w.name, moods: [...moods].map(([v, n]) => ({ kind: 'mood', id: 'mood:' + v, v, n })).sort((a, b) => b.n - a.n || last(b.v) - last(a.v)), feelings }
}

export function bodyScene({ checkins, episodeDays = [], effects = [], today }) {
  const level = (key, of) => { const pick = c => has(of(c)), w = window(checkins, today, pick); if (!w.list.length) return null
    const before = (checkins || []).filter(c => pick(c) && c.date <= back(today, 7) && c.date > back(today, 60))
    return { kind: key, id: key, v: mean(w.list.map(of)), usual: w.name === 'This week' && before.length >= 5 ? mean(before.map(of)) : null, name: w.name } }
  const fx = new Map((effects || []).map(f => [f.id, f]))
  return { energy: level('energy', energyOf), health: level('health', c => c?.health), symptoms: episodeDays.filter(r => r.dates.length).map(r => ({ kind: 'symptom', id: r.id, name: r.name, n: r.dates.length, icon: fx.get(r.id)?.icon || 'pulse', color: fx.get(r.id)?.color || '#B5838D' })) }
}

export const goalScene = (progress) => (progress || []).map(g => ({ kind: 'goal', id: g.id, name: g.glance?.name || '', mins: g.mins || 0, icon: g.icon || null, ...(g.ago && { ago: g.ago }) }))

// table: lib/scientist.js dayTable(), one row a day. A null is a day nothing is
// known about, so it stays apart from a 0. A row needs something on 2 days, and
// is named for what was recorded: a quiet phone isn't called sleep. `amount`
// rows have a size; the others only say it was logged. `part` is the view that
// has all of it.
const ROWS = {
  body: [['quiet', 'Overnight phone inactivity', 'moon', 'sleep', 'mins'], ['moved', 'Exercise', 'run', 'body'], ['meal:breakfast', 'Breakfast', 'egg', 'body'], ['meal:lunch', 'Lunch', 'sandwich', 'body'], ['meal:dinner', 'Dinner', 'utensils', 'body']],
  mind: [['phone', 'Phone use', 'phone', 'screen', 'mins'], ['video', 'Video watching', 'tv', 'screen', 'mins'], ['songs', 'Music', 'headphones', 'music', 'count'], ['people', 'People', 'personAdd', 'time'], ['wrote', 'Journal', 'journal', 'journal'], ['did:fun', 'Leisure', 'gamepad', 'time']],
  goals: [['did:learning', 'Learning', 'book', 'time'], ['did:making', 'Creative work', 'palette', 'time'], ['did:helping', 'Helping others', 'heart', 'time'], ['work', 'Work', 'briefcase', 'places', 'mins']],
}
export function dayRows({ table = [], plays = [], symptoms = [], today, days = 14 }) {
  const dates = Array.from({ length: days }, (_, i) => back(today, days - 1 - i)), on = new Map(table.map(r => [r.date, r])), songs = new Map(), key = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  for (const p of plays || []) if (p?.track && Number.isFinite(p.at)) songs.set(key(p.at), (songs.get(key(p.at)) || 0) + 1)
  const make = ([k, name, icon, part, amount]) => ({ id: k, name, icon, part, amount: amount || null, days: dates.map(date => { const v = k === 'songs' ? songs.get(date) : on.get(date)?.[k]; return { date, v: Number.isFinite(v) ? v : null } }) })
  const keep = (r) => r.days.filter(d => d.v > 0).length >= 2
  const fx = symptoms.map(s => ({ id: 'fx:' + s.id, name: s.name, fx: s.icon || 'pulse', color: s.color, part: 'body', amount: null, days: dates.map(date => ({ date, v: s.dates.includes(date) ? 1 : null })) }))
  return { body: [...fx, ...ROWS.body.map(make)].filter(keep), mind: ROWS.mind.map(make).filter(keep), goals: ROWS.goals.map(make).filter(keep) }
}

// items: [{ size, label, sub, tall }], size relative to each other, label and sub
// the lines under it, tall how much of its side the picture really fills. → the ones that fit, each with x, y (its middle) and s
// (its side), in a box w by h. A label can be two lines (twoLines).
export const twoLines = (s) => { const at = [...String(s)].map((c, i) => (c === ' ' ? i : -1)).filter(i => i > 0).sort((a, b) => Math.abs(a - s.length / 2) - Math.abs(b - s.length / 2))[0]; return s.length > 16 && at ? s.slice(0, at) + '\n' + s.slice(at + 1) : s }
const LETTER = 6.6, LINE = 16
export const boxOf = (it, s) => ({ w: Math.max(s * (it.wide || .92), Math.max(...(it.label || '').split('\n').map(l => l.length), it.sub?.length || 0) * LETTER + 6), h: s * (it.tall || .84) + (it.label ? LINE * it.label.split('\n').length : 0) + (it.sub ? LINE : 0) })
export function pack(items, w, h, { most = 220, least = 34, gap = 4, tap = 0 } = {}) {   // tap: the least room each has, when it's a button
  let list = [...items].sort((a, b) => b.size - a.size)
  for (; list.length; list = list.slice(0, -1)) {
    const top = list[0].size, ratio = list.at(-1).size / top
    for (let big = Math.min(most, w, h * 1.4); big * ratio >= least || big >= 44; big -= 3) {
     // In the middle when that leaves room for the rest, or else to one side.
     for (const [ax, ay] of [[.5, .5], [.5, .36], [.34, .5], [.32, .34]]) {
      const out = []
      for (const it of list) {
        const s = Math.max(least, big * it.size / top), z = boxOf(it, s), b = { w: Math.max(tap, z.w), h: Math.max(tap, z.h) }; let found = null
        for (let r = 0; r < Math.hypot(w, h) * .7 && !found; r += 5) for (let k = 0, n = r ? 28 : 1; k < n; k++) {
          const a = k / n * 6.2832 + .5 + out.length * 2.4, x = w * ax + Math.cos(a) * r * (w >= h ? 1.25 : 1), y = h * ay + Math.sin(a) * r
          if (x - b.w / 2 < 0 || x + b.w / 2 > w || y - b.h / 2 < 0 || y + b.h / 2 > h) continue
          if (out.some(o => Math.abs(o.x - x) < (o.w + b.w) / 2 + gap && Math.abs(o.y - y) < (o.h + b.h) / 2 + gap)) continue
          found = { ...it, x, y, s, w: b.w, h: b.h }; break
        }
        if (!found) break
        out.push(found)
      }
      if (out.length === list.length) return out
     }
      if (big <= least) break
    }
  }
  return []
}

// groups: [{ items, one, keep }], `one` when it has to stay a single row, `keep`
// when the other group makes room for it. → { placed,
// bands: where each group is }. When it can't all fit, the smallest thing in the
// fullest group goes first.
export function inRows(groups, w, h, { most = 220, least = 34, floor = 64, gap = 6, between = 14, tap = 0 } = {}) {
  let left = groups.map(g => ({ ...g, items: [...g.items] })).filter(g => g.items.length)
  while (left.length) {
    const top = Math.max(...left.flatMap(g => g.items.map(i => i.size)))
    for (let big = Math.min(most, w); big >= Math.min(floor, most); big -= 2) {
      const made = left.map(g => { const lines = []
        for (const it of g.items) { const s = Math.max(least, big * it.size / top), z = boxOf(it, s), b = { ...it, s, w: Math.max(tap, z.w), h: Math.max(tap, z.h) }, on = lines.at(-1)
          if (on && on.reduce((n, x) => n + x.w + gap, 0) + b.w <= w) on.push(b); else lines.push([b]) }
        return { lines, one: g.one } })
      const highs = made.map(g => g.lines.map(l => Math.max(...l.map(x => x.h)))), sum = highs.flat().reduce((a, b) => a + b, 0) + highs.reduce((n, x) => n + (x.length - 1) * gap, 0) + (made.length - 1) * between
      if (sum > h || made.some(g => (g.one && g.lines.length > 1) || g.lines.some(l => l[0].w > w))) continue
      const extra = Math.min(12, (h - sum) / (made.length + 1)), placed = [], bands = []
      let y = (h - sum - extra * (made.length - 1)) / 2
      made.forEach((g, i) => { const from = y; let near = w, far = 0
        g.lines.forEach((l, k) => { const free = w - l.reduce((n, x) => n + x.w, 0), space = l.length > 1 ? Math.min(20, free / (l.length - 1)) : 0; let x = (free - space * (l.length - 1)) / 2
          for (const it of l) { placed.push({ ...it, x: x + it.w / 2, y: y + highs[i][k] - it.h / 2 }); near = Math.min(near, x); far = Math.max(far, x + it.w); x += it.w + space }
          y += highs[i][k] + gap })
        bands.push({ x: near, w: far - near, y: from, h: y - gap - from }); y += between - gap + extra })
      return { placed, bands }
    }
    const can = left.filter(g => !g.keep), full = (can.length ? can : left).reduce((a, b) => (b.items.length >= a.items.length ? b : a)), small = full.items.reduce((a, b) => (b.size < a.size ? b : a))
    full.items = full.items.filter(x => x !== small); left = left.filter(g => g.items.length)
  }
  return { placed: [], bands: [] }
}

// What a guess is about, in the records of each day.
export const GUESSES = { mood: 'Mood', wake: 'First phone use', arrive: 'At work', phone: 'Phone time' }
export function guessRows({ predictions = [], records = [], past = [], today }) {
  return Object.keys(GUESSES).map(kind => { const p = predictions.find(x => x.kind === kind); if (!p) return null
    const days = records.filter(r => r.date <= today && has(r[kind])).slice(-8).map(r => ({ date: r.date, v: r[kind] }))
    // Oldest first. One that couldn't be checked isn't a hit or a miss, so it isn't here.
    const tried = past.filter(d => d.date < today).flatMap(d => d.items.filter(i => i.kind === kind && i.hit != null).map(i => ({ date: d.date, hit: i.hit }))).sort((a, b) => a.date.localeCompare(b.date)).slice(-6)
    const lo = kind === 'mood' ? Math.max(1, p.lo) : p.lo, hi = kind === 'mood' ? Math.min(5, p.hi) : p.hi
    return { kind, name: GUESSES[kind], p, lo, hi, days, tried } }).filter(Boolean)
}
