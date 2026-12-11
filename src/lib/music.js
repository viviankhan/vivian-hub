// src/lib/music.js
// ─────────────────────────────────────────────────────────────
// What you were listening to, and what it says about how you're running.
//
// Bloom doesn't record this itself: Last.fm does, all the time, whether or
// not Bloom is open — Spotify reports every song to it once the two are
// connected (and a browser add-on can do the same for YouTube on a
// computer). Bloom reads that history back with your Last.fm username and an
// API key (components/Mind.jsx → Settings → Listening).
//
// You tell Bloom which songs go with which state ("this one is a manic
// song"). After that, a day with those songs on it counts toward that state
// in the read (lib/phase.js), with no logging from you.
//
//   parseRecent(json)            Last.fm's answer → { plays, now, pages }
//   mergePlays(a, b)             one list, oldest first, no repeats
//   musicByDay(plays)            per-day counts and top songs
//   songSigns(day, tags)         how many plays of each state's songs
//   suggestTags(byDay, phases, tags)   songs that keep turning up on days you named
//   readFrom({ readTo, now, keepFrom })  where the next read starts
//
// Pure except fetchRecent. Tested in tests/mindWatch.test.mjs.
// ─────────────────────────────────────────────────────────────
import { dayKeyOf, atHour } from './sleep.js'

export const SONG_STATES = ['manic', 'depressive', 'mixed', 'apathetic']
const API = 'https://ws.audioscrobbler.com/2.0/'

export const trackKey = (artist, track) => `${String(artist || '').trim()} — ${String(track || '').trim()}`.toLowerCase()

const text = (v) => (v && typeof v === 'object' ? (v['#text'] ?? v.name ?? '') : (v ?? ''))
export function parseRecent(json) {
  if (!json || json.error) return { plays: [], now: null, pages: 0, error: json?.message || (json ? 'Last.fm said no.' : 'No answer from Last.fm.') }
  const raw = json.recenttracks?.track
  const list = Array.isArray(raw) ? raw : raw ? [raw] : []
  const plays = []
  let now = null
  for (const t of list) {
    const artist = String(text(t.artist)).trim(), track = String(t.name || '').trim()
    if (!artist || !track) continue
    if (t['@attr']?.nowplaying === 'true') { now = { artist, track }; continue }
    const at = Number(t.date?.uts) * 1000
    if (!Number.isFinite(at) || at <= 0) continue
    plays.push({ at, artist, track })
  }
  return { plays, now, pages: Number(json.recenttracks?.['@attr']?.totalPages) || 1 }
}

export function mergePlays(a, b, { since = 0 } = {}) {
  const seen = new Set(), out = []
  for (const p of [...(a || []), ...(b || [])]) {
    if (!p || !Number.isFinite(p.at) || p.at < since) continue
    const id = `${Math.round(p.at / 1000)}|${trackKey(p.artist, p.track)}`
    // The same play seen twice: keep one, and whichever knows its album cover.
    if (seen.has(id)) { const kept = out.find(o => o.id === id); if (kept && kept.cover == null && p.cover !== undefined) kept.cover = p.cover; continue }
    seen.add(id); out.push({ id, at: p.at, artist: p.artist, track: p.track, ...(p.cover !== undefined ? { cover: p.cover } : {}) })
  }
  for (const o of out) delete o.id
  out.sort((x, y) => x.at - y.at)
  // The same song reported twice within a minute and a half is one play
  // (two sources feeding the record, or a restart), not two.
  const last = new Map()
  return out.filter(p => {
    const k = trackKey(p.artist, p.track), prev = last.get(k)
    if (prev && p.at - prev.at < 90000) { if (prev.cover == null && p.cover != null) prev.cover = p.cover; return false }
    last.set(k, p); return true
  })
}

// → { 'YYYY-MM-DD': { count, firstMs, lastMs, night, tracks: [{ key, artist, track, n }] } }
// `night` counts plays between midnight and 5 AM.
export function musicByDay(plays) {
  const days = {}
  for (const p of plays || []) {
    const key = dayKeyOf(p.at)
    const d = days[key] || (days[key] = { count: 0, firstMs: p.at, lastMs: p.at, night: 0, by: new Map() })
    d.count++; d.firstMs = Math.min(d.firstMs, p.at); d.lastMs = Math.max(d.lastMs, p.at)
    if (p.at < atHour(key, 5)) d.night++
    const k = trackKey(p.artist, p.track)
    const t = d.by.get(k) || { key: k, artist: p.artist, track: p.track, n: 0 }
    t.n++; d.by.set(k, t)
  }
  const out = {}
  for (const [key, d] of Object.entries(days)) {
    out[key] = { count: d.count, firstMs: d.firstMs, lastMs: d.lastMs, night: d.night, tracks: [...d.by.values()].sort((a, b) => b.n - a.n || a.key.localeCompare(b.key)) }
  }
  return out
}

