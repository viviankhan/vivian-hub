// src/lib/crashLog.js
// When a screen breaks, a short note of what went wrong is saved under the
// kv_store key 'error_log', so the health watch can see it and it can be
// fixed without Vivian having to describe it. Keeps the last 30 notes. Never
// throws: writing down an error must not cause another one.
import { dbGet, dbMergeSet, storageUserSet } from './storage.js'

const KEY = 'error_log'
const lastSeen = new Map()   // the same error twice in a minute is noted once

export function crashNote(screen, error, at = Date.now()) {
  const message = String(error?.message || error || 'unknown error').slice(0, 300)
  const stack = String(error?.stack || '').split('\n').slice(0, 6).join('\n').slice(0, 900)
  const build = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : ''
  return { id: `${at}-${Math.random().toString(36).slice(2, 7)}`, at, screen, message, stack, build }
}

export async function recordCrash(screen, error) {
  try {
    if (!storageUserSet()) return     // before sign-in there is nowhere to save it
    const note = crashNote(screen, error)
    const sig = `${screen}|${note.message}`
    if (note.at - (lastSeen.get(sig) || 0) < 60000) return
    lastSeen.set(sig, note.at)
    const cur = await dbGet(KEY).then(v => (Array.isArray(v) ? v : []))
    await dbMergeSet(KEY, [...cur, note].slice(-30), cur)
  } catch { /* nothing more to do */ }
}
