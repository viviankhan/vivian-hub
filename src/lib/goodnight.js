// src/lib/goodnight.js
// ─────────────────────────────────────────────────────────────
// Goodnight: eight and a half hours before the time you wake, Bloom asks to go
// to sleep. Say yes and it looks back over the day with you, says something kind that is true of it, and then says goodnight
// with a coin: one symbol that stands for the day, kept on the calendar as
// that day's badge.
//
//   when     — sleepClock, goodnightDue / upcomingGoodnights, from the waking time you set
//   what     — dayRecap: a few lines of what happened, the lift, and the coin
//
// Everything said is built from what was recorded that day. Nothing is
// invented: a day with nothing ticked is not told it was productive.
//
// Pure: no storage, no clock beyond the `now` handed in. tests/goodnight.test.mjs.
// ─────────────────────────────────────────────────────────────

import { atHour, shiftDay, dayKeyOf, clockOffsetMins } from './sleep.js'

const MIN = 60000
export const GOODNIGHT_LEAD_MIN = 5
// Bloom asks to go to sleep this long before the time you wake: 8 hours 30 minutes.
export const SLEEP_BEFORE_WAKE_MIN = 510
// The clock time that long before a waking time: '07:30' → '23:00'. '' when no waking time is set.
export function sleepClock(wake) {
  if (!/^\d{1,2}:\d{2}$/.test(String(wake || ''))) return ''
  const [h, m] = String(wake).split(':').map(Number)
  if (h > 23 || m > 59) return ''
  const t = (((h * 60 + m - SLEEP_BEFORE_WAKE_MIN) % 1440) + 1440) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
// Open Bloom up to this long after bedtime and the goodnight is still there.
export const GOODNIGHT_OPEN_MIN = 180
// No bedtime until you set one: Bloom doesn't guess when you go to bed.
const HHMM = /^\d{1,2}:\d{2}$/

// The bedtime that ends the day `date`. A time from noon on is that evening;
// before noon it is the small hours after it (00:30 ends the day before).
export function bedMsFor(date, bedtime) {
  // By the wall clock, not by minutes added to midnight, so it stays at the time
  // you set on the nights the clocks change.
  return atHour(date, 24 + clockOffsetMins(bedtime) / 60)
}

// When Bloom asks to go to sleep on the night that ends `date`. Read from
// Bloom's schedule, in this order:
//   1. a sleep period tonight: something in the Sleep category, or titled just
//      Sleep / Bedtime / Lights out, starting between 6 PM and 6 AM. Asked when it starts.
//   2. tomorrow morning's wake-up: something called wake up / get up / alarm,
//      else the first timed thing of the morning (4 AM to 3 PM). Asked 8½ hours before.
//   3. the time typed in settings (`wake`, 'HH:MM'), when the schedule has
//      neither, or when it is earlier than the morning's first thing.
// null when there is none of these: Bloom doesn't guess.
//   tonight, morning — schedule rows for `date` and the day after: [{ title, cat, catName, startMs, block }]
// A title that is only a bedtime label ("Sleep", "Bedtime", "Lights out"), not one that
// merely has the word in it ("Buy a bed", "Sleep lecture").
const SLEEP_LABEL = /^\s*(sleep|bed|bedtime|lights out|go to (sleep|bed)|wind down)\s*$/i, WAKE_WORD = /\b(wake|wake-?up|get up|alarm)\b/i
export function sleepAskMs({ date, tonight = [], morning = [], wake = '' } = {}) {
  const eve = atHour(date, 18), dawn = atHour(date, 30), timed = (t) => t && Number.isFinite(t.startMs)
  const isSleep = (t) => String(t.cat || '').toLowerCase() === 'sleep' || /^sleep$/i.test(String(t.catName || '').trim()) || SLEEP_LABEL.test(String(t.title || ''))
  const period = [...tonight, ...morning].filter(t => timed(t) && t.startMs >= eve && t.startMs < dawn && isSleep(t)).sort((x, y) => x.startMs - y.startMs)[0]
  if (period) return period.startMs
  const am = morning.filter(t => timed(t) && t.startMs >= atHour(date, 28) && t.startMs < atHour(date, 39)).sort((x, y) => x.startMs - y.startMs)
  const up = am.find(t => WAKE_WORD.test(String(t.title || ''))) || am.find(t => !t.block)
  const planned = up ? up.startMs - SLEEP_BEFORE_WAKE_MIN * MIN : null
  // The typed time is a wake-up the next morning; 8½ hours of real time before it, so a night the clocks change is still 8½ hours.
  const clock = /^\d{1,2}:\d{2}$/.test(String(wake || '')) ? String(wake) : ''
  const typed = clock ? (() => { const [h, m] = clock.split(':').map(Number); return atHour(date, 24 + h + m / 60) - SLEEP_BEFORE_WAKE_MIN * MIN })() : null
  // A wake-up written on the schedule is the answer; the typed time only stands in for one.
  if (up && WAKE_WORD.test(String(up.title || ''))) return planned
  if (typed == null) return planned
  return planned == null ? typed : Math.min(typed, planned)
}

// Is it time? → { date, at, bedMs } for the day being closed, or null.
//   seen(date) → true once that day's goodnight was said or waved off
//   lead — minutes before `bedtime` that it starts
//   askAt(date) — instead of a bedtime: the moment itself for that night (ms), or null for none
export function goodnightDue({ now = Date.now(), bedtime = '', seen = () => false, lead = GOODNIGHT_LEAD_MIN, askAt = null } = {}) {
  if (!askAt && !HHMM.test(String(bedtime || ''))) return null
  const today = dayKeyOf(now)
  for (const date of [today, shiftDay(today, -1)]) {
    const bedMs = askAt ? askAt(date) : bedMsFor(date, bedtime), at = bedMs - (askAt ? 0 : lead) * MIN
    if (!Number.isFinite(bedMs)) continue
    if (now >= at && now < bedMs + GOODNIGHT_OPEN_MIN * MIN) return seen(date) ? null : { date, at, bedMs }
  }
  return null
}

// The goodnights still ahead, for the notification queue: [{ date, at }].
export function upcomingGoodnights({ now = Date.now(), bedtime = '', days = 7, seen = () => false, lead = GOODNIGHT_LEAD_MIN, askAt = null } = {}) {
  if (!askAt && !HHMM.test(String(bedtime || ''))) return []
  const out = [], today = dayKeyOf(now)
  for (let i = -1; i < days; i++) {
    const date = shiftDay(today, i), at = askAt ? askAt(date) : bedMsFor(date, bedtime) - lead * MIN
    if (Number.isFinite(at) && at > now && !seen(date)) out.push({ date, at })
  }
  return out.slice(0, days)
}

// ── The coin ───────────────────────────────────────────────────
// A memento of the day, not a score for it: every day's coin is the same
// brushed silver unless you give one another finish. Gold and rose are kept
// as finishes, not as ranks.
export const METALS = ['silver', 'gold', 'rose']
// What a symbol is called, said literally: 'glyph:book' → 'Book'.
export const glyphLabel = (glyph) => {
  const id = String(glyph || '').replace(/^glyph:/, '').replace(/[-_]+/g, ' ').trim()
  return id ? id[0].toUpperCase() + id.slice(1) : ''
}
export const normalizeBadge = (b) => {
  if (!b || typeof b !== 'object' || typeof b.glyph !== 'string' || !b.glyph) return null
  return { glyph: b.glyph, metal: METALS.includes(b.metal) ? b.metal : 'silver', why: String(b.why || glyphLabel(b.glyph)), at: Number(b.at) || 0 }
}
// Symbols always offered, after the ones the day's own tasks suggest.
const STOCK_SYMBOLS = ['glyph:moon', 'glyph:star', 'glyph:heart', 'glyph:sun']

const list = (names) => (names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`)
const pick = (arr, date) => arr[[...String(date)].reduce((a, c) => a + c.charCodeAt(0), 0) % arr.length]
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

// ── The lifting line ───────────────────────────────────────────
// Which line is said depends on the kind of day it was. {it} in a line is
// replaced with the name of the main thing you finished.
export const LIFT_KINDS = [
  ['heavyDone', 'my mood was low, and I still finished something'],
  ['heavy', 'my mood was low, and nothing got finished'],
  ['allDone', 'I finished everything I planned'],
  ['mostDone', 'I finished most of what I planned'],
  ['someDone', 'I finished some of what I planned'],
  ['cared', 'nothing got finished, but I checked in on my mood or went somewhere'],
  ['quiet', 'nothing was recorded at all'],
]
// Bloom's own line. The recap has already said what happened, so the line
// doesn't repeat it, interpret the day, say how to feel, or grant anything.
// For now it is the same for every kind of day (ChatGPT's direction, thread
// #2); the kinds stay so your own lines in settings can differ by day.
export const DEFAULT_LIFT = 'I hope the rest of your evening is peaceful.'
export const DEFAULT_LIFTS = Object.fromEntries(LIFT_KINDS.map(([k]) => [k, [DEFAULT_LIFT]]))
const KIND_IDS = LIFT_KINDS.map(k => k[0])
export function normalizeLiftLines(v) {
  const out = {}
  for (const k of KIND_IDS) {
    const xs = (Array.isArray(v?.[k]) ? v[k] : []).map(x => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 300)).filter(Boolean).slice(0, 8)
    if (xs.length) out[k] = xs
  }
  return out
}
export const liftLineCount = (v) => Object.values(normalizeLiftLines(v)).reduce((n, xs) => n + xs.length, 0)

// What to paste into ChatGPT (or any assistant) to get its opinion of the
// lines in use and a new set, laid out so the whole reply can be pasted back.
export function liftPrompt(liftLines = null) {
  const mine = normalizeLiftLines(liftLines)
  const block = (get) => KIND_IDS.map(k => `[${k}]\n${get(k).join('\n')}`).join('\n')
  return [
    'I use a planner app. Five minutes before my bedtime it shows a short recap of my day, then one message meant to lift my mood before I sleep. I don’t like how the current messages sound.',
    '',
    'The app picks the message by the kind of day it was:',
    ...LIFT_KINDS.map(([k, when]) => `${k}: ${when}`),
    '',
    'These are the current messages. {it} stands for the name of the main thing I finished that day.',
    '',
    block(k => mine[k] || DEFAULT_LIFTS[k]),
    '',
    'First, tell me honestly what you think of these messages and why they might grate on someone at the end of a long day.',
    '',
    'Then write 3 new messages for each kind of day. Each one is one or two sentences, is true of that kind of day, and never mentions what I missed or didn’t do. You can use {it} in heavyDone, mostDone and someDone only.',
    '',
    'End your reply with the new messages in exactly this layout, one message per line, with nothing after it, so I can paste your whole reply back into the app:',
    '',
    block(() => ['message', 'message', 'message']),
  ].join('\n')
}

// A reply pasted back → { kind: [lines] }. Only what sits under a [kind]
// heading is taken, so the opinion written above the lines is ignored.
export function parseLiftReply(text) {
  const out = {}
  let kind = null
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim()
    const head = /^[\s#*_`>-]*\[?\s*([A-Za-z]+)\s*\]?[\s*_`:]*$/.exec(line)
    const id = head && KIND_IDS.find(k => k.toLowerCase() === head[1].toLowerCase())
    if (id) { kind = id; continue }
    if (/^[\s#*_`>-]*\[[^\]]*\][\s*_`:]*$/.test(line)) { kind = null; continue }   // a heading that isn't a kind ends the section
    if (!kind || !line || /^```/.test(line)) continue
    const said = line.replace(/^(?:[-*•]|\d+[.)])\s+/, '').replace(/^["“”']+|["“”']+$/g, '').trim()
    if (said && said.toLowerCase() !== 'message') (out[kind] ||= []).push(said)
  }
  return normalizeLiftLines(out)
}

