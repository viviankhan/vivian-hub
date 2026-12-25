// A food photo on its way into the log: the choice to use photo recognition,
// what is read off the file on the phone, and the one call that sends a copy.
//
// Nothing is sent until you choose "Use photo recognition". Only a redrawn copy
// goes (redrawing drops the camera's details: place, time, phone) and nothing
// beside it. A photo is sent once, when you add it, and never again by itself.
import { compressPhoto } from './photos.js'
import { photoFacts } from './photoFacts.js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const ENDPOINT = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/parse-meal` : ''
export const foodAiAvailable = !!ENDPOINT

// Kept on this device, for this account. Only a yes is kept.
const keyFor = owner => 'bloom_food_ai:' + (owner || '')
export const FOOD_AI_EVENT = 'bloom-food-ai'
export function foodAiOn(owner) { try { return localStorage.getItem(keyFor(owner)) === 'yes' } catch { return false } }
export function setFoodAi(owner, on) {
  try { if (on) localStorage.setItem(keyFor(owner), 'yes'); else localStorage.removeItem(keyFor(owner)) } catch {}
  window.dispatchEvent(new CustomEvent(FOOD_AI_EVENT))
}

const JUST_NOW = 10 * 60000
// → { id, facts, source, image }. The id comes from the file itself, so the
// same photo added twice, or on another device, is the same entry.
export async function openFoodPhoto(file, { camera = false, now = Date.now() } = {}) {
  const bytes = await file.arrayBuffer()
  const facts = photoFacts(bytes)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const id = 'food-photo-' + [...hash.slice(0, 10)].map(b => b.toString(16).padStart(2, '0')).join('')
  // A computer ignores "use the camera" and offers old files, so it only
  // counts as taken now when the file agrees.
  const fresh = Math.abs(now - (file.lastModified || 0)) < JUST_NOW && (facts.takenAt == null || Math.abs(now - facts.takenAt) < JUST_NOW)
  return { id, facts, source: camera && fresh ? 'camera' : 'import', image: await compressPhoto(file) }
}

// What is on the photo, or null when it couldn't be read for any reason.
export async function readFoodPhotoContents(image, owner) {
  if (!ENDPOINT || !foodAiOn(owner) || navigator.onLine === false) return null
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 30000)
  // Turned off while it is on its way: stop it.
  const check = () => { if (!foodAiOn(owner)) stop.abort() }
  window.addEventListener(FOOD_AI_EVENT, check)
  try {
    const { supabase } = await import('./storage.js')
    const { data: { session } = {} } = await supabase.auth.getSession()
    if (!session?.access_token || !foodAiOn(owner)) return null
    const r = await fetch(ENDPOINT, {
      method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ image: image.slice(image.indexOf(',') + 1) }),
    })
    if (!r.ok) return null
    const read = await r.json()
    return foodAiOn(owner) && read && typeof read.kind === 'string' ? read : null
  } catch { return null }
  finally { clearTimeout(timer); window.removeEventListener(FOOD_AI_EVENT, check) }
}
