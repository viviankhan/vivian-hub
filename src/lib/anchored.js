// src/lib/anchored.js
// ─────────────────────────────────────────────────────────────
// Which items are set in stone: a clock time AND a place, both fixed. A lab
// meeting at 2:00 at Mayo is; "walk Prince" at 6 (no place), groceries at the
// store (no time), or anything that waits for you to arrive (Start on arrival,
// Remind me when I get here — its time follows you) is not.
//
// Those items wear the gold ring (styles: .set-ring), whose sheen follows how
// the phone is held (lib/tilt.js). Pure: tested in tests/anchored.test.mjs.
// ─────────────────────────────────────────────────────────────

const hasPlace = (l) => !!l && typeof l === 'object' && Number.isFinite(l.lat) && Number.isFinite(l.lng)

// item: anything with a time (`time` "HH:MM", or Today's `_time` / `_mins`)
// and a `location`.
export function isAnchored(item) {
  if (!item) return false
  const timed = !!(item.time || item._time) || Number.isFinite(item._mins)
  if (!timed || !hasPlace(item.location)) return false
  return !item.location.autoStart && !item.location.remindOnArrival
}

// "Mayo Clinic, Rochester" → "Mayo Clinic"
export function placeLabel(location) {
  return String(location?.name || '').split(',')[0].trim()
}