// Plays that day of songs you've tied to a state.
// → { manic, depressive, mixed, apathetic, examples: { state: 'Artist — Track' } }
export function songSigns(day, tags = {}) {
  const out = { manic: 0, depressive: 0, mixed: 0, apathetic: 0, examples: {} }
  for (const t of day?.tracks || []) {
    const s = tags[t.key]
    if (!SONG_STATES.includes(s)) continue
    out[s] += t.n
    if (!out.examples[s]) out.examples[s] = `${t.artist} — ${t.track}`
  }
  return out
}

// Songs that keep turning up on days you gave a name to, and aren't tied to
// anything yet: on at least `minDays` such days, at least two thirds of them
// the same state.
export function suggestTags(byDay, phases = {}, tags = {}, { minDays = 2 } = {}) {
  const tally = new Map()
  for (const [date, d] of Object.entries(byDay || {})) {
    const s = phases[date]
    if (!s) continue
    for (const t of d.tracks) {
      const row = tally.get(t.key) || { key: t.key, artist: t.artist, track: t.track, total: 0, by: {} }
      row.total++; row.by[s] = (row.by[s] || 0) + 1
      tally.set(t.key, row)
    }
  }
  const out = []
  for (const row of tally.values()) {
    if (tags[row.key]) continue
    const [state, days] = Object.entries(row.by).sort((a, b) => b[1] - a[1])[0]
    if (!SONG_STATES.includes(state) || days < minDays || days / row.total < 2 / 3) continue
    out.push({ key: row.key, artist: row.artist, track: row.track, state, days })
  }
  return out.sort((a, b) => b.days - a.days).slice(0, 5)
}

// Where the next read starts. A day back, or an hour before the last read
// that came back whole, whichever is earlier. Reading only from the newest
// song already held left holes that were never filled: songs can reach
// ListenBrainz after later ones are already there, and a read can stop
// partway (no signal, a refusal) after the newest songs came in. With no
// whole read yet (`readTo` missing), or `everything`, it reads all it keeps.
const HOUR = 3600000, DAY = 24 * HOUR
export function readFrom({ readTo = null, now, keepFrom, everything = false }) {
  if (everything || !Number.isFinite(readTo) || readTo <= 0) return keepFrom
  return Math.max(keepFrom, Math.min(readTo - HOUR, now - DAY))
}

// Everything since `from` (ms), newest pages first, up to `maxPages` × 200.
export async function fetchRecent({ user, key, from = 0, maxPages = 12, fetchImpl = fetch } = {}) {
  if (!user || !key) return { plays: [], now: null, error: 'Add your Last.fm username and API key first.' }
  const all = []
  let now = null
  for (let page = 1; page <= maxPages; page++) {
    const url = `${API}?method=user.getrecenttracks&user=${encodeURIComponent(user)}&api_key=${encodeURIComponent(key)}&format=json&limit=200&page=${page}${from ? `&from=${Math.floor(from / 1000)}` : ''}`
    let json
    try { const res = await fetchImpl(url); json = await res.json() } catch { return { plays: all, now, error: 'Couldn’t reach Last.fm.' } }
    const got = parseRecent(json)
    if (got.error) return { plays: all, now, error: got.error }
    if (got.now) now = got.now
    all.push(...got.plays)
    if (page >= got.pages || !got.plays.length) break
  }
  return { plays: all, now }
}

