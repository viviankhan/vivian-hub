// src/lib/tonight.js
// ─────────────────────────────────────────────────────────────
// What is left tonight before bed, and how long it takes: the night routine
// not yet done (shower, meds, clothes, face, teeth) and tasks still planned
// for tonight (MCAT study). Used by the "you're on Claude" reminder
// (lib/nightWatch.js), which comes when that time runs short.
//
// Vivian (2026-12-10): "hey, you're on Claude and you haven't taken your
// shower yet, you gotta go to bed by this time… take your shower, and then you
// got like 20 minutes to work on this. And if it doesn't work, it just waits
// till tomorrow."
//
//   careLengths({ history, set }) → { [id]: { mins, from: 'set'|'learned'|'guess', n } }
//     history: past timed tasks [{ title, startMs, endMs, done }]
//     set: { [id]: minutes } typed in settings
//   tonightLeft({ now, bedMs, rows, items, record, lengths, medsDone }) → { care, tasks, needMins, freeMins, startMs }
//
// Pure: tests/tonight.test.mjs.
// ─────────────────────────────────────────────────────────────
import { CARE_ITEMS } from './careRoutine.js'

const MIN = 60000
// Starting guesses, in minutes, until you set one or Bloom has 3 to learn from.
export const CARE_MINS = { dinner: 30, workout: 45, shower: 20, meds: 2, clothes: 5, face: 5, teeth: 5 }
export const LEARN_NEEDED = 3
// The routine that is done before bed (dinner and a workout are earlier in the evening).
export const BEDTIME_CARE = ['shower', 'meds', 'clothes', 'face', 'teeth']
// What each is called in a list of things to do.
export const CARE_TODO = { dinner: 'Dinner', workout: 'Workout', shower: 'Shower', meds: 'Meds', clothes: 'Set out clothes', face: 'Wash face', teeth: 'Brush teeth' }
// The reminder comes this long before the time runs out, because the DNS log
// is read every 15 minutes.
export const NOTICE_LEAD_MIN = 15
// And never more than this long before bed.
export const EARLIEST_HOURS = 6
// How far back from bed counts as this evening, for a ticked routine task.
const EVENING_MS = 8 * 3600000

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 }
// Done by you: a task Bloom ticks by the clock (inside a block, auto-complete) is `assumed`, and isn't.
const isDone = (t) => !!(t && t.done && !t.assumed)
const SLEEPISH = /\b(sleep|bed ?time|go to bed|wake ?up)\b/i

export function careLengths({ history = [], set = {} } = {}) {
  const out = {}
  for (const item of CARE_ITEMS) {
    const typed = Number(set?.[item.id])
    if (Number.isFinite(typed) && typed > 0) { out[item.id] = { mins: Math.round(typed), from: 'set', n: 0 }; continue }
    const seen = item.match
      ? history.filter(t => isDone(t) && item.match.test(String(t.title || '')) && Number.isFinite(t.startMs) && Number.isFinite(t.endMs))
        .map(t => (t.endMs - t.startMs) / MIN).filter(m => m >= 1 && m <= 180)
      : []
    if (seen.length >= LEARN_NEEDED) out[item.id] = { mins: Math.max(1, Math.round(median(seen))), from: 'learned', n: seen.length }
    else out[item.id] = { mins: CARE_MINS[item.id] || 10, from: 'guess', n: 0 }
  }
  return out
}

// rows: tonight's timed tasks (this evening's and after midnight's), as
// scheduledOn gives them. items: the routine ids you track. record: that
// night's routine answers { [id]: { done } }.
// medsDone: from the dose check (true: tonight's doses are answered; false: one is open; null: none scheduled).
export function tonightLeft({ now, bedMs, rows = [], items = BEDTIME_CARE, record = {}, lengths = {}, medsDone = null } = {}) {
  const tonight = (t) => Number.isFinite(t.startMs) && t.startMs >= bedMs - EVENING_MS && t.startMs < bedMs
  const careOf = (title) => CARE_ITEMS.find(i => i.match && i.match.test(String(title || '')))
  const tracked = (title) => { const c = careOf(title); return c && items.includes(c.id) ? c : null }
  const care = [], doneByRow = new Set()
  for (const id of BEDTIME_CARE) {
    if (!items.includes(id) || record?.[id]?.done) continue
    // A dose confirmed in the dose check is meds taken; no second question needed.
    if (id === 'meds' && medsDone === true) continue
    // A "Shower" task on the timeline ticked this evening counts as done (a morning one doesn't).
    const item = CARE_ITEMS.find(i => i.id === id)
    // That shower is the one done: another "Shower" still scheduled tonight is a task of its own.
    if (item?.match && rows.some(t => isDone(t) && tonight(t) && item.match.test(String(t.title || '')))) { doneByRow.add(id); continue }
    // A "Shower" task scheduled tonight is the same shower: its own length stands.
    const planned = item?.match ? rows.find(t => t && !isDone(t) && tonight(t) && Number.isFinite(t.endMs) && item.match.test(String(t.title || ''))) : null
    const mins = planned ? Math.round((planned.endMs - planned.startMs) / MIN) : (lengths[id]?.mins ?? CARE_MINS[id])
    care.push({ id, title: CARE_TODO[id], mins, ...(planned ? { row: planned } : {}) })
  }
  const accounted = (t) => {
    const c = tracked(t.title)
    if (!c || !BEDTIME_CARE.includes(c.id)) return false
    const r = care.find(x => x.id === c.id)
    return r ? r.row === t : !doneByRow.has(c.id)
  }
  const tasks = []
  for (const t of rows) {
    if (!t || isDone(t) || t.block || !Number.isFinite(t.startMs) || !Number.isFinite(t.endMs)) continue
    // A routine task counted above (or ticked in the routine) isn't counted twice;
    // anything else, a second shower or a Dinner the bedtime routine doesn't cover, is a task.
    if (accounted(t) || SLEEPISH.test(String(t.title || '')) || String(t.cat || '').toLowerCase() === 'sleep') continue
    if (t.startMs >= bedMs || t.endMs <= now) continue
    // What is left of it, even past bedtime: the overrun shows in freeMins.
    const mins = Math.round((t.endMs - Math.max(t.startMs, now)) / MIN)
    if (mins > 0) tasks.push({ id: t.id, title: t.title, mins, row: t, ...(t.endMs > bedMs ? { pastBed: Math.round((t.endMs - bedMs) / MIN) } : {}) })
  }
  tasks.sort((a, b) => a.row.startMs - b.row.startMs)
  const careMins = care.reduce((n, x) => n + x.mins, 0)
  const needMins = careMins + tasks.reduce((n, x) => n + x.mins, 0)
  const freeMins = Math.round((bedMs - now) / MIN) - needMins
  const startMs = Math.max(bedMs - (needMins + NOTICE_LEAD_MIN) * MIN, bedMs - EARLIEST_HOURS * 3600000)
  return { care, tasks, careMins, needMins, freeMins, startMs }
}

// "Shower and MCAT study" / "Shower, Teeth and MCAT study".
export const listWords = (xs) => (xs.length <= 2 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
// "20 min" / "1h" / "1h 15m"
export const minsWords = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`)