// The day, said back.
//   tasks:      the day's planned things [{ title, startMs, endMs, done, assumed, icon }] (no time blocks)
//   checkins:   wellness check-ins [{ date, ts, mood, moodFine }]   (mood 1 low … 5 high)
//   activities: names of things Bloom logged from places that day ['Gym', …]
//   openUntimed: how many things on the day with no time are still unticked (they are part of the plan too)
//   now:        the moment of asking, for tasks the clock ticks
//   loggedDone: how many things the done-log holds for the day. Only used when no
//               finished task can be named: the log and the plan can't be matched up
//               safely, so a total is never put beside names it might not cover.
//   liftLines:  your own lines per kind of day { kind: [..] } (see LIFT_KINDS), or null
//   glyphOf:    (title) → 'glyph:<id>' | null, only when the title clearly means one
//               (lib/glyphs.jsx confidentGlyph)
// → { date, lines: [..] (0–3), lift, kind, badge: { glyph, metal, why }, choices: [{ glyph, why }] }
export function dayRecap({ date, tasks = [], checkins = [], activities = [], loggedDone = 0, openUntimed = 0, now = Date.now(), glyphOf = () => null, liftLines = null } = {}) {
  const planned = (tasks || []).filter(t => t && !t.block)
  // A task ticked by the clock (t.assumed: a routine step, something inside a
  // block) only counts once its time is over; a real tick counts at once.
  const done = planned.filter(t => t.done && (!t.assumed || (t.endMs ?? t.startMs) <= now))
  const logged = done.length ? 0 : Math.max(0, Math.floor(Number(loggedDone) || 0))
  const anyDone = done.length > 0 || logged > 0
  const allDone = planned.length > 0 && done.length === planned.length && !(Number(openUntimed) > 0)
  const moods = (checkins || []).filter(c => c && c.date === date && (c.moodFine ?? c.mood) != null)
    .map(c => Number(c.moodFine ?? c.mood)).filter(Number.isFinite)
  const avg = mean(moods)
  const acts = [...new Set((activities || []).map(a => String(a || '').trim()).filter(Boolean))]
  const heavy = avg != null && avg <= 2.2
  // The thing most of the done time went on; {it} in a line of your own.
  const top = [...done].sort((a, b) => ((b.endMs ?? b.startMs) - b.startMs) - ((a.endMs ?? a.startMs) - a.startMs))[0]?.title || ''

  // What was recorded, and nothing read into it.
  const lines = []
  if (done.length) lines.push(`You finished ${list(done.map(t => t.title))}.`)
  else if (logged) lines.push(logged === 1 ? 'You checked off one item.' : `You checked off ${logged} items.`)
  if (acts.length) lines.push(`You logged ${list(acts)}.`)
  if (moods.length) lines.push(moods.length === 1 ? 'You checked in once.' : `You checked in ${moods.length} times.`)

  // The closing line, from your own lines for this kind of day if you have
  // given any (liftLines). Otherwise a quote (lib/blobSays.js), not a line
  // Bloom made up. Vivian (2026-12-09): "It doesn't feel good to read generic
  // bullshit lines."
  const ratio = planned.length ? done.length / planned.length : 0
  const kind = heavy && anyDone ? 'heavyDone' : heavy ? 'heavy' : allDone ? 'allDone' : ratio >= 0.6 ? 'mostDone' : anyDone ? 'someDone' : (moods.length || acts.length) ? 'cared' : 'quiet'
  const mine = Array.isArray(liftLines?.[kind]) && liftLines[kind].length ? liftLines[kind] : null
  const lift = mine ? pick(mine, date).replaceAll('{it}', top || 'what you did') : ''
  // What the quote is matched on (lib/blobSays.js daySignals); the sheet picks it.
  const signals = mine ? null : { done: done.map(t => t.title), open: planned.filter(t => !done.includes(t)).map(t => t.title), low: heavy, night: true }

  // The symbol: a finished task's own icon, or one its title clearly means,
  // weighted by the time it took; otherwise the moon. The rest are offered
  // under "Change symbol", each called what it is.
  const weight = new Map()
  const add = (glyph, mins) => { if (typeof glyph !== 'string' || !glyph.startsWith('glyph:')) return; weight.set(glyph, (weight.get(glyph) || 0) + mins) }
  for (const t of done) add(String(t.icon || '').startsWith('glyph:') ? t.icon : glyphOf(t.title), Math.max(5, Math.round(((t.endMs ?? t.startMs) - t.startMs) / MIN) || 30))
  for (const a of acts) add(glyphOf(a), 20)
  const glyphs = [...weight.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => g)
  const suggested = glyphs[0] || 'glyph:moon'
  for (const g of STOCK_SYMBOLS) if (!glyphs.includes(g)) glyphs.push(g)
  const choices = glyphs.slice(0, 6).map(glyph => ({ glyph, why: glyphLabel(glyph) }))
  return { date, lines: lines.slice(0, 3), done: done.map(t => t.title), plannedCount: planned.length + Math.max(0, Number(openUntimed) || 0), loggedCount: logged, acts, lift, signals, kind, badge: { glyph: suggested, why: glyphLabel(suggested), metal: 'silver' }, choices }
}

