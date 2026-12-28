// How a past day was, said afterwards (Insights asks). It never invents a time.
const clean = (v) => typeof v === 'string' ? v.trim() : ''
const DAY = /^\d{4}-\d{2}-\d{2}$/
const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const rating = (v) => Number.isInteger(v) && v >= 1 && v <= 5 ? v : null

export function makeDayReflection(day, draft, { id, now = Date.now() } = {}) {
  const note = clean(draft?.note)
  const mood = rating(draft?.mood), health = rating(draft?.health), energy = rating(draft?.energy)
  if (!DAY.test(day) || !id || (!note && mood == null && health == null && energy == null)) return null
  const approximateTime = CLOCK.test(draft?.approximateTime) ? draft.approximateTime : null
  return {
    id, date: day, recordedAt: new Date(now).toISOString(), note, mood, health, ...(energy != null ? { energy } : {}),
    timePrecision: approximateTime ? 'approximate' : 'unknown',
    ...(approximateTime ? { approximateTime } : {}),
  }
}
