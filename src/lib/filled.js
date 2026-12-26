// A day you didn't log how you were, worked out from the rest of what Bloom has.
// Vivian (2026-12-26): "there could just be days where I don't log my condition..
// bloom can likely extrapolate that based off of bloom activity and later mood +
// explanation in text I might provide in the next check in".
//
//   fillDay(date, kind, { table, texts, today }) → { v, clues } | null
//     kind   'mood' | 'energy'
//     clues  what it rests on, the strongest first:
//       words  what you wrote about that day, that day or in the 3 days after it
//       like   the logged days that looked most like it (phone, what got done…)
//       near   what you logged on the days either side
//
// What you wrote about the day is enough by itself. The other two are only used
// when they'd have come close on the days you did log, better than always
// guessing your average, and then only when both are there and agree. Otherwise
// the day stays empty. A worked-out day is only ever drawn: it isn't saved, and
// no pattern or prediction is made from it.
//
//   dayStory(date, { table, texts, entries, episodes, effects }) → what was
//   recorded that day, for the days you tap.
// Pure: tests/filled.test.mjs.
import { dayKey } from './study.js'

export const FILL = { after: 3, near: 2, logged: 20, alike: 7, better: .1, agree: 1 }
const has = (v) => v != null && Number.isFinite(v), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const shift = (key, n) => { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() + n); return dayKey(d.getTime()) }
const apart = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000)
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

// ── What you wrote ────────────────────────────────────────────
const WORDS = {
  mood: [
    [1, /\b(awful|terrible|horrible|miserable|the worst|worst day|rough|hopeless|devastated|broke down|breakdown|sobb(?:ed|ing))\b/],
    [2, /\b(bad|sad|depress(?:ed|ing)|anxious|stress(?:ed|ful)|overwhelm(?:ed|ing)|lonely|upset|crying|cried|panick(?:ed|ing|y)|hard day|tough day|(?:felt|feeling|was|so|really|mood was) (?:so |really |pretty )?(?:low|down)|low day|(?:couldn['’]?t|could not|didn['’]?t) get out of bed)\b/],
    [3, /\b(okay|ok|alright|meh|fine)\b/],
    [4, /\b(good|nice|happy|fun|calm|proud|relax(?:ed|ing)|enjoyed)\b/],
    [5, /\b(great|amazing|wonderful|fantastic|the best|best day)\b/],
  ],
  energy: [
    [1, /\b(exhaust(?:ed|ing)|drained|wiped(?: out)?|no energy|(?:couldn['’]?t|could not|didn['’]?t) get out of bed)\b/],
    [2, /\b(tired|sleepy|fatigued?|sluggish|low energy|(?:slept|in bed) (?:all|most of the) day|sick)\b/],
    [4, /\b(energetic|energized|well rested|lots of energy|full of energy)\b/],
  ],
}
const NOT = /\b(not|wasn['’]?t|isn['’]?t|weren['’]?t|didn['’]?t feel|never|no|hardly)\s+(?:\w+\s+){0,2}$/
// How one sentence says it was, or null. Someone else's day isn't yours.
export function levelIn(sentence, kind = 'mood') {
  const s = String(sentence).toLowerCase(), found = []
  if (!/\b(i|i['’]m|me|my|day|yesterday|mood|felt|feeling|energy)\b/.test(s) || /\b(he|she|they)(?:['’](?:s|re)|\s+(?:was|is|were|are|felt|feels|seemed))\s/.test(s)) return null
  for (const [v, re] of WORDS[kind]) { const m = re.exec(s); if (!m) continue
    const no = !/^(could|did)/.test(m[0]) && NOT.test(s.slice(0, m.index)); found.push(!no ? v : v >= 4 ? 2 : v <= 2 ? 3 : v) }
  return !found.length || Math.max(...found) - Math.min(...found) > 1 ? null : found.sort((a, b) => Math.abs(b - 3) - Math.abs(a - 3))[0]   // good and awful at once says neither
}
// Which day a sentence is about, from the day it was written.
const AHEAD = /\b(tomorrow|next (?:week|\w+day)|will|going to|gonna|have to|need to|hope|if)\b/
function aboutDays(s, wrote) {
  const t = s.toLowerCase()
  if (/\bday before yesterday\b|\btwo days ago\b/.test(t)) return [shift(wrote, -2)]
  if (/\byesterday\b|\blast night\b/.test(t)) return [shift(wrote, -1)]
  if (/\b(?:last|past) (?:few|couple(?: of)?|two|three|2|3) days\b/.test(t)) return [1, 2, 3].slice(0, /two|couple|2 /.test(t) ? 2 : 3).map(n => shift(wrote, -n))
  if (AHEAD.test(t)) return []
  const wd = DAYS.findIndex(d => new RegExp(`\\b${d}\\b`).test(t)); if (wd >= 0) { const back = (new Date(wrote + 'T12:00:00').getDay() - wd + 7) % 7; return [shift(wrote, -(back || 7))] }
  return /\b(today|now|this morning|tonight|right now)\b/.test(t) ? [wrote] : null
}
function saidOf(date, kind, texts) {
  const out = []
  for (const x of texts || []) {
    const wrote = dayKey(x.at), gap = apart(date, wrote); if (gap < 0 || gap > FILL.after) continue
    let about = [wrote]
    for (const s of String(x.text).split(/(?<=[.!?])\s+|\n+/).map(y => y.trim()).filter(Boolean)) {
      about = aboutDays(s, wrote) || about   // "Yesterday was hard. I couldn't focus." is still about yesterday
      if (!about.includes(date)) continue
      const v = /\bbetter than yesterday\b/i.test(s) ? null : levelIn(s, kind)
      if (v != null) out.push({ v, gap, only: about.length === 1, text: s.length > 140 ? s.slice(0, 138).replace(/\s+\S*$/, '') + '…' : s, date: wrote })
    }
  }
  return out.sort((a, b) => b.only - a.only || a.gap - b.gap)
}

