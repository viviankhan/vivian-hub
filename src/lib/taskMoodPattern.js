// Pair recorded task outcomes only with ordinary check-in scores, once per
// calendar day. This is a local summary, not a model, diagnosis or prediction.
const mean = xs => xs.reduce((sum, x) => sum + x, 0) / xs.length
const dayFormat = /^\d{4}-\d{2}-\d{2}$/
export const TASK_MOOD_LIMITS = { minDays: 5, minDifference: 0.8, differenceAfterOneDay: 0.5 }

export function taskMoodPattern(patterns, checkins, { today, now = Date.now() } = {}) {
  if (!dayFormat.test(today || '')) return null
  const byDay = new Map()
  for (const c of checkins || []) {
    const at = Date.parse(c?.ts), value = c?.moodFine ?? c?.mood
    // Event-specific answers are selected by the event; they would bias this
    // comparison. Never inspect journal text, notes, emotions, or photos.
    if (c?.retrospective || c?.about || !dayFormat.test(c?.date || '') || c.date >= today ||
        !Number.isFinite(at) || at > now || !Number.isFinite(value) || value < 1 || value > 5) continue
    if (!byDay.has(c.date)) byDay.set(c.date, new Map())
    byDay.get(c.date).set(c.id || at, value)
  }
  const averages = new Map(Array.from(byDay, ([day, scores]) => [day, mean([...scores.values()])]))
  let best = null
  // A recurring series is the unit; multiple different tasks with the same
  // title are never grouped. Sort each side's dates once and exclude ambiguity.
  for (const p of patterns || []) {
    const missed = new Set((p.markedMissedDates || []).filter(d => d < today))
    const done = new Set((p.doneDates || []).filter(d => d < today))
    for (const d of [...missed]) if (done.has(d)) { missed.delete(d); done.delete(d) }
    const paired = days => [...days].filter(d => averages.has(d)).sort()
    const ms = paired(missed), ds = paired(done)
    const n = Math.min(ms.length, ds.length)
    if (n < TASK_MOOD_LIMITS.minDays) continue
    if (best && (n < best.n || (n === best.n && ms.length + ds.length <= best.total))) continue
    const m = ms.map(d => averages.get(d)), d = ds.map(d => averages.get(d))
    const mAvg = mean(m), dAvg = mean(d), diff = dAvg - mAvg
    if (Math.abs(diff) < TASK_MOOD_LIMITS.minDifference) continue
    const high = diff > 0 ? d : m, low = diff > 0 ? m : d
    const h = mean(high), l = mean(low)
    const smallestGap = Math.min(
      (h * high.length - Math.max(...high)) / (high.length - 1) - l,
      h - (l * low.length - Math.min(...low)) / (low.length - 1),
    )
    if (smallestGap < TASK_MOOD_LIMITS.differenceAfterOneDay) continue
    // Prefer stronger coverage, not whichever looks most dramatic. Original
    // ordering is stable on equal coverage and at most one example is shown.
    best = { id:p.id, title:p.title, n, total:ms.length + ds.length,
      missed:{ mean:mAvg, dates:ms, recorded:missed.size }, done:{ mean:dAvg, dates:ds, recorded:done.size } }
  }
  return best
}
