// src/lib/coverage.js
// Whether each list Bloom reads came in whole (lib/paging.js). Anything that
// looks for a pattern asks here first and waits unless it did: with the newest
// records missing, "it stopped" and "it was cut off" look the same.
//
//   setCoverage(name, { status: 'complete' | 'partial' | 'unknown', rows, total, at, from: 'cloud' | 'copy' })
//   coverageOf(name)  → that, or null when it hasn't been read yet
//   missing(names)    → 'no', 'reading' or 'yes'. A name ending in ? is only
//                       needed when something reads it.
//
// Pure: tests/paging.test.mjs. The hook is in lib/useCoverage.js.
const lists = new Map(), heard = new Set()
let onDevice = false, version = 0
const tell = () => { version++; for (const fn of heard) { try { fn() } catch {} } }

// Without an account everything is on this device, and nothing can be cut off.
export function coverageOnDevice(v) { onDevice = v }
export function setCoverage(name, c) {
  const was = lists.get(name)
  lists.set(name, { at: Date.now(), rows: null, total: null, from: 'cloud', ...c })
  if (was?.status !== c.status) tell()
}
export const coverageOf = (name) => (onDevice ? { status: 'complete', from: 'device' } : lists.get(name) || null)
export function clearCoverage() { lists.clear(); tell() }
export function missing(names) {
  let out = 'no'
  for (const n of names) {
    const c = coverageOf(n.replace(/\?$/, ''))
    if (c && c.status !== 'complete') return 'yes'
    if (!c && !n.endsWith('?')) out = 'reading'
  }
  return out
}
export const onCoverage = (fn) => { heard.add(fn); return () => heard.delete(fn) }
export const coverageVersion = () => version
