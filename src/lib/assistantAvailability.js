// Read-only comparison of specific offered windows. A lack of overlap in
// Bloom is not a guarantee that an outside calendar is clear.
export const isAvailabilityQuestion = text =>
  /^(?:(?:what(?:'s| is) my availability|when am i (?:free|available)|am i (?:free|available))\b)/i.test(String(text || '').trim().replaceAll('’', "'"))

export const availabilityHint = 'Paste the offered times, one per line, with a date and start and end time. For example: 2027-01-04 9:00 AM – 9:30 AM. Use your device’s time zone.'

function clock(h, m, meridiem) {
  h = Number(h); m = Number(m)
  if (m > 59 || (meridiem ? h < 1 || h > 12 : h > 23)) return null
  return (meridiem ? h % 12 + (meridiem.toLowerCase() === 'pm' ? 12 : 0) : h) * 60 + m
}

export function offeredWindows(text) {
  const lines = String(text || '').trim().split(/\n/).map(x => x.trim()).filter(Boolean)
  if (isAvailabilityQuestion(lines[0])) lines.shift()
  if (!lines.length || lines.length > 20) return null
  const windows = lines.map(line => {
    const p = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})\s*(am|pm)?\s*(?:[-–—]|to)\s*(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(line)
    if (!p || !!p[6] !== !!p[9]) return null
    const [, yy, mm, dd, sh, sm, sa, eh, em, ea] = p
    const start = clock(sh, sm, sa), end = clock(eh, em, ea)
    if (start == null || end == null || end <= start) return null
    const at = mins => new Date(+yy, +mm - 1, +dd, Math.floor(mins / 60), mins % 60)
    const a = at(start), b = at(end)
    if (a.getFullYear() !== +yy || a.getMonth() !== +mm - 1 || a.getDate() !== +dd
        || a.getHours() * 60 + a.getMinutes() !== start || b.getHours() * 60 + b.getMinutes() !== end
        || b - a !== (end - start) * 60_000) return null
    return { date: `${yy}-${mm}-${dd}`, label: line, startMs: +a, endMs: +b }
  })
  return windows.every(Boolean) ? windows : null
}

export function compareOfferedWindows(windows, busyForDay) {
  return windows.map(w => {
    const collisions = (busyForDay(w.date) || []).filter(b =>
      Number.isFinite(b.startMs) && (b.openTimer || Number.isFinite(b.endMs)) &&
      b.startMs < w.endMs && (b.openTimer || b.endMs > w.startMs))
    return { when: w.label, title: collisions.length ? 'Overlaps your schedule' : 'No overlap found in Bloom',
      text: [...new Set(collisions.map(b => b.title || 'Scheduled item'))].join(', ') }
  })
}
