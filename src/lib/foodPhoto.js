// A food photo on its way into the log: the choice to use photo recognition,
// what is read off the file on the phone, and the one call that sends a copy.
//
// Nothing is sent until you choose "Fill it in for me". For a photo, only a
// redrawn copy goes (redrawing drops the camera's details: place, time, phone);
// for a word, only what you typed as the food. Nothing goes beside it, and each
// is sent once, when you add it, and never again by itself.
import { compressPhoto } from './photos.js'
import { photoFacts } from './photoFacts.js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const ENDPOINT = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/parse-meal` : ''

// Whether Bloom's server may read food photos at all. It is off until the terms
// the photos would be sent under have been checked (supabase/functions/
// parse-meal). No answer means no. A yes is kept while Bloom stays open.
let ready = null
export async function foodAiReady() {
  if (ready) return true
  if (!ENDPOINT || navigator.onLine === false) return false
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 4000)
  try { const r = await fetch(ENDPOINT, { signal: stop.signal, headers: { apikey: SUPABASE_KEY } }); ready = r.ok && (await r.json())?.available === true } catch { ready = null }
  finally { clearTimeout(timer) }
  return ready === true
}

// What's known already, without asking the server again.
export const foodAiKnown = () => ready === true && navigator.onLine !== false

// Kept on this device, for this account. Only a yes is kept, and that typing a
// food has asked once, so it doesn't ask each time.
const askedFor = owner => 'bloom_food_ai_asked:' + (owner || '')
export function foodAiAsked(owner) { try { return localStorage.getItem(askedFor(owner)) === 'yes' } catch { return true } }
export function setFoodAiAsked(owner) { try { localStorage.setItem(askedFor(owner), 'yes') } catch {} }
// Clothes photos are asked about on their own: they may have you in them.
const clothesKey = owner => 'bloom_clothes_ai:' + (owner || '')
export function clothesAiOn(owner) { try { return localStorage.getItem(clothesKey(owner)) === 'yes' } catch { return false } }
export function setClothesAi(owner, on) {
  try { if (on) localStorage.setItem(clothesKey(owner), 'yes'); else localStorage.removeItem(clothesKey(owner)) } catch {}
  window.dispatchEvent(new CustomEvent(FOOD_AI_EVENT))
}
export const clothesAiReady = () => foodAiReady()
const keyFor = owner => 'bloom_food_ai:' + (owner || '')
export const FOOD_AI_EVENT = 'bloom-food-ai'
export function foodAiOn(owner) { try { return localStorage.getItem(keyFor(owner)) === 'yes' } catch { return false } }
export function setFoodAi(owner, on) {
  try { if (on) localStorage.setItem(keyFor(owner), 'yes'); else localStorage.removeItem(keyFor(owner)) } catch {}
  window.dispatchEvent(new CustomEvent(FOOD_AI_EVENT))
}

// The picture without any block a camera or phone writes details in. Throws when
// it isn't a JPEG, so an original file can never go through here unchanged.
export function bareJpeg(dataUrl) {
  const head = 'data:image/jpeg;base64,'
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(head)) throw new Error('Not a redrawn photo')
  const s = atob(dataUrl.slice(head.length))
  if (s.charCodeAt(0) !== 0xff || s.charCodeAt(1) !== 0xd8) throw new Error('Not a redrawn photo')
  let out = s.slice(0, 2)
  for (let i = 2; i + 4 <= s.length;) {
    const m = s.charCodeAt(i + 1), size = s.charCodeAt(i + 2) * 256 + s.charCodeAt(i + 3)
    if (s.charCodeAt(i) !== 0xff || size < 2) break
    if (m === 0xda) return head + btoa(out + s.slice(i))
    if (!((m >= 0xe1 && m <= 0xef) || m === 0xfe)) out += s.slice(i, i + 2 + size)
    i += 2 + size
  }
  throw new Error('Not a redrawn photo')
}

// → { id, facts, source, image }. The id comes from the file itself, so the
// same photo added twice, or on another device, is the same entry.
export async function openFoodPhoto(file) {
  const bytes = await file.arrayBuffer()
  const facts = photoFacts(bytes)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const id = 'food-photo-' + [...hash.slice(0, 10)].map(b => b.toString(16).padStart(2, '0')).join('')
  return { id, facts, source: 'import', image: bareJpeg(await compressPhoto(file)) }
}

// What is on the photo, or what a word usually comes to, or null when it
// couldn't be read for any reason.
export const readFoodPhotoContents = (image, owner) => ask({ image: image.slice(image.indexOf(',') + 1) }, owner)
export const readFoodWords = (food, owner) => ask({ food }, owner)
// The clothes in a photo (lib/wardrobe.js), or null when it couldn't be read.
export async function readClothesPhoto(image, owner) {
  const r = await ask({ image: image.slice(image.indexOf(',') + 1), look: 'clothes' }, owner, clothesAiOn)
  return Array.isArray(r?.clothes) ? r.clothes : null
}
// What a photo is of, and the clothes when it's those (components/PhotoLog.jsx).
// → { what: 'clothes' | 'food' | 'other', clothes } or null when it couldn't be told.
export async function sortPhoto(image, owner) {
  const r = await ask({ image: image.slice(image.indexOf(',') + 1), look: 'any' }, owner, clothesAiOn)
  return ['clothes', 'food', 'other'].includes(r?.what) ? { what: r.what, clothes: Array.isArray(r.clothes) ? r.clothes : [] } : null
}
async function ask(what, owner, may = foodAiOn) {
  if (!may(owner) || !(await foodAiReady())) return null
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 30000)
  // Turned off while it is on its way: stop it.
  const check = () => { if (!may(owner)) stop.abort() }
  window.addEventListener(FOOD_AI_EVENT, check)
  try {
    const { supabase } = await import('./storage.js')
    const { data: { session } = {} } = await supabase.auth.getSession()
    if (!session?.access_token || !may(owner)) return null
    const r = await fetch(ENDPOINT, {
      method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(what),
    })
    if (!r.ok) return null
    const read = await r.json()
    return may(owner) && read && typeof read.kind === 'string' ? read : null
  } catch { return null }
  finally { clearTimeout(timer); window.removeEventListener(FOOD_AI_EVENT, check) }
}
