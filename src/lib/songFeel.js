// src/lib/songFeel.js
// ─────────────────────────────────────────────────────────────
// How a song felt. While a song plays (or just after), you can give it stars
// and say what it did: soothed you, lifted your mood, agitated you, and so on,
// with a note in your own words. Each answer belongs to one play of one song,
// so the same song can feel different on different days.
//
// The answers are kept in the synced mind blob (mind.songFeels, see
// lib/mind.js normalizeMind) and read in three places: the now-playing card on
// Today (components/NowPlaying.jsx), the songs lane's listening sheet
// (components/DayLayers.jsx), and the mood links (lib/moodLinks.js), where
// plays of songs you said were good for you, or hard on you, are set beside
// the moods you logged after them.
//
//   FEELS                              the effects you can pick, with a tone
//   normalizeChoices(list)             your own effects, kept as chips (mind.feelChoices)
//   makeChoice(label, tone)            a new one of your own, with its id
//   ownMatch(label, choices)           an effect already called that, or null
//   normalizeArt(map) / setArt(...)    your own picture for a song (mind.songArt)
//   normalizeFeels(list)               a clean list, oldest first, capped
//   feelFor(list, play)                the answer given for this play, or null
//   setFeel(list, play, answer, now)   the list with this play's answer put in
//   songTone(list, key)                'good' | 'hard' | null across your answers
//   feelSummary(list, { from })        counts per effect, and songs by tone
//
// Pure. Tested in tests/songFeel.test.mjs.
// ─────────────────────────────────────────────────────────────
import { trackKey } from './music.js'

// tone: 'good' things you'd want more of, 'hard' things you'd want less of,
// 'neutral' neither. The tone only sorts the mood links; it is never shown as
// a judgement of the song.
export const FEELS = [
  { id: 'soothed', label: 'Soothed me', tone: 'good' },
  { id: 'lifted', label: 'Lifted my mood', tone: 'good' },
  { id: 'energized', label: 'Energized me', tone: 'good' },
  { id: 'focused', label: 'Helped me focus', tone: 'good' },
  { id: 'moved', label: 'Moved me', tone: 'neutral' },
  { id: 'nostalgic', label: 'Nostalgic', tone: 'neutral' },
  { id: 'down', label: 'Brought me down', tone: 'hard' },
  { id: 'agitated', label: 'Agitated me', tone: 'hard' },
  { id: 'anxious', label: 'Made me anxious', tone: 'hard' },
  { id: 'none', label: 'No effect', tone: 'neutral' },
]
const FEEL_IDS = new Set(FEELS.map(f => f.id))
// An effect by its id: one of the above, or one of your own kept ones (a kept
// one you have since removed still reads back by its name on old answers).
export const feelMeta = (id, choices = []) => FEELS.find(f => f.id === id) || (choices || []).find(c => c.id === id) || null

