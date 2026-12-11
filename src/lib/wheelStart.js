// Where the time picker's wheel opens when the task has no time yet: now,
// rounded to 5 minutes. After midnight and before 6 AM it opens on 9:00 AM
// instead, because a time set in the small hours is nearly always for the day
// ahead. On Dec 11 at 1:24 AM the wheel opened on AM, so picking 12 saved the
// Q&A lunch at midnight. tests/fridayDec11.test.mjs.
const pad = n => String(n).padStart(2, '0')
export function wheelStart(d = new Date()) {
  const total = (d.getHours() * 60 + Math.round(d.getMinutes() / 5) * 5) % (24 * 60)
  if (total < 6 * 60) return '09:00'
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}