// ── What the day looked like ──────────────────────────────────
const LOOKS = ['phone', 'wake', 'quiet', 'video', 'busy', 'moved', 'people', 'work', 'weekend']
const looks = (r) => ({ ...r, busy: r.done || 0, weekend: +!!r.weekend })
function likeOf(row, rows, kind) {
  const all = rows.map(looks), r = looks(row)
  const near = all.filter(o => o.date !== r.date && has(o[kind])).map(o => {
    const both = LOOKS.filter(k => has(r[k]) && has(o[k])); if (both.length < 4) return null
    return { o, d: Math.sqrt(mean(both.map(k => ((r[k] - o[k]) / (rows.sd[k] || 1)) ** 2))) }
  }).filter(Boolean).sort((a, b) => a.d - b.d).slice(0, FILL.alike)
  if (near.length < FILL.alike) return null
  const w = near.map(n => 1 / (.3 + n.d)), sum = w.reduce((a, b) => a + b, 0)
  return { v: near.reduce((n, x, i) => n + x.o[kind] * w[i], 0) / sum, days: near.slice(0, 2).map(x => ({ date: x.o.date, v: x.o[kind] })) }
}
function nearOf(date, on, kind) {
  const find = (way) => { for (let i = 1; i <= FILL.near; i++) { const r = on.get(shift(date, i * way)); if (has(r?.[kind])) return { date: r.date, v: r[kind] } } return null }
  const a = find(-1), b = find(1)
  return a && b && Math.abs(a.v - b.v) <= FILL.agree ? { v: (a.v + b.v) / 2, days: [a, b] } : null
}
// How much closer than your average a way of guessing would have been, on the
// days you did log: 0 is no closer, 1 is exact.
function closer(rows, kind, guess) {
  const known = rows.filter(r => has(r[kind])), avg = known.length ? mean(known.map(r => r[kind])) : 0, got = known.map(r => ({ r, g: guess(r) })).filter(x => x.g)
  if (known.length < FILL.logged || got.length < FILL.logged / 2) return 0
  const miss = mean(got.map(x => Math.abs(x.g.v - x.r[kind]))), flat = mean(got.map(x => Math.abs(avg - x.r[kind])))
  return flat ? 1 - miss / flat : 0
}

export function filler({ table = [], texts = [], today }) {
  const rows = table.filter(r => r.date < today), on = new Map(rows.map(r => [r.date, r])), told = {}
  rows.sd = Object.fromEntries(LOOKS.map(k => { const v = rows.map(looks).map(r => r[k]).filter(has), m = v.length ? mean(v) : 0; return [k, v.length ? Math.sqrt(mean(v.map(x => (x - m) ** 2))) : 0] }))
  const skill = (kind) => (told[kind] ||= { like: closer(rows, kind, r => likeOf(r, rows, kind)), near: closer(rows, kind, r => nearOf(r.date, on, kind)) })
  return (date, kind) => {
    const row = on.get(date) || { date }
    if (date >= today || has(row[kind])) return null
    const said = saidOf(date, kind, texts), sk = skill(kind)
    const like = sk.like >= FILL.better ? likeOf(row, rows, kind) : null, near = sk.near >= FILL.better ? nearOf(date, on, kind) : null
    const rest = [like && { kind: 'like', ...like }, near && { kind: 'near', ...near }].filter(Boolean)
    if (said.length) return { v: said[0].v, clues: [{ kind: 'words', ...said[0] }, ...rest.filter(c => Math.abs(c.v - said[0].v) <= FILL.agree)] }
    if (!like || !near || Math.abs(like.v - near.v) > FILL.agree) return null
    return { v: (like.v * sk.like + near.v * sk.near) / (sk.like + sk.near), clues: rest }
  }
}
export const fillDay = (date, kind, input) => filler(input)(date, kind)

// ── What was recorded that day ────────────────────────────────
const cut = (s, n) => (s.length > n ? s.slice(0, n - 2).replace(/\s+\S*$/, '') + '…' : s)
export function dayStory(date, { table = [], texts = [], entries = [], episodes = [], effects = [] }) {
  const row = table.find(r => r.date === date) || {}, usual = (k) => { const v = table.filter(r => r.date !== date && has(r[k])).map(r => r[k]).sort((a, b) => a - b); return v.length >= 8 ? v[Math.floor(v.length / 2)] : null }
  const did = [], people = []
  for (const e of entries || []) if (e?.date === date && e.title) { if (!did.includes(e.title)) did.push(e.title); for (const p of e.people || []) if (!people.includes(p)) people.push(p) }
  const felt = [...new Set((episodes || []).filter(e => Number.isFinite(Date.parse(e?.start)) && dayKey(Date.parse(e.start)) === date).map(e => e.effectId))].map(id => (effects || []).find(f => f.id === id)).filter(Boolean)
  // Phone time only when it was well away from the usual: every day has some.
  const mid = usual('phone'), way = has(row.phone) && mid ? (row.phone >= mid * 1.4 && row.phone - mid >= 30 ? 'more' : row.phone <= mid * .6 && mid - row.phone >= 30 ? 'less' : null) : null
  const wrote = (texts || []).filter(x => dayKey(x.at) === date).slice(0, 2).map(x => ({ text: cut(String(x.text), 160), journal: x.from === 'thought journal' }))
  return { felt, did: did.slice(0, 5), more: Math.max(0, did.length - 5), people: people.slice(0, 4), phone: way && { way, mins: row.phone }, wrote }
}
