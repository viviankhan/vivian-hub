// src/lib/genres.js
// ─────────────────────────────────────────────────────────────
// What kind of music it was. A play only says the song and the artist. When
// ListenBrainz has matched the song, it can also say which genres listeners
// have tagged it with (MusicBrainz's own list of genres). Bloom asks the same
// service that already holds the listening record, sends only the song ids, and
// keeps the answers on this device.
//
//   POST https://api.listenbrainz.org/1/metadata/recording/
//        { recording_mbids: [...], inc: "tag" }        no key, up to 1000 ids
//   → { <id>: { tag: { recording: [{ tag, count, genre_mbid? }], release_group: [...], artist: [...] } } }
//   A tag with a genre_mbid is a genre; one without is any word people typed.
//
// The song's own tags come first, then its album's, then its artist's, which
// describe the artist rather than that song.
//
//   genresOf(entry)                 → { g: ['shoegaze'], from: 'song' } or null
//   fetchGenres({ plays, known })   → { known, asked, error? }
//   genreDays(plays, known)         → { date: { total, known, by: { genre: plays } } }
//   mergeGenreDays(kept, fresh)     the fuller count of each day
//   genreOn(day, genre)             → 1 | 0 | null (unknown)
//   currents(days, moods, …)        → genres that kept turning up, for drawing
//
// Pure except fetchGenres. Tested in tests/genres.test.mjs.
// ─────────────────────────────────────────────────────────────
import { dayKeyOf } from './sleep.js'

const API = 'https://api.listenbrainz.org/1/metadata/recording/'
const BATCH = 200, DAY = 86400000
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isSongId = (v) => ID.test(String(v || ''))
export const GENRE = {
  dayPlays: 5,       // a day needs this many plays before it is compared
  share: 0.8,        // and this share of them with a known genre
  plays: 3,          // plays of a genre for a day to count as having it
  again: 30 * DAY,   // a song with no genre is asked about again after this
  keepDays: 120,
}

export function genresOf(entry) {
  for (const [level, from] of [['recording', 'song'], ['release_group', 'album'], ['artist', 'artist']]) {
    const count = new Map()
    for (const t of entry?.tag?.[level] || []) {
      const name = String(t?.tag || '').trim().toLowerCase()
      if (name && t.genre_mbid && Number(t.count) > 0) count.set(name, Math.max(count.get(name) || 0, Number(t.count)))
    }
    const top = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    // The most used, and any others used at least half as often.
    if (top.length) return { g: top.filter(([, n]) => n >= top[0][1] / 2).slice(0, 3).map(([name]) => name), from }
  }
  return null
}

// known: { songId: { g, from, at } }. `g: []` means it was asked and had none.
export async function fetchGenres({ plays = [], known = {}, now = Date.now(), maxBatches = 5, fetchImpl = fetch } = {}) {
  const wanted = new Set(plays.map(p => p?.song).filter(isSongId))
  // Only songs still in the listening record are kept.
  const next = Object.fromEntries(Object.entries(known || {}).filter(([id]) => wanted.has(id)))
  const ask = [...wanted].filter(id => !next[id] || (!next[id].g?.length && now - next[id].at > GENRE.again))
  let asked = 0
  for (let i = 0; i < ask.length && i < BATCH * maxBatches; i += BATCH) {
    const ids = ask.slice(i, i + BATCH)
    try {
      const res = await fetchImpl(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recording_mbids: ids, inc: 'tag' }) })
      if (!res.ok) return { known: next, asked, error: 'ListenBrainz couldn’t give genres just now.' }
      const json = await res.json()
      if (!json || typeof json !== 'object' || Array.isArray(json)) return { known: next, asked, error: 'ListenBrainz sent something unexpected.' }
      for (const id of ids) next[id] = { ...(genresOf(json[id]) || { g: [] }), at: now }
      asked += ids.length
    } catch { return { known: next, asked, error: 'Couldn’t reach ListenBrainz for genres.' } }
  }
  return { known: next, asked }
}

export function genreDays(plays, known = {}) {
  const days = {}
  for (const p of plays || []) {
    const d = days[dayKeyOf(p.at)] ||= { total: 0, known: 0, by: {} }
    d.total++
    const g = known[p.song]?.g || []
    if (g.length) d.known++
    for (const name of g) d.by[name] = (d.by[name] || 0) + 1
  }
  return days
}
// Plays are kept for a month; their daily counts longer, so a pattern can be
// checked later. A day half out of the month must not replace its full count.
export function mergeGenreDays(kept = {}, fresh = {}, { now = Date.now() } = {}) {
  const from = dayKeyOf(now - GENRE.keepDays * DAY), out = {}
  for (const k of new Set([...Object.keys(kept || {}), ...Object.keys(fresh || {})])) {
    if (k < from) continue
    const a = kept?.[k], b = fresh?.[k]
    out[k] = !a ? b : !b ? a : b.total > a.total || (b.total === a.total && b.known >= a.known) ? b : a
  }
  return out
}

// 1: the genre was played at least 3 times. 0: other music was recorded and
// none of it had the genre. Unknown otherwise: too little music recorded, too
// many songs with no genre, or only a play or two of it.
export function genreOn(day, genre) {
  if (!day || day.total < GENRE.dayPlays || day.known / day.total < GENRE.share) return null
  const n = day.by[genre] || 0
  return n >= GENRE.plays ? 1 : n === 0 ? 0 : null
}

// Genres recorded on at least 3 of the last days, most often first, with the
// mood you logged on those days beside other days with music.
//   moods: { date: average }
export function currents(days = {}, moods = {}, { keys = [], max = 4 } = {}) {
  const heard = keys.filter(k => days[k]?.total > 0), names = new Set(heard.flatMap(k => Object.keys(days[k].by)))
  const mean = (ks) => { const v = ks.map(k => moods[k]).filter(Number.isFinite); return v.length >= 3 ? { avg: v.reduce((a, b) => a + b, 0) / v.length, days: v.length } : null }
  const rows = [...names].map(name => {
    const on = keys.filter(k => genreOn(days[k], name) === 1), off = keys.filter(k => genreOn(days[k], name) === 0)
    const a = mean(on), b = mean(off)
    return { name, dates: on, mood: a && b ? { with: a, without: b } : null }
  }).filter(r => r.dates.length >= 3)
  const plays = heard.reduce((n, k) => n + days[k].total, 0), known = heard.reduce((n, k) => n + days[k].known, 0)
  return { heard, plays, known, rows: rows.sort((x, y) => y.dates.length - x.dates.length || x.name.localeCompare(y.name)).slice(0, max) }
}
