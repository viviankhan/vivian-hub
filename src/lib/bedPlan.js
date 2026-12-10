// src/lib/bedPlan.js
// ─────────────────────────────────────────────────────────────
// Why tonight's bedtime is when it is, from tomorrow's schedule and from your
// own mornings, step by step, so the sheet can show the working:
//
//   Coffee with Jillian at 9:00 AM
//   leave by 8:35   (the task says leave 25 min early)
//   up by 7:45      (you leave about 50 min after waking: 9 mornings)
//   bed by 11:15 PM (8½ hours before that)
//
// and what overlaps on tomorrow's schedule, so Bloom can ask what to do.
//
// Everything is read, never guessed: a step Bloom has nothing for is left out
// and said to be left out (`unknown`).
//
//   mornings({ nights, stops })            → { ready, travel } (each { mins, n } or null)
//   bedPlan({ date, morning, mornings, wake }) → plan or null
//   overlaps(rows)                         → [{ a, b, s, e }]
//
// Pure: tests/bedPlan.test.mjs.
// ─────────────────────────────────────────────────────────────
import { atHour } from './sleep.js'
import { SLEEP_BEFORE_WAKE_MIN } from './goodnight.js'

const MIN = 60000
// At least this many mornings before a habit is used.
export const MORNINGS_NEEDED = 3
const WAKE_WORD = /\b(wake|waking|get up|getting up|alarm|rise)\b/i
const SLEEP_WORD = /^(sleep|bedtime|lights out|go to bed|bed)$/i

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN
}

// Your mornings, from Bloom's records: how long after waking you leave where
// you slept, and how long it then takes to get to the next place you stay at.
//   nights: lib/sleep.js nights ({ wakeMs }); stops: checkinStops() ({ name, start, end })
// A morning counts when the place you woke at is known and you left it within
// four hours; a trip counts when you then stayed somewhere for 10+ minutes
// within two hours.
export function mornings({ nights = [], stops = [] } = {}) {
  const ready = [], travel = []
  const sorted = [...(stops || [])].filter(s => Number.isFinite(s.start)).sort((a, b) => a.start - b.start)
  for (const n of nights || []) {
    const w = n && n.wakeMs
    if (!Number.isFinite(w)) continue
    const home = sorted.find(s => s.start <= w + 15 * MIN && (s.end == null || s.end > w))
    if (!home || !Number.isFinite(home.end)) continue
    const r = (home.end - w) / MIN
    if (r < 5 || r > 240) continue
    ready.push(r)
    const next = sorted.find(s => s.start >= home.end && s !== home && s.name !== home.name && Number.isFinite(s.end) && s.end - s.start >= 10 * MIN)
    const t = next ? (next.start - home.end) / MIN : NaN
    if (t >= 1 && t <= 120) travel.push(t)
  }
  const habit = (xs) => xs.length >= MORNINGS_NEEDED ? { mins: Math.round(median(xs) / 5) * 5 || 5, n: xs.length } : null
  return { ready: habit(ready), travel: habit(travel) }
}

const isSleep = (t) => String(t.cat || '').toLowerCase() === 'sleep' || SLEEP_WORD.test(String(t.title || '').trim())
const real = (t) => t && Number.isFinite(t.startMs) && !t.block && !isSleep(t)

