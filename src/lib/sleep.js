// src/lib/sleep.js
// ─────────────────────────────────────────────────────────────
// When you went to bed and when you got up, worked out from the times Bloom
// has evidence you were awake.
//
// A web app can't see the phone's screen, so "the phone is on" comes from
// three places, each a moment (or a stretch) you were certainly awake:
//
//   • phone  — a Shortcuts automation opened Bloom's signal link: an app was
//              opened, the alarm was stopped, Sleep was turned on, the charger
//              went in (place_events rows of kind 'signal', see place-hook).
//   • bloom  — Bloom itself was open and being touched (lib/presence.js).
//   • move   — the phone reported itself somewhere new (a location check-in
//              that isn't where the last one was).
//
// A night is the long quiet gap between those marks. Its start is the LAST
// sign you were awake and its end the FIRST sign you were up again, so the
// bedtime here is never later than the real one and can be earlier (you can be
// awake with the phone face down). That one-sidedness is why "up late" is
// trustworthy: it needs a mark that late.
//
// Pure: no storage, no clock beyond the `now` handed in. tests/sleep.test.mjs.
// ─────────────────────────────────────────────────────────────

const HOUR = 3600000
const MIN = 60000

// Signals a Shortcuts automation can send (place-hook ?s=…). All of them are
// moments you were awake — even "asleep", which is you turning Sleep on.
// 'drain' comes from the location app's battery readings, not a Shortcut (lib/phoneSigns.js).
export const PHONE_SIGNALS = ['active', 'awake', 'asleep', 'plug', 'unplug', 'open', 'close', 'drain']

export function dayKeyOf(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
// Local clock time on a named day; hours past 24 roll into the next day, and
// the Date arithmetic keeps it on the right wall-clock hour over a DST change.
export function atHour(key, hours) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d, 0, Math.round(hours * 60), 0, 0).getTime()
}
export function shiftDay(key, n) {
  const [y, m, d] = key.split('-').map(Number)
  return dayKeyOf(new Date(y, m - 1, d + n).getTime())
}

const R = 6371000, rad = (x) => (x * Math.PI) / 180
function meters(a, b) {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}
// A check-in this far from the one before it means the phone travelled. One
// from the same spot is just the phone reporting in from the nightstand.
const MOVED_M = 150

// Everything that shows you awake, as [{ s, e, src }] sorted and joined.
//   visits: [[startMs, endMs]]                  (presence.getVisits())
//   events: place_events rows { kind, task_id, lat, lng, at }
export function buildMarks({ visits = [], events = [], sessions = [] } = {}) {
  const raw = []
  // An app in use (lib/usage.js): awake for the whole of it.
  for (const x of sessions || []) if (Number.isFinite(x.s) && Number.isFinite(x.e) && x.e >= x.s) raw.push({ s: x.s, e: x.e, src: 'phone' })
  for (const v of visits || []) {
    if (Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1]) && v[1] >= v[0]) raw.push({ s: v[0], e: v[1], src: 'bloom' })
  }
  let lastPing = null
  const rows = (events || []).map(ev => ({ ...ev, t: Date.parse(ev.at) })).filter(ev => Number.isFinite(ev.t)).sort((a, b) => a.t - b.t)
  for (const ev of rows) {
    if (ev.kind === 'signal') { raw.push({ s: ev.t, e: ev.t, src: 'phone', signal: String(ev.task_id || '') }); continue }
    if (ev.kind === 'arrive' || ev.kind === 'leave') { raw.push({ s: ev.t, e: ev.t, src: 'move' }); continue }
    if (ev.kind === 'ping' && Number.isFinite(ev.lat) && Number.isFinite(ev.lng)) {
      if (lastPing && meters(lastPing, ev) > MOVED_M) raw.push({ s: ev.t, e: ev.t, src: 'move' })
      lastPing = ev
    }
  }
  raw.sort((a, b) => a.s - b.s)
  const out = []
  for (const m of raw) {
    const last = out[out.length - 1]
    if (last && m.s <= last.e + MIN) {
      if (m.e >= last.e) { last.e = m.e; last.endSrc = m.src; if (m.signal) last.endSignal = m.signal }
    } else out.push({ s: m.s, e: m.e, src: m.src, endSrc: m.src, signal: m.signal || '', endSignal: m.signal || '' })
  }
  return out
}

