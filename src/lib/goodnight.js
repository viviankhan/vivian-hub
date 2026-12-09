// src/lib/goodnight.js
// ─────────────────────────────────────────────────────────────
// Goodnight: five minutes before your bedtime Bloom looks back over the day
// with you, says something kind that is true of it, and then says goodnight
// with a coin: one symbol that stands for the day, kept on the calendar as
// that day's badge.
//
//   when     — goodnightDue / upcomingGoodnights, from the bedtime you set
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
// Open Bloom up to this long after bedtime and the goodnight is still there.
export const GOODNIGHT_OPEN_MIN = 180
export const DEFAULT_BEDTIME = '23:00'

// The bedtime that ends the day `date`. A time from noon on is that evening;
// before noon it is the small hours after it (00:30 ends the day before).
export function bedMsFor(date, bedtime = DEFAULT_BEDTIME) {
  // By the wall clock, not by minutes added to midnight, so it stays at the time
  // you set on the nights the clocks change.
  return atHour(date, 24 + clockOffsetMins(bedtime) / 60)
}

// Is it time? → { date, at, bedMs } for the day being closed, or null.
//   seen(date) → true once that day's goodnight was said or waved off
export function goodnightDue({ now = Date.now(), bedtime = DEFAULT_BEDTIME, seen = () => false } = {}) {
  const today = dayKeyOf(now)
  for (const date of [today, shiftDay(today, -1)]) {
    const bedMs = bedMsFor(date, bedtime), at = bedMs - GOODNIGHT_LEAD_MIN * MIN
    if (now >= at && now < bedMs + GOODNIGHT_OPEN_MIN * MIN) return seen(date) ? null : { date, at, bedMs }
  }
  return null
}

// The goodnights still ahead, for the notification queue: [{ date, at }].
export function upcomingGoodnights({ now = Date.now(), bedtime = DEFAULT_BEDTIME, days = 7, seen = () => false } = {}) {
  const out = [], today = dayKeyOf(now)
  for (let i = -1; i < days; i++) {
    const date = shiftDay(today, i), at = bedMsFor(date, bedtime) - GOODNIGHT_LEAD_MIN * MIN
    if (at > now && !seen(date)) out.push({ date, at })
  }
  return out.slice(0, days)
}