// ── The day's state, for the recap ─────────────────────────────
// Every check-in cloud of the day in order, and every status that touched
// it with how long it ran. The day runs 5 AM to 5 AM, or to `now`.
//   checkins — [{ date, ts, mood, moodFine, health, energy, emotions }]
//   episodes — [{ effectId, start, end, intensity }]   effects — [{ id, name, color, kind, good }]
// → { clouds: [checkin], fromMs, toMs, avg, health, statuses: [{ id, name, color, mins, good }] }
export function dayState({ date, checkins = [], episodes = [], effects = [], now = Date.now() } = {}) {
  const start = atHour(date, 5), end = Math.min(atHour(date, 29), now)
  const clouds = (checkins || []).filter(c => c && c.date === date && Number.isFinite(Number(c.moodFine ?? c.mood)))
    .sort((a, b) => String(a.ts).localeCompare(String(b.ts)))
  const moods = clouds.map(c => Number(c.moodFine ?? c.mood))
  const healths = clouds.map(c => Number(c.health)).filter(Number.isFinite)
  const byId = new Map((effects || []).map(f => [f.id, f]))
  const mins = new Map()
  for (const e of episodes || []) {
    const s = Date.parse(e.start), en = e.end ? Date.parse(e.end) : now
    if (!Number.isFinite(s) || en <= start || s >= end) continue
    const m = Math.round((Math.min(en, end) - Math.max(s, start)) / MIN)
    if (m > 0) mins.set(e.effectId, (mins.get(e.effectId) || 0) + m)
  }
  const statuses = [...mins.entries()].map(([id, m]) => { const f = byId.get(id) || {}; return { id, name: f.name || 'Status', color: f.color || '#8896B0', good: !!f.good, mins: m } })
    .sort((a, b) => b.mins - a.mins)
  const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null)
  const ts = clouds.map(c => Date.parse(c.ts)).filter(Number.isFinite)
  return { clouds, fromMs: ts.length ? ts[0] : null, toMs: ts.length ? ts[ts.length - 1] : null, avg: avg(moods), health: avg(healths), statuses }
}