const MIN_GAP = 3 * HOUR          // shorter than this isn't a night
const MAX_GAP = 16 * HOUR         // longer than this is missing data, not sleep
const MIN_CORE = 2 * HOUR         // how much of it has to fall in the night

// The night that began on the evening of `key`.
//   → { date, bedMs, wakeMs, sleepMins, bedSrc, wakeSrc, open, noSleep }
// bedMs null = no sign of you that evening (nothing to say about bedtime);
// wakeMs null = not up yet, or nothing seen since. noSleep = marks straight
// through the night with no gap long enough to be one.
// Null when there is nothing at all to go on.
export function findNight(marks, key, now = Date.now()) {
  const coreA = atHour(key, 21), coreB = atHour(key, 35)        // 9pm → 11am
  const earliestBed = atHour(key, 19), latestWake = atHour(key, 41)   // 7pm → 5pm
  if (now < coreA) return null
  const list = (marks || []).filter(m => m.e >= earliestBed - MAX_GAP && m.s <= latestWake)
  if (!list.length) return null
  const gaps = []
  for (let i = 0; i < list.length; i++) {
    const a = list[i].e
    const next = list[i + 1]
    const b = next ? next.s : now
    if (b > a) gaps.push({ a, b, open: !next, from: list[i], to: next || null })
  }
  let best = null
  for (const g of gaps) {
    const len = g.b - g.a
    const core = Math.max(0, Math.min(g.b, coreB) - Math.max(g.a, coreA))
    if (len < MIN_GAP || core < MIN_CORE) continue
    if (!best || core > best.core) best = { ...g, len, core }
  }
  if (!best) {
    // Awake right through: marks inside the night and no gap to sleep in.
    const inNight = list.filter(m => m.e >= coreA && m.s <= Math.min(coreB, now))
    if (inNight.length && now >= atHour(key, 30)) {
      return { date: key, bedMs: null, wakeMs: null, sleepMins: 0, bedSrc: '', wakeSrc: '', open: false, noSleep: true, lastSeenMs: inNight[inNight.length - 1].e }
    }
    return null
  }
  const bedKnown = best.a >= earliestBed && best.len <= MAX_GAP
  const wakeKnown = !best.open && best.b <= latestWake
  if (!bedKnown && !wakeKnown) return null
  return {
    date: key,
    bedMs: bedKnown ? best.a : null,
    wakeMs: wakeKnown ? best.b : null,
    sleepMins: bedKnown && wakeKnown ? Math.round((best.b - best.a) / MIN) : null,
    bedSrc: bedKnown ? best.from.endSrc : '',
    wakeSrc: wakeKnown && best.to ? best.to.src : '',
    open: best.open,
    noSleep: false,
  }
}

// The last `n` nights, oldest first, ending with last night (the one that
// began yesterday evening). Nights with nothing to go on are left out.
export function recentNights(marks, n = 14, now = Date.now()) {
  const out = []
  const today = dayKeyOf(now)
  for (let i = n; i >= 1; i--) {
    const night = findNight(marks, shiftDay(today, -i), now)
    if (night) out.push(night)
  }
  return out
}

