// Read-only memory cues and date-only reflections. Observations never turn
// into events, and a reflection never invents a mood or health timestamp.
const clean = (v) => typeof v === 'string' ? v.trim() : ''
const instant = (value) => typeof value === 'number' ? value : Date.parse(value)
const DAY = /^\d{4}-\d{2}-\d{2}$/
const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const rating = (v) => Number.isInteger(v) && v >= 1 && v <= 5 ? v : null

export function recallCues(day, { sessions = [], plays = [], stops = [], log = [], now = Date.now() } = {}) {
  if (!DAY.test(day)) return []
  const start = new Date(day + 'T00:00:00')
  const end = new Date(start); end.setDate(end.getDate() + 1)
  const inDay = (v) => Number.isFinite(v) && v >= +start && v < +end && v <= now
  const rows = []
  for (const t of log) if (t?.date === day && t.storageKey && t.tag !== 'deleted') {
    rows.push({ source: 'Task check-off', time: instant(t.ts), text: clean(t.label) })
  }
  // A phone signal is not proof of sustained app use, a call, or the reason
  // the app was opened. Show its recorded time, never its inferred duration.
  for (const a of sessions) if (clean(a?.app) && !/^Bloom$/i.test(a.app)) {
    rows.push({ source: 'App signal', time: a.s, text: clean(a.app) })
  }
  for (const p of plays) if (p) {
    rows.push({ source: 'Music history', time: p.at, text: [clean(p.track), clean(p.artist)].filter(Boolean).join(' · ') })
  }
  // Existing named place matches are estimates, never precise arrivals or
  // proof of an activity. Skip unnamed pings, inferred routes and coordinates.
  for (const s of stops) if (s?.key && !s.trip) {
    rows.push({ source: 'Place estimate', time: s.start, text: clean(s.name).split(',')[0].trim() })
  }
  const seen = new Set()
  return rows.filter(({ time, text, source }) => {
    if (!inDay(time) || !text) return false
    const key = `${source}/${Math.floor(time / 60000)}/${text}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).sort((a, b) => b.time - a.time).slice(0, 40)
}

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
