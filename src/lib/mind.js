// src/lib/mind.js
// ─────────────────────────────────────────────────────────────
// What Bloom asks you about, and what it remembers of the answers.
//
// One synced blob (storage.js: wellness_mind):
//   rules    — when to ask, the morning mantra, which words mean "studying"
//   answered — { promptKey: ms }  questions already answered or waved off
//   nights   — { 'YYYY-MM-DD': { reasons: [id], rested: id, at } }  what kept you up
//   phases   — { 'YYYY-MM-DD': 'manic'|'depressive'|'mixed'|'stable' }  your own word for a day
//   mornings — { 'YYYY-MM-DD': { at, done } }  the morning session, done or passed on
//   placeLogged / placeAsked — which stays were already written down / asked about
//
// And the questions themselves: which planned things you missed, when you got
// somewhere late, and a late night — each turned into a prompt with a stable
// key so it is asked once.
//
// Pure: tests/mind.test.mjs.
// ─────────────────────────────────────────────────────────────

export const DEFAULT_MANTRA = 'I am grateful to pursue knowledge, to discipline my body, to be relied upon, and to be kind.'

export const DEFAULT_MIND_RULES = {
  askLateNights: true,
  lateAfter: '01:30',        // a bedtime past this is "super late"
  askMissed: true,
  missGraceMins: 30,         // how long past its end before a task counts as missed
  askLate: true,
  lateGraceMins: 10,         // minutes past the start before an arrival is "late"
  studyWords: ['mcat'],      // a missed task with one of these is skipped study
  morning: true,
  morningMins: 10,
  mantra: DEFAULT_MANTRA,
  music: true,
  logPlaces: true,
}

const hhmm = (t, fb) => (/^\d{1,2}:\d{2}$/.test(String(t || '')) ? t : fb)
const num = (v, lo, hi, fb) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fb }
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})

export function normalizeMind(blob) {
  const b = obj(blob), r = { ...DEFAULT_MIND_RULES, ...obj(b.rules) }
  return {
    rules: {
      askLateNights: r.askLateNights !== false,
      lateAfter: hhmm(r.lateAfter, DEFAULT_MIND_RULES.lateAfter),
      askMissed: r.askMissed !== false,
      missGraceMins: num(r.missGraceMins, 5, 240, 30),
      askLate: r.askLate !== false,
      lateGraceMins: num(r.lateGraceMins, 1, 120, 10),
      studyWords: (Array.isArray(r.studyWords) ? r.studyWords : DEFAULT_MIND_RULES.studyWords).map(w => String(w || '').trim().toLowerCase()).filter(Boolean).slice(0, 12),
      morning: r.morning !== false,
      morningMins: num(r.morningMins, 1, 60, 10),
      mantra: String(r.mantra || '').trim() || DEFAULT_MANTRA,
      music: r.music !== false,
      logPlaces: r.logPlaces !== false,
    },
    answered: obj(b.answered),
    nights: obj(b.nights),
    nightFix: obj(b.nightFix),
    songTags: obj(b.songTags),   // { 'artist — track': 'manic' | 'depressive' | 'mixed' | 'apathetic' }
    lastfm: { user: String(obj(b.lastfm).user || '').trim(), key: String(obj(b.lastfm).key || '').trim() },   // { 'YYYY-MM-DD': { bed, wake, at } } — your own times for a night
    myReasons: (Array.isArray(b.myReasons) ? b.myReasons : []).map(t => String(t || '').trim()).filter(Boolean).slice(0, 12),
    phases: obj(b.phases),
    mornings: obj(b.mornings),
    placeLogged: obj(b.placeLogged),
    placeAsked: obj(b.placeAsked),
  }
}

// Drop what's too old to matter, so the blob stays small. Your own word for a
// day (phases) and what you said about a night are history, and are kept.
export function pruneMind(mind, now = Date.now()) {
  const m = normalizeMind(mind)
  const keepMs = (map, days) => Object.fromEntries(Object.entries(map).filter(([, at]) => now - (Number(at?.at ?? at) || 0) < days * 86400000))
  return { ...m, answered: keepMs(m.answered, 21), mornings: keepMs(m.mornings, 60), placeLogged: keepMs(m.placeLogged, 30), placeAsked: keepMs(m.placeAsked, 120) }
}