// Minutes past the midnight that ends the night's evening: 1:30am → 90,
// ── Your own word for a night ──────────────────────────────────
// Bloom only sees a bedtime when something showed you awake; a night spent
// off the phone, or on it but not in Bloom, reads earlier than it was. A fix
// is what you say happened:  { bed: 'HH:MM', wake: 'HH:MM' | '' }  for the
// night that began on the evening of `date`. A bed time from noon on is that
// evening; before noon is the small hours after it. With a fix the times are
// exact, not "at least".
const clockMins = (hhmm) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '')); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null }
export function fixedNight(date, fix, seen = null) {
  const bed = clockMins(fix?.bed), wake = clockMins(fix?.wake)
  if (bed == null && wake == null) return seen
  const midnight = atHour(date, 24)
  const bedMs = bed != null ? midnight + (bed >= 720 ? bed - 1440 : bed) * MIN : (seen?.bedMs ?? null)
  let wakeMs = wake != null ? midnight + wake * MIN : (seen?.wakeMs ?? null)
  if (wakeMs != null && bedMs != null && wakeMs <= bedMs) wakeMs = wake != null ? wakeMs + 24 * HOUR : null
  return {
    date, bedMs, wakeMs,
    sleepMins: bedMs != null && wakeMs != null ? Math.round((wakeMs - bedMs) / MIN) : null,
    bedSrc: bed != null ? 'you' : (seen?.bedSrc || ''), wakeSrc: wake != null ? 'you' : (seen?.wakeSrc || ''),
    open: false, noSleep: false, said: true,
  }
}
// Nights with your fixes laid over them (and added where Bloom saw nothing).
export function withNightFixes(nights, fixes = {}, { from = '', to = '' } = {}) {
  const by = new Map((nights || []).map(n => [n.date, n]))
  for (const [date, fix] of Object.entries(fixes || {})) {
    if ((from && date < from) || (to && date > to)) continue
    const n = fixedNight(date, fix, by.get(date) || null)
    if (n) by.set(date, n)
  }
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date))
}
export const clockOf = (ms) => { if (!Number.isFinite(ms)) return ''; const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }


// 11:30pm → -30. The one number a bedtime is compared in.
export function bedOffsetMins(night) {
  if (!night || !Number.isFinite(night.bedMs)) return null
  return Math.round((night.bedMs - atHour(night.date, 24)) / MIN)
}
export function clockOffsetMins(hhmm) {
  const [h, m] = String(hhmm || '').split(':').map(Number)
  const mins = (Number.isFinite(h) ? h : 1) * 60 + (Number.isFinite(m) ? m : 0)
  return mins >= 12 * 60 ? mins - 1440 : mins
}
// Was this a late one? A bedtime past the line, or no sleep at all.
export function isLateNight(night, lateAfter = '01:30') {
  if (!night) return false
  if (night.noSleep) return true
  const off = bedOffsetMins(night)
  return off != null && off >= clockOffsetMins(lateAfter)
}
// Your usual bedtime, as an offset from midnight: the median of the nights
// Bloom has a bedtime for. Null under three nights.
export function usualBedOffset(nights) {
  const xs = (nights || []).map(bedOffsetMins).filter(x => x != null).sort((a, b) => a - b)
  if (xs.length < 3) return null
  const mid = Math.floor(xs.length / 2)
  return xs.length % 2 ? xs[mid] : Math.round((xs[mid - 1] + xs[mid]) / 2)
}
// How many late nights in a row end with the newest one in `nights`. A night
// Bloom has nothing for breaks the run only if its date is missing entirely.
export function lateStreak(nights, lateAfter = '01:30') {
  const list = [...(nights || [])].sort((a, b) => a.date.localeCompare(b.date))
  let n = 0, expect = null
  for (let i = list.length - 1; i >= 0; i--) {
    const night = list[i]
    if (expect && night.date !== expect) break
    if (!isLateNight(night, lateAfter)) break
    n++
    expect = shiftDay(night.date, -1)
  }
  return n
}

export function fmtClock(ms) {
  try { return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) } catch { return '' }
}
export function fmtOffset(off) {
  if (off == null) return ''
  const m = ((off % 1440) + 1440) % 1440
  return fmtClock(new Date(2000, 0, 1, Math.floor(m / 60), m % 60).getTime())
}
const SRC_WORDS = { phone: 'your phone', bloom: 'Bloom', move: 'a location check-in' }
export function srcWord(src) { return src === 'you' ? 'you' : (SRC_WORDS[src] || 'Bloom') }

