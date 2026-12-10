// src/lib/doNowStore.js
// What "Do this now" keeps for the day, on this device: the step being timed
// (when it started and how long it has), and what was put aside or started
// early today. Kept per date in localStorage; a new day starts clean.
//
//   { cur: { key, startedAt, allotMs } | null, skipped: [key], early: [key] }
//
// Changes are announced with a 'bloom-donow' window event so the day's
// checklist can show the same step as now.

const KEY = (date) => `bloom_donow_${date}`
const EMPTY = () => ({ cur: null, skipped: [], early: [] })

export function loadDoNow(date) {
  try {
    const v = JSON.parse(localStorage.getItem(KEY(date)) || 'null')
    if (!v || typeof v !== 'object') return EMPTY()
    return { cur: v.cur && v.cur.key ? v.cur : null, skipped: Array.isArray(v.skipped) ? v.skipped : [], early: Array.isArray(v.early) ? v.early : [] }
  } catch { return EMPTY() }
}

export function saveDoNow(date, v) {
  try { localStorage.setItem(KEY(date), JSON.stringify(v)) } catch {}
  try { window.dispatchEvent(new CustomEvent('bloom-donow', { detail: { date } })) } catch {}
}