// ── ListenBrainz ───────────────────────────────────────────────
// Last.fm now charges for API keys. ListenBrainz (free, open) keeps the same
// record: connect Spotify there once and it notes every song. A public
// profile's listens can be read with just the username, no key:
//   GET https://api.listenbrainz.org/1/user/<name>/listens?count=100[&max_ts=<unix s>]
//   → { payload: { count, listens: [{ listened_at, track_metadata: { artist_name, track_name } }] } }
// newest first; max_ts pages back in time.
const LB_API = 'https://api.listenbrainz.org/1/user/'
export function parseListens(json) {
  const p = json && json.payload
  if (!p || !Array.isArray(p.listens)) return { plays: [], oldest: null, error: json?.error || (json ? 'ListenBrainz sent something unexpected.' : 'No answer from ListenBrainz.') }
  const plays = []
  let oldest = null
  for (const l of p.listens) {
    const at = Number(l.listened_at) * 1000
    const artist = String(l.track_metadata?.artist_name || '').trim(), track = String(l.track_metadata?.track_name || '').trim()
    if (!Number.isFinite(at) || at <= 0) continue
    if (oldest == null || at < oldest) oldest = at
    // The album cover, when ListenBrainz matched the song to a release: the
    // Cover Art Archive serves a small front cover by release id.
    const map = l.track_metadata?.mbid_mapping || {}
    const rel = map.caa_release_mbid || map.release_mbid || l.track_metadata?.additional_info?.release_mbid || ''
    const cover = /^[0-9a-f-]{36}$/i.test(String(rel)) ? `https://coverartarchive.org/release/${rel}/front-250` : null
    if (artist && track) plays.push({ at, artist, track, cover })
  }
  return { plays, oldest }
}
export async function fetchListens({ user, from = 0, maxPages = 10, fetchImpl = fetch } = {}) {
  if (!user) return { plays: [], now: null, error: 'Add your ListenBrainz username first.' }
  const all = []
  let maxTs = null
  for (let page = 0; page < maxPages; page++) {
    const url = `${LB_API}${encodeURIComponent(user)}/listens?count=100${maxTs ? `&max_ts=${maxTs}` : ''}`
    let json
    try { const res = await fetchImpl(url); json = await res.json() } catch { return { plays: all, now: null, error: 'Couldn’t reach ListenBrainz.' } }
    const got = parseListens(json)
    if (got.error) return { plays: all, now: null, error: got.error }
    all.push(...got.plays.filter(p => p.at >= from))
    if (got.oldest == null || got.oldest < from) break
    maxTs = Math.floor(got.oldest / 1000)
  }
  return { plays: all.sort((a, b) => a.at - b.at), now: null }
}

// ── What's playing now ─────────────────────────────────────────
// ListenBrainz also says what is playing at this moment, by username alone:
//   GET https://api.listenbrainz.org/1/user/<name>/playing-now
//   → { payload: { count, playing_now, listens: [{ track_metadata: { … } }] } }
// at most one song, with no listened_at. Spotify's link to ListenBrainz does
// not always send this, so the newest song in the record counts too while it
// is fresh. The record only gets a song after it ends, sometimes minutes
// later, so "fresh" is 45 minutes from when the song started: at 12 the card
// went away between songs and looked broken.
export const JUST_PLAYED_MS = 45 * 60000
export function parsePlayingNow(json) {
  const p = json && json.payload
  if (!p || !Array.isArray(p.listens)) return { song: null, error: json?.error || (json ? 'ListenBrainz sent something unexpected.' : 'No answer from ListenBrainz.') }
  const l = p.listens[0]
  const artist = String(l?.track_metadata?.artist_name || '').trim(), track = String(l?.track_metadata?.track_name || '').trim()
  if (!artist || !track) return { song: null }
  const map = l.track_metadata?.mbid_mapping || {}
  const rel = map.caa_release_mbid || map.release_mbid || l.track_metadata?.additional_info?.release_mbid || ''
  const cover = /^[0-9a-f-]{36}$/i.test(String(rel)) ? `https://coverartarchive.org/release/${rel}/front-250` : null
  return { song: { artist, track, cover } }
}

// Which song the now-playing card shows.
//   playing: parsePlayingNow().song (or null)   latest: the newest play in the record
//   prev: what the card showed last time, so a song keeps the time it was first
//   seen playing   now: ms
// → { artist, track, cover, at, live } | null
export function pickNowPlaying({ playing = null, latest = null, prev = null, now = Date.now() } = {}) {
  if (playing) {
    const same = prev && prev.live && trackKey(prev.artist, prev.track) === trackKey(playing.artist, playing.track)
    return { artist: playing.artist, track: playing.track, cover: playing.cover || (same ? prev.cover : null) || null, at: same ? prev.at : now, live: true }
  }
  if (latest && Number.isFinite(latest.at) && now - latest.at <= JUST_PLAYED_MS && latest.at <= now + 60000) {
    return { artist: latest.artist, track: latest.track, cover: latest.cover || null, at: latest.at, live: false }
  }
  return null
}

export async function fetchNowPlaying({ user, fetchImpl = fetch } = {}) {
  if (!user) return { song: null, error: 'Add your ListenBrainz username first.' }
  let playing = { song: null }, latest = null, error = null
  try { const res = await fetchImpl(`${LB_API}${encodeURIComponent(user)}/playing-now`); playing = parsePlayingNow(await res.json()) } catch { error = 'Couldn’t reach ListenBrainz.' }
  if (playing.error) error = playing.error
  if (!playing.song) {
    try { const res = await fetchImpl(`${LB_API}${encodeURIComponent(user)}/listens?count=1`); const got = parseListens(await res.json()); if (!got.error) latest = got.plays[0] || null } catch { error = error || 'Couldn’t reach ListenBrainz.' }
  }
  return { playing: playing.song, latest, error }
}