// Did you just get up? True when the visit you're in now began after a quiet
// gap that looks like a night, in the morning window.
//   → { wokeMs, src } | null
export function justWoke(marks, now = Date.now(), { fromHour = 3.5, toHour = 14 } = {}) {
  const today = dayKeyOf(now)
  if (now < atHour(today, fromHour) || now > atHour(today, toHour)) return null
  const night = findNight(marks, shiftDay(today, -1), now)
  if (!night || night.noSleep || !Number.isFinite(night.wakeMs)) return null
  if (dayKeyOf(night.wakeMs) !== today) return null
  return { wokeMs: night.wakeMs, src: night.wakeSrc, night }
}

// Goodnight is a user action, not evidence of sleeping. Only explicit
// bed/wake entries are shown here; phone inactivity cannot provide them.
// `seen` is the night the sidebar draws (dayLanes.js sleepSpans): when the phone
// was put down and picked up. It is said as that, not as something you logged.
export function sleepBandRecord(nightDate, nights = [], badges = {}, seen = null) {
  const night = nights.find(n => n.date === nightDate)
  const time = ms => new Date(ms).toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' })
  const recorded = []
  if (night?.bedSrc === 'you' && Number.isFinite(night.bedMs)) recorded.push(`Bedtime logged ${time(night.bedMs)}`)
  if (night?.wakeSrc === 'you' && Number.isFinite(night.wakeMs)) recorded.push(`Wake-up logged ${time(night.wakeMs)}`)
  if (recorded.length) return recorded.join(' · ')
  if (seen) return `Phone down ${time(seen.fullS)} – ${time(seen.fullE)}`
  const at = badges[nightDate]?.at
  return Number.isFinite(at) ? `Goodnight saved ${time(at)} · no sleep times logged` : 'No sleep times logged'
}

// Where the Sleep band sits once the night has something recorded. Vivian
// (bug doc): "I did the sleep prompts but the night block didn't adjust
// appropriately to reflect that". The band starts at the bedtime you logged,
// or else when you saved Goodnight, and ends at the wake-up you logged, or
// else where it was planned to end. In between comes when the phone was put down
// and picked up (`seen`), the same night the sidebar draws, so the two line up
// (Dec 27: "it's supposed to line up with my sleep"). Nothing recorded: null, the plan stands.
//   band: { start, end } in minutes from the midnight that starts the day shown
//   nightDate: the evening the night began (YYYY-MM-DD)
//   dayStartMs: that midnight, in ms
// → { start, end } or null
export function sleepBandWindow(band, nightDate, nights = [], badges = {}, dayStartMs, seen = null) {
  if (!band || !Number.isFinite(band.start) || !Number.isFinite(band.end) || !Number.isFinite(dayStartMs)) return null
  const night = (nights || []).find(n => n && n.date === nightDate)
  const bedMs = night?.bedSrc === 'you' && Number.isFinite(night.bedMs) ? night.bedMs
    : seen ? seen.fullS
    : Number.isFinite(badges?.[nightDate]?.at) ? badges[nightDate].at : null
  const wakeMs = night?.wakeSrc === 'you' && Number.isFinite(night.wakeMs) ? night.wakeMs : seen ? seen.fullE : null
  const toMins = ms => Math.round((ms - dayStartMs) / MIN)
  const WINDOW = 6 * 60   // a time this far from the plan belongs to another night
  let { start, end } = band
  let moved = false
  if (bedMs != null) {
    const bed = toMins(bedMs)
    // The part of the night after midnight starts at bedtime only if that was
    // after midnight too.
    const usable = band.start >= 720 ? Math.abs(bed - band.start) <= WINDOW : bed >= 0 && Math.abs(bed - band.start) <= WINDOW
    if (usable && bed < end) { start = bed; moved = true }
  }
  if (wakeMs != null) {
    const wake = toMins(wakeMs)
    if (Math.abs(wake - band.end) <= WINDOW && wake > start) { end = wake; moved = true }
  }
  return moved && end > start ? { start, end } : null
}
