// The pure half of lib/bloomUse.js (no storage, no browser), tested in
// tests/bloomUse.test.mjs.
//
// A session is { id, s, e } in ms: from when Bloom came to the front to when it
// last was. `id` is the device's tag plus the start, so the same session sent
// twice (or from two tabs on one device) is one.

const DAY = 86400000
export const KEEP_DAYS = 31          // a month: the record is re-sent whole each time Bloom goes to the back
export const MIN_SESSION_MS = 5000   // a flick past Bloom is not time in it
export const CAP_MS = 3 * 3600000    // a tab left open on a computer is not use

// Two lists of sessions as one: one per id, the later end kept, the old ones
// dropped, oldest first.
export function mergeSessions(a, b, now = Date.now()) {
  const byId = new Map()
  for (const x of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) {
    if (!x || !x.id || !Number.isFinite(x.s) || !Number.isFinite(x.e) || x.e < x.s) continue
    const had = byId.get(x.id)
    byId.set(x.id, had ? { ...had, e: Math.max(had.e, x.e) } : { id: x.id, s: x.s, e: x.e })
  }
  return [...byId.values()].filter(x => x.e >= now - KEEP_DAYS * DAY).sort((p, q) => p.s - q.s)
}

// As app sessions (lib/usage.js): { app: 'Bloom', s, e, exact: true }. Bloom
// knows exactly when it was in front, so these are exact.
export function bloomAppSessions(list) {
  return (Array.isArray(list) ? list : [])
    .filter(x => x && Number.isFinite(x.s) && Number.isFinite(x.e) && (x.live || x.e - x.s >= MIN_SESSION_MS))
    .map(x => ({ app: 'Bloom', s: x.s, e: Math.min(x.e, x.s + CAP_MS), exact: true }))
}
