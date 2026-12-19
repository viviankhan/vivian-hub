import { offeredWindows } from './assistantAvailability.js'

// Optical recognition is lossy. These are editable suggestions, never a
// calendar answer until the user checks the date, year and device time zone.
const MONTH = /^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?(?=\s|:)/i
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const WEEKDAY = /^(?:mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\.?[, ]+\s*/i
const ZONE = /\b(?:[ECMP][DS]T|[ECMP]T|UTC|GMT|CET|CEST|BST|JST|IST|AEDT|AEST|Eastern|Central|Mountain|Pacific)\b|(?:UTC|GMT)\s*[+-]\d/i
const pad = n => String(n).padStart(2, '0')
const dateText = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`

function inferredYear(month, day, today) {
  return [-1, 0, 1].map(delta => {
    const y = today.getFullYear() + delta
    const d = new Date(y, month - 1, day, 12)
    return { y, d }
  }).filter(x => x.d.getMonth() === month - 1 && x.d.getDate() === day)
    .sort((a, b) => Math.abs(a.d - today) - Math.abs(b.d - today))[0]?.y
}

function times(raw) {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:[-–—]|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?[.!]?$/i.exec(raw)
  if (!m) return null
  const [, h1, m1 = '00', raw1, h2, m2 = '00', raw2] = m
  let mer1 = raw1?.toUpperCase(), mer2 = raw2?.toUpperCase()
  // If both endpoints omit AM/PM, only clear 24-hour notation is accepted.
  if (!mer1 && !mer2 && +h1 < 13 && +h2 < 13 && +h1 !== 0 && +h2 !== 0) return null
  if (!mer1 && mer2) {
    mer1 = +h1 % 12 * 60 + +m1 < +h2 % 12 * 60 + +m2 ? mer2 : mer2 === 'PM' ? 'AM' : 'PM'
  }
  if (mer1 && !mer2) return null
  return `${h1}:${m1}${mer1 ? ' ' + mer1 : ''} – ${h2}:${m2}${mer2 ? ' ' + mer2 : ''}`
}

export function extractAvailabilityOptions(text, today = new Date()) {
  const raw = String(text || '').trim().slice(0, 12000)
  if (ZONE.test(raw)) return { lines:[], hasZone:true, guessedYear:false }
  const lines = [], seen = new Set()
  let guessedYear = false
  for (const rawLine of raw.split(/\r?\n/).slice(0, 100)) {
    const line = rawLine.trim().replace(/^[•*–-]\s*/, '').replace(/^\d{1,2}[.)]\s+/, '').replace(WEEKDAY, '')
      .replace(/([ap])\s*\.\s*m\s*\.?/gi, '$1m')
    let date, rest, infer = false
    const iso = /^(20\d{2}-\d{2}-\d{2})(?=\s|:)/.exec(line)
    const us = /^(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?(?=\s|:)/.exec(line)
    const month = MONTH.exec(line)
    if (iso) {
      date = iso[1]
      rest = line.slice(iso[0].length)
    } else if (us || month) {
      const m = us ? +us[1] : MONTHS.indexOf(month[1].slice(0,3).toLowerCase()) + 1
      const d = +(us || month)[2]
      const y = (us || month)[3] || inferredYear(m, d, today)
      if (!y) continue
      date = dateText(y, m, d)
      rest = line.slice((us || month)[0].length)
      infer = !(us || month)[3]
    } else continue
    const time = times(rest.replace(/^\s*(?:(?:at\b|:|–|—|,)\s*)?/i, '').trim())
    if (!time) continue
    const candidate = `${date} ${time}`
    const window = offeredWindows(candidate)?.[0]
    if (!window) continue
    const key = `${window.startMs}:${window.endMs}`
    if (seen.has(key)) continue
    lines.push(candidate)
    guessedYear ||= infer
    seen.add(key)
    if (lines.length === 20) break
  }
  return { lines, hasZone:false, guessedYear }
}
