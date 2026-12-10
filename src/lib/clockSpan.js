// Clock-time math for an event's start and end ("HH:MM" strings).
// An end time earlier than the start means the event runs past midnight
// into the next day (11:00 PM – 12:10 AM is 70 minutes), so nothing here
// clamps at 11:59 PM.

const toMins = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''))
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
const toHHMM = (mins) => {
  const t = ((Math.round(mins) % 1440) + 1440) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

// The clock time `mins` minutes after `time`, wrapping past midnight.
export function addClockMinutes(time, mins) {
  const s = toMins(time)
  if (s == null) return ''
  return toHHMM(s + (Number(mins) || 0))
}

// Minutes from start to end. An end before the start is read as the next day.
// null when either is missing, or when they are the same time.
export function spanMinutes(start, end) {
  const s = toMins(start), e = toMins(end)
  if (s == null || e == null) return null
  const d = ((e - s) % 1440 + 1440) % 1440
  return d > 0 ? d : null
}

// Minutes from start to end on the same day only; null unless end is later.
export function sameDayMinutes(start, end) {
  const s = toMins(start), e = toMins(end)
  if (s == null || e == null) return null
  return e > s ? e - s : null
}

// True when the event goes past midnight.
export function endsNextDay(start, end) {
  const s = toMins(start), e = toMins(end)
  return s != null && e != null && e < s
}
