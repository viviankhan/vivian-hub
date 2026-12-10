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
export const feelMeta = (id) => FEELS.find(f => f.id === id) || null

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
    const feels = [...new Set((Array.isArray(f.feels) ? f.feels : []).filter(id => FEEL_IDS.has(id)))]
    const note = str(f.note, 300)
    const row = { key: trackKey(artist, track), artist, track, at, rated: Number(f.rated) || at, feels }
    if (Number.isInteger(stars) && stars >= 1 && stars <= 5) row.stars = stars
    if (note) row.note = note
    if (!row.stars && !feels.length && !note) continue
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
//   answer: { stars, feels, note }
export function setFeel(list, play, answer = {}, now = Date.now()) {
  const old = feelFor(list, play)
  const rest = (list || []).filter(f => f !== old)
  const row = { artist: play.artist, track: play.track, at: old ? old.at : play.at, rated: now, stars: answer.stars, feels: answer.feels, note: answer.note }
  return normalizeFeels([...rest, row])
}

// Across your answers for one song, which way it leans: 'good' when more of
// its effects were good ones than hard ones, 'hard' the other way, else null.
export function songTone(list, key) {
  let good = 0, hard = 0
  for (const f of list || []) {
    if (f.key !== key) continue
    for (const id of f.feels) { const t = feelMeta(id)?.tone; if (t === 'good') good++; else if (t === 'hard') hard++ }
  }
  return good > hard ? 'good' : hard > good ? 'hard' : null
}

// What your answers add up to since `from`.
// → { rated, byFeel: [{ id, label, n }], good: [{ key, artist, track, n }], hard: [...] }
export function feelSummary(list, { from = 0 } = {}) {
  const rows = (list || []).filter(f => f.at >= from)
  const counts = new Map()
  for (const f of rows) for (const id of f.feels) counts.set(id, (counts.get(id) || 0) + 1)
  const byFeel = FEELS.filter(f => counts.has(f.id)).map(f => ({ id: f.id, label: f.label, n: counts.get(f.id) })).sort((a, b) => b.n - a.n)
  const songs = new Map()
  for (const f of rows) {
    const s = songs.get(f.key) || { key: f.key, artist: f.artist, track: f.track, n: 0 }
    s.n++; songs.set(f.key, s)
  }
  const pick = (tone) => [...songs.values()].filter(s => songTone(rows, s.key) === tone).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key)).slice(0, 5)
  return { rated: rows.length, byFeel, good: pick('good'), hard: pick('hard') }
}
