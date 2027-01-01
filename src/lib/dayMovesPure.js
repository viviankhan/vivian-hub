// The pure half of lib/dayMoves.js (no storage), so it can be tested in node.
const KEEP_DAYS = 3
const cutoff = () => { const d = new Date(); d.setDate(d.getDate() - KEEP_DAYS); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const prune = (m) => { const c = cutoff(); const out = {}; for (const [k, v] of Object.entries(m || {})) if (k >= c && v && typeof v === 'object') out[k] = v; return out }
// After midnight it's still the night before, until you sleep (Vivian, 2027-01-01: Wind
// down, moved to 12:23 AM, was still drawn at 10 PM). A day's moves are kept as clock
// times, so an evening task moved to the small hours means that night, not the morning
// that day began with: 12:23 AM is 24:23.
//   at: where it was moved to (min)   base: its usual start (min)
export const NIGHT_FROM = 18 * 60, NIGHT_UNTIL = 4 * 60
export const nightMins = (at, base) => Number.isFinite(at) && base != null && base >= NIGHT_FROM && at >= 0 && at < NIGHT_UNTIL ? at + 1440 : at
// Pure: which days from `remote` should replace the local copy.
export function newerDays(remote, mirror) {
  const out = []
  for (const [date, r] of Object.entries(prune(remote))) {
    const m = (mirror || {})[date]
    if (!r || typeof r.shifts !== 'object') continue
    if (!m || (r.at || 0) > (m.at || 0)) out.push(date)
  }
  return out
}