// ── The coin ───────────────────────────────────────────────────
// Three metals. They are looks, not ranks: none of them is a lesser day.
export const METALS = ['gold', 'silver', 'rose']
export const normalizeBadge = (b) => {
  if (!b || typeof b !== 'object' || typeof b.glyph !== 'string' || !b.glyph) return null
  return { glyph: b.glyph, metal: METALS.includes(b.metal) ? b.metal : 'gold', why: String(b.why || ''), at: Number(b.at) || 0 }
}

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
// Bloom's own lines. One grounded observation or a plain goodnight: the recap
// has already said what happened, so the line doesn't interpret the day, say
// how to feel about it, or grant anything.
export const DEFAULT_LIFTS = {
  heavyDone: [
    'It was a low day, and you finished {it}. I hope it feels good to have that done.',
    '{it} is finished. I hope the last few minutes of the day feel a little easier.',
    'You got {it} done on a day you felt low. Sleep well.',
  ],
  heavy: [
    'It was a low day. I hope it feels good to get under the covers.',
    'You felt low today. I hope the room feels peaceful when you turn out the light.',
    'Today felt rough. I hope sleep comes easily tonight.',
  ],
  allDone: [
    'You finished everything you planned today. That’s a satisfying place to stop.',
    'Your whole plan is done. Enjoy that little moment of looking back and seeing it finished.',
    'Everything on today’s list is checked off. Sleep well.',
  ],
  mostDone: [
    'You got a lot of your plan done today, including {it}. I hope that feels good.',
    'Most of what you planned got done today. Take a second to enjoy that.',
    '{it} was one of several things you finished today. That’s a good feeling to end on.',
  ],
  someDone: [
    '{it} is done. It’s nice to be able to say that at the end of the day.',
    'You finished {it} today. I hope there was a satisfying moment when you knew it was done.',
    'Today included a finished {it}. Sleep well.',
  ],
  cared: [
    'I hope there was a moment today that felt good to you.',
    'I hope something from today makes you smile when it comes back to you.',
    'The day is winding down. I hope the next few minutes feel easy.',
  ],
  quiet: [
    'Goodnight. I hope you’re comfortable and warm.',
    'I hope it feels good to put your head on the pillow.',
    'I hope you get a good, deep sleep tonight.',
  ],
}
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
//   tasks:      the day's planned things [{ title, startMs, endMs, done }] (no time blocks)
//   checkins:   wellness check-ins [{ date, ts, mood, moodFine }]   (mood 1 low … 5 high)
//   activities: names of things Bloom logged from places that day ['Gym', …]
//   openUntimed: how many things on the day with no time are still unticked (they are part of the plan too)
//   now:        the moment of asking, for tasks the clock ticks
//   loggedDone: how many things the done-log holds for the day (ticks with no time on the plan)
//   liftLines:  your own lines per kind of day { kind: [..] } (see LIFT_KINDS), or null
//   glyphOf:    (title) → 'glyph:<id>' | null     (lib/glyphs.jsx suggestGlyph)
// → { date, lines: [..], lift, badge: { glyph, metal, why }, choices: [{ glyph, why }] }
export function dayRecap({ date, tasks = [], checkins = [], activities = [], loggedDone = 0, openUntimed = 0, now = Date.now(), glyphOf = () => null, liftLines = null } = {}) {
  const planned = (tasks || []).filter(t => t && !t.block)
  // A task ticked by the clock (t.assumed: a routine step, something inside a
  // block) only counts once its time is over; a real tick counts at once.
  const done = planned.filter(t => t.done && (!t.assumed || (t.endMs ?? t.startMs) <= now))
  const doneCount = Math.max(done.length, Number(loggedDone) || 0)
  const allDone = planned.length > 0 && done.length === planned.length && !(Number(openUntimed) > 0)
  const mine = (checkins || []).filter(c => c && c.date === date && (c.moodFine ?? c.mood) != null)
    .sort((a, b) => String(a.ts || '').localeCompare(String(b.ts || '')))
  const moods = mine.map(c => Number(c.moodFine ?? c.mood)).filter(Number.isFinite)
  const avg = mean(moods)
  const rose = moods.length >= 2 && moods[moods.length - 1] - moods[0] >= 1
  const acts = [...new Set((activities || []).map(a => String(a || '').trim()).filter(Boolean))]
  const heavy = avg != null && avg <= 2.2
  const quiet = doneCount === 0 && !acts.length

  // The thing most of the done time went on: named in the lift, so it is about
  // this day and not any day.
  const top = [...done].sort((a, b) => ((b.endMs ?? b.startMs) - b.startMs) - ((a.endMs ?? a.startMs) - a.startMs))[0]?.title || ''

  const lines = []
  if (allDone) lines.push(`You did everything you planned: ${list(done.map(t => t.title))}.`)
  else if (done.length === 1 && doneCount === 1) lines.push(`You got ${done[0].title} done.`)
  else if (done.length) lines.push(`You got ${doneCount} things done: ${list(done.map(t => t.title))}.`)
  else if (doneCount) lines.push(`You ticked off ${doneCount} thing${doneCount === 1 ? '' : 's'}.`)
  if (acts.length) lines.push(`Also today: ${list(acts)}.`)
  if (moods.length) lines.push(rose ? 'You kept checking in with yourself, and the day ended lighter than it began.' : moods.length === 1 ? 'You took a moment to check in with yourself.' : `You checked in with yourself ${moods.length} times.`)
  if (!lines.length) lines.push('Not much got written down today.')

  // The lift: one line for the kind of day it was, from your own lines for
  // that kind if you have given any (liftLines), else Bloom's.
  const ratio = planned.length ? done.length / planned.length : 0
  const kind = heavy && doneCount ? 'heavyDone' : heavy ? 'heavy' : allDone ? 'allDone' : ratio >= 0.6 ? 'mostDone' : doneCount ? 'someDone' : (moods.length || acts.length) ? 'cared' : 'quiet'
  const pool = Array.isArray(liftLines?.[kind]) && liftLines[kind].length ? liftLines[kind] : DEFAULT_LIFTS[kind]
  const lift = pick(pool, date).replaceAll('{it}', top || 'what you did')

  // Symbols the day could wear: where the done time went, then what was
  // logged from places, then one for how the day went, then the moon.
  const weight = new Map()
  const add = (glyph, mins, why) => { if (!glyph) return; const w = weight.get(glyph) || { glyph, mins: 0, why }; w.mins += mins; weight.set(glyph, w) }
  for (const t of done) add(glyphOf(t.title), Math.max(5, Math.round(((t.endMs ?? t.startMs) - t.startMs) / MIN) || 30), t.title)
  for (const a of acts) add(glyphOf(a), 20, a)
  const choices = [...weight.values()].sort((a, b) => b.mins - a.mins).slice(0, 3).map(({ glyph, why }) => ({ glyph, why }))
  const push = (glyph, why) => { if (!choices.some(c => c.glyph === glyph)) choices.push({ glyph, why }) }
  if (allDone) push('glyph:trophy', 'Everything planned, done')
  else if (heavy) push('glyph:heart', 'A day you were gentle through')
  else if (avg != null && avg >= 4) push('glyph:sun', 'A bright day')
  else push('glyph:sparkle', 'A day of your own')
  push('glyph:moon', 'A day put to bed')
  const metal = heavy || (quiet && !moods.length) ? 'rose' : (allDone || ratio >= 0.6) ? 'gold' : 'silver'
  return { date, lines: lines.slice(0, 3), lift, kind, badge: { ...choices[0], metal }, choices: choices.slice(0, 5) }
}
