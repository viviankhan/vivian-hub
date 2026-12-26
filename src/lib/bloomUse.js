// src/lib/bloomUse.js
// ─────────────────────────────────────────────────────────────
// Time in Bloom itself. The phone's Shortcuts automations report the apps you
// chose (lib/usage.js), but Bloom is a web app on the home screen and has no
// "app opened" trigger of its own. So Bloom notes it itself: from when it
// comes to the front to when it goes to the back, on whichever device.
//
//   bloom_use (synced blob) = [{ id, s, e }]   see lib/bloomUsePure.js
//
// This device keeps its own copy (localStorage) and adds it to the synced one
// each time Bloom goes to the back, so a session is never lost to a phone that
// put Bloom to sleep before the upload finished: it goes up next time.
//
//   startBloomUse()   begin noting (once, at startup)
//   pullBloomUse()    fetch the synced copy and take in other devices' time
//   bloomUseNow()     every session known here, the running one included
// ─────────────────────────────────────────────────────────────
import { dbGet, dbSet } from './storage.js'
import { mergeSessions } from './bloomUsePure.js'

const KEY = 'bloom_use'
const LOCAL = 'bloom_use_local'
const TAG = 'bloom_device_tag'
const TICK_MS = 30000          // how often the running session's end is saved here
const RESUME_MS = 60000        // back within a minute: the same session, not a new one
export const BLOOM_USE_EVENT = 'bloom-use'

let cur = null, timer = null, started = false

const readLocal = () => { try { const v = JSON.parse(localStorage.getItem(LOCAL) || '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
const writeLocal = (list) => { try { localStorage.setItem(LOCAL, JSON.stringify(list)) } catch {} }
const announce = () => { try { window.dispatchEvent(new Event(BLOOM_USE_EVENT)) } catch {} }
const deviceTag = () => {
  try {
    let t = localStorage.getItem(TAG)
    if (!t) { t = Math.random().toString(36).slice(2, 6); localStorage.setItem(TAG, t) }
    return t
  } catch { return 'x' }
}

// The one running now is marked `live`, so opening Bloom counts straight away.
export const bloomUseNow = () => mergeSessions(readLocal(), cur ? [cur] : []).map(x => (cur && x.id === cur.id ? { ...x, live: true } : x))

function touch() {
  if (!cur) return
  cur.e = Date.now()
  writeLocal(mergeSessions(readLocal(), [cur]))
}
function begin() {
  if (cur) return
  const now = Date.now(), tag = deviceTag()
  // Switching away for a moment (a text, the camera) and back is one session.
  const last = readLocal().filter(x => String(x.id).startsWith(tag + '-')).at(-1)
  cur = last && now - last.e < RESUME_MS ? { ...last } : { id: `${tag}-${now.toString(36)}`, s: now, e: now }
  touch()
  timer = setInterval(touch, TICK_MS)
  announce()
}
function end() {
  if (!cur) return
  touch()
  clearInterval(timer); timer = null; cur = null
  upload()
}
async function upload() {
  try {
    const remote = await dbGet(KEY)
    const next = mergeSessions(remote, readLocal())
    writeLocal(next)
    await dbSet(KEY, next)
  } catch {}
  announce()
}

export async function pullBloomUse() {
  try {
    const remote = await dbGet(KEY)
    writeLocal(mergeSessions(remote, readLocal()))
  } catch {}
  announce()
}

export function startBloomUse() {
  if (started || typeof document === 'undefined') return
  started = true
  if (document.visibilityState === 'visible') begin()
  document.addEventListener('visibilitychange', () => { document.visibilityState === 'visible' ? begin() : end() })
  window.addEventListener('pagehide', end)
}