// ── Splitting a mantra into the phrases that fade in one at a time ─────
// "I am grateful to pursue knowledge, to discipline my body, to be relied
// upon, and to be kind." → the opening, then each thing, then the whole.
export function mantraPhrases(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  if (!clean) return []
  const parts = clean.split(/(?<=[,;.!?])\s+/).map(s => s.trim()).filter(Boolean)
  return parts.length > 1 ? parts : [clean]
}

// ── Missed things ──────────────────────────────────────────────
//   tasks: [{ key, title, startMs, endMs, done, block, cat }]
// → the ones whose time is over (plus grace), not done, from the last day and a half.
export function missedTasks(tasks, { now = Date.now(), graceMins = 30, studyWords = [] } = {}) {
  const oldest = now - 36 * 3600000
  const out = []
  for (const t of tasks || []) {
    if (!t || t.done || t.block || !Number.isFinite(t.startMs)) continue
    const end = Number.isFinite(t.endMs) ? t.endMs : t.startMs + 30 * 60000
    if (end + graceMins * 60000 > now || end < oldest) continue
    out.push({ ...t, endMs: end, study: isStudy(t, studyWords) })
  }
  return out.sort((a, b) => a.startMs - b.startMs)
}
export function isStudy(t, studyWords = []) {
  const hay = `${t?.title || ''} ${t?.cat || ''} ${t?.catName || ''}`.toLowerCase()
  return (studyWords || []).some(w => w && hay.includes(w))
}

// ── Late arrivals ──────────────────────────────────────────────
//   items: [{ key, title, startMs, endMs, place: { name, lat, lng, radius } }]
//   stops: check-in stops [{ lat, lng, start, end }]  (end null = still there)
//   near(pt, place) → boolean
// → [{ ...item, arrivedMs, lateMins }] for the ones you reached after the
//   start (plus grace). On time, already there, or never seen there: not listed.
export function lateArrivals(items, stops, { now = Date.now(), graceMins = 10, near } = {}) {
  const out = []
  for (const it of items || []) {
    if (!it || !it.place || !Number.isFinite(it.startMs)) continue
    const end = Number.isFinite(it.endMs) ? it.endMs : it.startMs + 60 * 60000
    if (it.startMs > now || now - it.startMs > 36 * 3600000) continue
    const there = (stops || []).filter(s => near(s, it.place)).map(s => ({ a: s.start, b: s.end ?? now }))
    // There when it started (or within the grace): on time.
    if (there.some(s => s.a <= it.startMs + graceMins * 60000 && s.b >= it.startMs)) continue
    const first = there.filter(s => s.a > it.startMs && s.a < end).sort((x, y) => x.a - y.a)[0]
    if (!first) continue
    out.push({ ...it, endMs: end, arrivedMs: first.a, lateMins: Math.round((first.a - it.startMs) / 60000) })
  }
  return out.sort((a, b) => a.startMs - b.startMs)
}

// ── The queue ──────────────────────────────────────────────────
// One prompt at a time, in this order: last night, a late arrival, what you
// missed (all of it in one question, never one sheet per task).
//   → { kind: 'night'|'late'|'miss', key, keys: [..], ... } | null
export function nextPrompt({ night = null, lates = [], misses = [], answered = {}, snoozedUntil = 0, now = Date.now(), rules = DEFAULT_MIND_RULES } = {}) {
  if (snoozedUntil > now) return null
  const open = (k) => !(k in (answered || {}))
  if (rules.askLateNights && night && open(`night:${night.date}`)) return { kind: 'night', key: `night:${night.date}`, keys: [`night:${night.date}`], night }
  if (rules.askLate) {
    const l = (lates || []).find(x => open(`late:${x.key}`))
    if (l) return { kind: 'late', key: `late:${l.key}`, keys: [`late:${l.key}`], item: l }
  }
  if (rules.askMissed) {
    const m = (misses || []).filter(x => open(`miss:${x.key}`))
    if (m.length) return { kind: 'miss', key: `miss:${m[0].key}`, keys: m.map(x => `miss:${x.key}`), items: m }
  }
  return null
}

const list = (names) => (names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`)
// The line a prompt's check-in carries, so the rail can say what it was about.
export function promptAbout(p) {
  if (!p) return ''
  if (p.kind === 'miss') return `Missed ${list(p.items.map(i => i.title))}`
  if (p.kind === 'late') return `${p.item.lateMins} min late to ${p.item.title}`
  if (p.kind === 'night') return p.night.noSleep ? 'Up all night' : 'Up late'
  return ''
}
