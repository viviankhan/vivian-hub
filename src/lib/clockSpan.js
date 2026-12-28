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

// The start of something this long that ends at `end`, and whether that is
// before midnight, so on the day before.
export function startBefore(end, mins) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(end || ''))
  if (!m || !(mins > 0)) return null
  const at = +m[1] * 60 + +m[2] - mins, wrapped = ((at % 1440) + 1440) % 1440
  return { time: `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`, dayBefore: at < 0 }
}
export function dayBefore(date) {
  const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// How long a task you started really took, from its start on the day to when you
// finished it (both in minutes since midnight). null leaves its length as it was:
// finished before its start, or so long after its planned end that it was more
// likely left running than still being done.
export function spentMinutes(start, end, planned = 0) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null
  const mins = Math.max(1, Math.round(end - start)), dur = planned > 0 ? planned : 0
  return mins > (dur || 120) + Math.max(60, dur) ? null : mins
}
