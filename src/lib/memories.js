// src/lib/memories.js
// ─────────────────────────────────────────────────────────────
// Memories: reports Bloom made that you said were right. Bloom notices things
// (mood on days with no lunch recorded, a condition and a lower mood showing up
// together); when you tap "That's right, remember it", the report is kept here
// with the stretch of days it was drawn from, so it stays after the numbers move.
//
//   { id, ref, text, from, to, at, note }
//     ref   which report it was (the same report saved again replaces it)
//     text  the report's words, as they read when you saved it
//     from, to  the first and last day it was drawn from ('YYYY-MM-DD')
//     note  your own words about it, if any
//
// Kept in the synced wellness blob (lib/mind.js normalizeMind). Pure: tests/memories.test.mjs.
// ─────────────────────────────────────────────────────────────

const MAX = 100
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '')

export function normalizeMemories(list) {
  return (Array.isArray(list) ? list : [])
    .filter(m => m && typeof m === 'object' && String(m.text || '').trim())
    .map(m => ({
      id: String(m.id || ''), ref: String(m.ref || ''), text: String(m.text).trim().slice(0, 400),
      from: day(m.from), to: day(m.to), at: Number(m.at) || 0,
      ...(String(m.note || '').trim() ? { note: String(m.note).trim().slice(0, 400) } : {}),
    }))
    .filter(m => m.id)
    .slice(0, MAX)
}

// Save a report as a memory, newest first. The same report (ref) saved again
// replaces the older one, keeping where it started.
export function remember(list, { ref = '', text, from = '', to = '', note = '' }, now = Date.now()) {
  const cur = normalizeMemories(list)
  const old = ref ? cur.find(m => m.ref === ref) : null
  const start = old?.from && (!day(from) || old.from < from) ? old.from : day(from)
  const next = normalizeMemories([{ id: old?.id || 'mem-' + now.toString(36), ref, text, from: start, to, at: now, note: note || old?.note || '' }])
  if (!next.length) return cur
  return [next[0], ...cur.filter(m => m.id !== next[0].id)].slice(0, MAX)
}

export function forget(list, id) {
  return normalizeMemories(list).filter(m => m.id !== id)
}

export const isRemembered = (list, ref) => normalizeMemories(list).some(m => m.ref === ref)

// "Dec 3 – Dec 10" for the days a memory was drawn from.
export function memorySpan(m) {
  const f = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  if (!m?.from) return ''
  if (!m.to || m.to === m.from) return f(m.from)
  return `${f(m.from)} – ${f(m.to)}`
}
