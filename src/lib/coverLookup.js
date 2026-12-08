// src/lib/coverLookup.js
// ─────────────────────────────────────────────────────────────
// Find an album cover online for a song that arrived without one.
// ListenBrainz only knows a cover when it has matched the song to a release;
// plenty of Spotify plays aren't matched. For those, ask the iTunes Search
// API (free, no key) for the song and take its artwork.
//
//   findCover({ artist, track }) → Promise<url | null>
//   knownCover({ artist, track }) → url | null | undefined (not looked up yet)
//
// Asked one at a time with a pause between (the service allows only a few
// requests a minute), remembered on this device whether found or not, so each
// song is looked up once. Uses a script tag (JSONP), which works whether or
// not the service allows cross-site reads.
// ─────────────────────────────────────────────────────────────
const KEY = 'bloom_cover_lookup'
const GAP_MS = 1500
export const COVER_FOUND_EVENT = 'bloom-cover-found'

const cache = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} } })()
const save = () => { try { const keys = Object.keys(cache); if (keys.length > 600) for (const k of keys.slice(0, 150)) delete cache[k]; localStorage.setItem(KEY, JSON.stringify(cache)) } catch {} }
export const coverKey = ({ artist, track }) => `${String(artist || '').trim()} — ${String(track || '').trim()}`.toLowerCase()
// "Glimlip, Yasper, MONODUKE" → "Glimlip": the first name finds the song; the full list often doesn't.
export const searchTerm = ({ artist, track }) => `${String(artist || '').split(/,|&| feat\.? | ft\.? /i)[0].trim()} ${String(track || '').replace(/\s*[([].*$/, '').trim()}`.trim()
// The answer's small artwork address, asked for at a useful size.
export function artworkFrom(json) {
  const u = json?.results?.[0]?.artworkUrl100
  return typeof u === 'string' && /^https:\/\//.test(u) ? u.replace(/\/\d+x\d+(bb)?\.(jpg|png)$/i, '/200x200bb.$2') : null
}

export function knownCover(song) { const v = cache[coverKey(song)]; return v === undefined ? undefined : (v || null) }

let chain = Promise.resolve(), seq = 0
const pending = new Map()
function ask(term) {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') { resolve(null); return }
    const cb = `__bloomCover${Date.now().toString(36)}${seq++}`
    const el = document.createElement('script')
    const done = (v) => { try { delete window[cb] } catch {} el.remove(); clearTimeout(t); resolve(v) }
    const t = setTimeout(() => done(undefined), 8000)       // undefined: no answer, try again another time
    window[cb] = (json) => done(artworkFrom(json))
    el.onerror = () => done(undefined)
    el.src = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=1&callback=${cb}`
    document.head.appendChild(el)
  })
}
export function findCover(song) {
  const k = coverKey(song)
  if (cache[k] !== undefined) return Promise.resolve(cache[k] || null)
  if (pending.has(k)) return pending.get(k)
  const term = searchTerm(song)
  if (!term) return Promise.resolve(null)
  const p = (chain = chain.then(async () => {
    const url = await ask(term)
    if (url !== undefined) { cache[k] = url || ''; save(); if (url) { try { window.dispatchEvent(new Event(COVER_FOUND_EVENT)) } catch {} } }
    await new Promise(r => setTimeout(r, GAP_MS))
    return url || null
  }))
  pending.set(k, p)
  p.finally(() => pending.delete(k))
  return p
}