// ── Your own effects ──────────────────────────────────────────
// One you keep becomes a chip next to the ones above (mind.feelChoices). One
// used just this once lives only on that answer (row.own) and never becomes a
// chip. Either way you say whether it was good for you, hard on you, or
// neither, which is what the mood links sort by.
export const OWN_TONES = ['good', 'hard', 'neutral']
const OWN_ID = /^fl-[a-z0-9]{3,24}$/
export const MAX_CHOICES = 60
export const MAX_OWN = 4
const toneOf = (t) => (OWN_TONES.includes(t) ? t : 'neutral')
const label = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 30)
export function normalizeChoices(list) {
  const out = [], seen = new Set()
  for (const c of Array.isArray(list) ? list : []) {
    if (!c || typeof c !== 'object' || !OWN_ID.test(c.id) || seen.has(c.id)) continue
    const name = label(c.label)
    if (!name) continue
    seen.add(c.id)
    const row = { id: c.id, label: name, tone: toneOf(c.tone) }
    if (c.hidden) row.hidden = true
    out.push(row)
  }
  return out.slice(-MAX_CHOICES)
}
export function makeChoice(name, tone = 'neutral', now = Date.now()) {
  return { id: `fl-${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, label: label(name), tone: toneOf(tone) }
}
// An effect on offer that already has this name (case aside), or null.
export function ownMatch(name, choices = []) {
  const k = label(name).toLowerCase()
  if (!k) return null
  return FEELS.find(f => f.label.toLowerCase() === k) || (choices || []).find(c => !c.hidden && c.label.toLowerCase() === k) || null
}
function normalizeOwn(list) {
  const out = [], seen = new Set()
  for (const o of Array.isArray(list) ? list : []) {
    const name = label(o?.label)
    if (!name || seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    out.push({ label: name, tone: toneOf(o.tone) })
  }
  return out.slice(0, MAX_OWN)
}

// ── Your own picture for a song ───────────────────────────────
// { 'artist — track': photo id }. The picture itself is its own synced row
// (lib/photos.js savePhoto); only the short id rides in the mind blob.
const PHOTO_ID = /^wp-[a-z0-9]{4,40}$/
export const MAX_ART = 500
export function normalizeArt(map) {
  const out = {}
  if (!map || typeof map !== 'object' || Array.isArray(map)) return out
  for (const [k, v] of Object.entries(map).slice(-MAX_ART)) if (k && k.length <= 420 && PHOTO_ID.test(v)) out[k] = v
  return out
}
export function setArt(map, song, photoId) {
  const next = { ...normalizeArt(map) }
  const k = trackKey(song?.artist, song?.track)
  if (photoId) next[k] = photoId; else delete next[k]
  return normalizeArt(next)
}
export const artFor = (map, song) => (song && map ? map[trackKey(song.artist, song.track)] || null : null)

// Plays of the same song this close together are the same listening: a song
// shown as playing now later arrives in the record with its own time.
export const SAME_PLAY_MS = 15 * 60000
export const MAX_FEELS = 600

const str = (v, n) => String(v ?? '').trim().slice(0, n)
export function normalizeFeels(list) {
  const out = []
  for (const f of Array.isArray(list) ? list : []) {
    if (!f || typeof f !== 'object') continue
    const artist = str(f.artist, 200), track = str(f.track, 200), at = Number(f.at)
    if (!artist || !track || !Number.isFinite(at) || at <= 0) continue
    const stars = Number(f.stars)
    const feels = [...new Set((Array.isArray(f.feels) ? f.feels : []).filter(id => FEEL_IDS.has(id) || OWN_ID.test(id)))]
    const own = normalizeOwn(f.own)
    const note = str(f.note, 300)
    const row = { key: trackKey(artist, track), artist, track, at, rated: Number(f.rated) || at, feels }
    if (own.length) row.own = own
    if (Number.isInteger(stars) && stars >= 1 && stars <= 5) row.stars = stars
    if (note) row.note = note
    if (!row.stars && !feels.length && !own.length && !note) continue
    out.push(row)
  }
  out.sort((a, b) => a.at - b.at)
  return out.slice(-MAX_FEELS)
}

// The answer for this play: same song, within SAME_PLAY_MS of it.
export function feelFor(list, play) {
  if (!play || !Number.isFinite(play.at)) return null
  const key = trackKey(play.artist, play.track)
  let best = null
  for (const f of list || []) {
    if (f.key !== key) continue
    const d = Math.abs(f.at - play.at)
    if (d <= SAME_PLAY_MS && (!best || d < Math.abs(best.at - play.at))) best = f
  }
  return best
}

// Put this play's answer in, in place of any it had. An answer with no stars,
// no effects and no note takes the play's answer out.
//   answer: { stars, feels, own, note }   own: [{ label, tone }] used just this once
export function setFeel(list, play, answer = {}, now = Date.now()) {
  const old = feelFor(list, play)
  const rest = (list || []).filter(f => f !== old)
  const row = { artist: play.artist, track: play.track, at: old ? old.at : play.at, rated: now, stars: answer.stars, feels: answer.feels, own: answer.own, note: answer.note }
  return normalizeFeels([...rest, row])
}

// Across your answers for one song, which way it leans: 'good' when more of
// its effects were good ones than hard ones, 'hard' the other way, else null.
// Your own effects count by the tone you gave them.
export function answerTones(f, choices = []) {
  return [...(f?.feels || []).map(id => feelMeta(id, choices)?.tone), ...(f?.own || []).map(o => o.tone)]
}
export function songTone(list, key, choices = []) {
  let good = 0, hard = 0
  for (const f of list || []) {
    if (f.key !== key) continue
    for (const t of answerTones(f, choices)) { if (t === 'good') good++; else if (t === 'hard') hard++ }
  }
  return good > hard ? 'good' : hard > good ? 'hard' : null
}
// Every effect on one answer, by name, in the order picked.
export function answerLabels(f, choices = []) {
  return [...(f?.feels || []).map(id => feelMeta(id, choices)?.label).filter(Boolean), ...(f?.own || []).map(o => o.label)]
}

// What your answers add up to since `from`.
// → { rated, byFeel: [{ id, label, n }], good: [{ key, artist, track, n }], hard: [...] }
export function feelSummary(list, { from = 0, choices = [] } = {}) {
  const rows = (list || []).filter(f => f.at >= from)
  const counts = new Map()   // label (case aside) → { id, label, n }
  const add = (id, name) => { const k = name.toLowerCase(); const c = counts.get(k) || { id, label: name, n: 0 }; c.n++; counts.set(k, c) }
  for (const f of rows) {
    for (const id of f.feels) { const m = feelMeta(id, choices); if (m) add(id, m.label) }
    for (const o of f.own || []) add(`own:${o.label.toLowerCase()}`, o.label)
  }
  const byFeel = [...counts.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label))
  const songs = new Map()
  for (const f of rows) {
    const s = songs.get(f.key) || { key: f.key, artist: f.artist, track: f.track, n: 0 }
    s.n++; songs.set(f.key, s)
  }
  const pick = (tone) => [...songs.values()].filter(s => songTone(rows, s.key, choices) === tone).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key)).slice(0, 5)
  return { rated: rows.length, byFeel, good: pick('good'), hard: pick('hard') }
}
