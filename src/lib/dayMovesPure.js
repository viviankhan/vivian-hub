// The pure half of lib/dayMoves.js (no storage), so it can be tested in node.
const KEEP_DAYS = 3
const cutoff = () => { const d = new Date(); d.setDate(d.getDate() - KEEP_DAYS); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const prune = (m) => { const c = cutoff(); const out = {}; for (const [k, v] of Object.entries(m || {})) if (k >= c && v && typeof v === 'object') out[k] = v; return out }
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