// Tonight's plan for the night that ends `date` (tomorrow is the day after).
//   morning: tomorrow's scheduled rows (scheduledOn), each { title, startMs,
//            endMs, place?, prepMin?, block?, cat? }
//   mornings: mornings() output; wake: the wake-up typed in settings, 'HH:MM'
// → { first, wake?, leaveMs?, wakeMs, bedMs, steps: [{ at, text, why }], unknown: [] }
//   or null when there is nothing tomorrow morning to plan around.
export function bedPlan({ date, morning = [], mornings: m = {}, wake = '', sleepMins = SLEEP_BEFORE_WAKE_MIN } = {}) {
  if (!date) return null
  const from = atHour(date, 28), to = atHour(date, 39)        // 4 AM to 3 PM tomorrow
  const am = (morning || []).filter(t => t && Number.isFinite(t.startMs) && t.startMs >= from && t.startMs < to).sort((a, b) => a.startMs - b.startMs)
  const steps = [], unknown = []
  const wakeRow = am.find(t => WAKE_WORD.test(String(t.title || '')))
  const first = am.find(t => real(t) && !WAKE_WORD.test(String(t.title || '')))
  let wakeMs = null
  if (wakeRow) {
    wakeMs = wakeRow.startMs
    if (first) steps.push({ at: first.startMs, text: first.title, why: 'first thing tomorrow' })
    steps.push({ at: wakeMs, text: 'up', why: `“${wakeRow.title}” is on your schedule` })
  } else if (first) {
    steps.push({ at: first.startMs, text: first.title, why: 'first thing tomorrow' })
    const away = !!first.place || Number.isFinite(first.prepMin)
    let leaveMs = null
    if (Number.isFinite(first.prepMin) && first.prepMin > 0) {
      leaveMs = first.startMs - first.prepMin * MIN
      steps.push({ at: leaveMs, text: 'leave', why: `the task says leave ${first.prepMin} min early` })
    } else if (first.place && m.travel) {
      leaveMs = first.startMs - m.travel.mins * MIN
      steps.push({ at: leaveMs, text: 'leave', why: `getting somewhere in the morning takes you about ${m.travel.mins} min (${m.travel.n} mornings)` })
    } else if (first.place) {
      leaveMs = first.startMs
      unknown.push('travel')
    }
    if (away) {
      if (m.ready) {
        wakeMs = leaveMs - m.ready.mins * MIN
        steps.push({ at: wakeMs, text: 'up', why: `you leave about ${m.ready.mins} min after waking (${m.ready.n} mornings)` })
      } else {
        wakeMs = leaveMs
        unknown.push('ready')
      }
    } else {
      wakeMs = first.startMs
      if (m.ready) {
        wakeMs = first.startMs - m.ready.mins * MIN
        steps.push({ at: wakeMs, text: 'up', why: `you're usually ready about ${m.ready.mins} min after waking (${m.ready.n} mornings)` })
      } else unknown.push('ready')
    }
  }
  // The wake-up typed in settings stands in when it is earlier, or when there's nothing else.
  const typed = /^\d{1,2}:\d{2}$/.test(String(wake || '')) ? (() => { const [h, mi] = String(wake).split(':').map(Number); return atHour(date, 24 + h + mi / 60) })() : null
  if (!wakeRow && typed != null && (wakeMs == null || typed < wakeMs)) {
    wakeMs = typed
    steps.push({ at: typed, text: 'up', why: 'your wake-up time in settings' })
  }
  if (wakeMs == null) return null
  const bedMs = wakeMs - sleepMins * MIN
  const hours = sleepMins % 60 === 30 ? `${Math.floor(sleepMins / 60)}½` : String(Math.round(sleepMins / 6) / 10)
  steps.push({ at: bedMs, text: 'bed', why: `${hours} hours of sleep before that` })
  const keep = steps.filter(s => s.text !== 'up' || s.at === wakeMs)
  return { first: first || null, wakeMs, bedMs, steps: keep, unknown }
}

// What overlaps on a day's schedule: pairs of timed things that share time.
// Time blocks hold other tasks on purpose, and sleep is sleep: neither counts.
// Done things are over. → [{ a, b, s, e }] in order, at most `max`.
export function overlaps(rows = [], { max = 4 } = {}) {
  const list = (rows || []).filter(t => real(t) && !t.done && Number.isFinite(t.endMs) && t.endMs > t.startMs).sort((x, y) => x.startMs - y.startMs || x.endMs - y.endMs)
  const out = []
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length && list[j].startMs < list[i].endMs; j++) {
      out.push({ a: list[i], b: list[j], s: list[j].startMs, e: Math.min(list[i].endMs, list[j].endMs) })
    }
  }
  return out.slice(0, max)
}
