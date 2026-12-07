// src/lib/ride.js
// What you ride when Bloom sees you moving at vehicle speed: "bus" by default
// ("On the bus"). Set in the Today card's settings (components/Mind.jsx), which
// keeps the synced copy; this is the device's copy, read by the location pill
// and the day's path.
const KEY = 'bloom_ride_word'
export const DEFAULT_RIDE = 'bus'
export const RIDE_EVENT = 'bloom-ride-word'
export function getRideWord() {
  try { return (localStorage.getItem(KEY) || '').trim() || DEFAULT_RIDE } catch { return DEFAULT_RIDE }
}
export function setRideWord(word) {
  const w = String(word || '').trim().toLowerCase().slice(0, 20) || DEFAULT_RIDE
  try { if (localStorage.getItem(KEY) === w) return; localStorage.setItem(KEY, w); window.dispatchEvent(new Event(RIDE_EVENT)) } catch {}
}
