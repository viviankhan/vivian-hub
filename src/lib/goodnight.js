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

import { stuffRank } from './coinJar.js'
import { called } from './callYou.js'
import { durationLabel } from './durations.js'
import { LEAVE } from './timeSpent.js'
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
// Open Bloom up to this long after bedtime and the goodnight is still there (longer when your waking time is known: goodnightDue).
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
//   1. a sleep period tonight: something in the Sleep category, or called
//      sleep / bed / bedtime, starting between 6 PM and 6 AM. Asked when it starts.
//   2. tomorrow morning's wake-up: something called wake up / get up / alarm,
//      else the first timed thing of the morning (4 AM to 3 PM). Asked 8½ hours before.
//   3. the time typed in settings (`wake`, 'HH:MM'), when the schedule has
//      neither, or when it is earlier than the morning's first thing.
// null when there is none of these: Bloom doesn't guess.
//   tonight, morning — schedule rows for `date` and the day after: [{ title, cat, catName, startMs, block }]
const SLEEP_WORD = /\b(sleep|bed|bedtime|lights out)\b/i, WAKE_WORD = /\b(wake|wake-?up|get up|alarm|rise and shine)\b/i
const isSleep = (t) => String(t.cat || '').toLowerCase() === 'sleep' || /^sleep$/i.test(String(t.catName || '').trim()) || (SLEEP_WORD.test(String(t.title || '')) && !WAKE_WORD.test(String(t.title || '')))
export function sleepAskMs({ date, tonight = [], morning = [], wake = '', readyMins = 0 } = {}) {
  const eve = atHour(date, 18), dawn = atHour(date, 30), timed = (t) => t && Number.isFinite(t.startMs)
  const period = [...tonight, ...morning].filter(t => timed(t) && t.startMs >= eve && t.startMs < dawn && isSleep(t)).sort((x, y) => x.startMs - y.startMs)[0]
  if (period) return period.startMs
  const up = wakeFor({ date: shiftDay(date, 1), morning, wake, readyMins })
  return up ? up.at - SLEEP_BEFORE_WAKE_MIN * MIN : null
}

// When the blob starts thinking "Zzz" that night: 8½ hours before you wake, or
// your bedtime when that is sooner. A Sleep block that starts later (12:10 AM
// before a 7:00 wake-up) is still your bedtime, and its reminders go by it, but
// the Zzz doesn't wait for it. Takes what sleepAskMs takes.
export function zzzFromMs(o = {}) {
  const bed = sleepAskMs(o), up = bed == null ? null : wakeFor({ ...o, date: shiftDay(o.date, 1) })
  return up ? Math.min(bed, up.at - SLEEP_BEFORE_WAKE_MIN * MIN) : bed
}

// Is the day done? Vivian (2026-12-26): the Zzz "should ALWAYS appear after I've
// completed my nightly routine", which is "somewhat proximal to the time I sleep",
// and "always after the last task of the day is done". So it is when either is true:
//   the night routine is finished: ticked itself, or everything in it has an
//     answer and at least one of them is done
//   the last thing planned that evening is done, whatever was left open before it.
//     One you didn't get to is passed over, and Sleep isn't one.
//   list: [{ title, block, startMs, endMs, done, missed, items: [{ done, missed }] }] for that evening
const NIGHT_ROUTINE = /\b(night|nightly|night-?time|evening|bed ?time) routine\b/i
export function eveningDone(list = []) {
  const answer = (x) => {
    const items = x.items || []
    if (x.missed || (!x.done && items.length && items.every(i => i.missed))) return 'missed'
    return x.done || (items.some(i => i.done) && items.every(i => i.done || i.missed)) ? 'done' : ''
  }
  const routine = list.filter(x => NIGHT_ROUTINE.test(String(x.title || '')))
  if (routine.length && routine.every(x => answer(x) === 'done')) return true
  const last = list.filter(x => (NIGHT_ROUTINE.test(String(x.title || '')) || !isSleep(x)) && answer(x) !== 'missed')
    .sort((a, b) => (a.endMs ?? a.startMs) - (b.endMs ?? b.startMs) || a.startMs - b.startMs).at(-1)
  return !!last && answer(last) === 'done'
}
// Done earlier than this before the Zzz would come anyway, it waits until then.
export const NEAR_BED_MIN = 120

// When you wake on the morning of `date`: the time the alarm is for. Read in
// this order:
//   1. a wake-up on the schedule (wake up / get up / alarm / rise and shine),
//      4 AM to 3 PM: its start, whatever else is set.
//   2. the morning's first timed thing, less `readyMins` to get ready, or the
//      time typed in settings (`wake`, 'HH:MM'), whichever is earlier.
// null when there is none of these: Bloom doesn't guess.
//   morning — schedule rows for `date`: [{ title, startMs, block }]
// → { at, from: 'schedule' | 'first' | 'typed', title } | null
export function wakeFor({ date, morning = [], wake = '', readyMins = 0 } = {}) {
  const day = atHour(date, 0)
  if (!Number.isFinite(day)) return null
  const am = (morning || []).filter(t => t && Number.isFinite(t.startMs) && t.startMs >= atHour(date, 4) && t.startMs < atHour(date, 15)).sort((a, b) => a.startMs - b.startMs)
  const named = am.find(t => WAKE_WORD.test(String(t.title || '')))
  if (named) return { at: named.startMs, from: 'schedule', title: String(named.title) }
  const first = am.find(t => !t.block)
  const ready = Math.max(0, Number(readyMins) || 0)
  const fromFirst = first ? { at: first.startMs - ready * MIN, from: 'first', title: String(first.title || '') } : null
  const [wh, wm] = String(wake || '').split(':').map(Number)
  const typed = HHMM.test(String(wake || '')) && wh < 24 && wm < 60 ? { at: atHour(date, wh + wm / 60), from: 'typed', title: '' } : null
  if (!fromFirst) return typed
  if (!typed) return fromFirst
  return typed.at <= fromFirst.at ? typed : fromFirst
}

// The next time you wake, from `now`: this morning's if it is still ahead,
// otherwise tomorrow's.  rowsOn(date) → schedule rows for that day.
export function nextWake({ now = Date.now(), rowsOn = () => [], wake = '', readyMins = 0 } = {}) {
  const today = dayKeyOf(now)
  for (const date of [today, shiftDay(today, 1)]) {
    const w = wakeFor({ date, morning: rowsOn(date), wake, readyMins })
    if (w && w.at > now) return { ...w, date }
  }
  return null
}

// A time as a Shortcut reads it: '7:30 AM'. Plain spaces, no locale quirks
// (some browsers put a narrow no-break space before AM, which Shortcuts may
// not read as a time).
export function alarmLabel(ms) {
  if (!Number.isFinite(ms)) return ''
  const d = new Date(ms), h = d.getHours(), m = d.getMinutes()
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

// Opens a Shortcut on the phone by its name.
export const shortcutLink = (name) => `shortcuts://run-shortcut?name=${encodeURIComponent(name)}`
// The link that runs a Shortcut by name, with text handed to it as its input
// (Apple: shortcuts://run-shortcut?name=…&input=text&text=…).
export function shortcutRunLink(name, text = '') {
  const base = `shortcuts://run-shortcut?name=${encodeURIComponent(String(name || '').trim())}`
  return text ? `${base}&input=text&text=${encodeURIComponent(text)}` : base
}

// Is it time? → { date, at, bedMs } for the day being closed, or null.
//   seen(date) → true once that day's goodnight was said or waved off
//   lead — minutes before `bedtime` that it starts
//   askAt(date) — instead of a bedtime: the moment itself for that night (ms), or null for none
//   fromAt(date) — when it may start before that (zzzFromMs)
//   ready(date) — true once that evening is done (eveningDone): then it's time, from two
//     hours before it would be anyway (8 PM with no bedtime) until you wake (wakeOn(date) → ms, or 6 AM)
export function goodnightDue({ now = Date.now(), bedtime = '', seen = () => false, lead = GOODNIGHT_LEAD_MIN, askAt = null, fromAt = null, ready = null, wakeOn = () => null } = {}) {
  if (!askAt && !HHMM.test(String(bedtime || ''))) return null
  const today = dayKeyOf(now)
  for (const date of [today, shiftDay(today, -1)]) {
    const bedMs = askAt ? askAt(date) : bedMsFor(date, bedtime), at = (askAt && fromAt?.(date)) || bedMs - (askAt ? 0 : lead) * MIN
    const known = bedMs != null && Number.isFinite(at), near = known ? at - NEAR_BED_MIN * MIN : atHour(date, 20)
    if (ready && now >= near && now < (wakeOn(shiftDay(date, 1)) ?? atHour(date, 30)) && ready(date)) return seen(date) ? null : { date, at: known ? Math.min(at, now) : now, bedMs: known ? bedMs : now }
    if (!Number.isFinite(bedMs)) continue
    // Still up long after that: it stays until an hour before you'd wake, as the later morning after a very short night is made there.
    const until = Math.max(bedMs + GOODNIGHT_OPEN_MIN * MIN, (wakeOn(shiftDay(date, 1)) ?? 0) - 60 * MIN)
    if (now >= at && now < until) return seen(date) ? null : { date, at, bedMs }
  }
  return null
}

// Whose coins are in the jar at the bottom of Today. Vivian (2026-12-30), of it empty at
// 12:33 AM: "That jar should stay full until I do the goodnight thing". So past midnight it
// is still the day before's until that goodnight is said (seen). With none said, the new
// day's starts at good morning or when you wake (wakeOn → ms; 6 AM when that isn't known).
export function jarDay({ now = Date.now(), seen = () => false, mornings = {}, wakeOn = () => null } = {}) {
  const today = dayKeyOf(now), before = shiftDay(today, -1)
  return seen(before) || mornings[today] || now >= (wakeOn(today) ?? atHour(today, 6)) ? today : before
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

// ── Sleep mode ─────────────────────────────────────────────────
// Once goodnight is said, Bloom is only the night sky until you wake
// (components/Daybreak.jsx SleepMode). → { date, until } or null when you're up.
//   answered  asleep:<date> when goodnight was said, awake:<date> when you left
//   mornings  a good morning opened since then also means you're up
//   wakeOn(date) → when you wake that morning (wakeFor), or null
// With no waking time it lasts as long as Bloom's own night, and never past 12 hours.
export const SLEEP_MAX_H = 12
export function asleepNow({ now = Date.now(), answered = {}, mornings = {}, wakeOn = () => null } = {}) {
  const today = dayKeyOf(now)
  for (const date of [today, shiftDay(today, -1)]) {
    const at = Number(answered[`asleep:${date}`]) || 0, next = shiftDay(date, 1)
    if (!at || at > now) continue
    if (Math.max(Number(answered[`awake:${date}`]) || 0, Number(mornings[next]?.at) || 0) >= at) return null
    const wake = wakeOn(next)
    const until = Math.min(wake > at ? wake : at + SLEEP_BEFORE_WAKE_MIN * MIN, at + SLEEP_MAX_H * 60 * MIN)
    return now < until ? { date, until } : null
  }
  return null
}

// The campfire can be visited from the blob at night, and by day it isn't there.
// Night is from bedtime, or goodnight if that was sooner, until you wake or open
// good morning. With no waking time it lasts as long as Bloom's own night.
// → { date, since } or null
export function campOpen({ now = Date.now(), askAt = () => null, answered = {}, mornings = {}, wakeOn = () => null } = {}) {
  const today = dayKeyOf(now)
  for (const date of [today, shiftDay(today, -1)]) {
    const said = Number(answered[`asleep:${date}`]) || Infinity, bed = askAt(date), since = Math.min(said, Number.isFinite(bed) && bed != null ? bed : Infinity), next = shiftDay(date, 1), wake = wakeOn(next)
    if (!(since <= now) || Number(mornings[next]?.at) >= since) continue
    if (now < Math.min(wake > since ? wake : since + SLEEP_BEFORE_WAKE_MIN * MIN, since + SLEEP_MAX_H * 60 * MIN)) return { date, since }
  }
  return null
}

// A night at the campfire ends in good morning: the next time Bloom is opened after
// the waking time, whether the fire was left in the night or not. Once said it's said,
// and it's no longer morning after 3 PM (you can sleep past noon), or two hours after a later waking time.
// → the date whose good morning it is, or null
export function morningReady({ now = Date.now(), answered = {}, mornings = {}, wakeOn = () => null } = {}) {
  const today = dayKeyOf(now), at = Number(answered[`asleep:${shiftDay(today, -1)}`]) || 0, wake = wakeOn(today)
  if (!at || at > now || mornings[today]) return null
  const up = Math.min(wake > at ? wake : at + SLEEP_BEFORE_WAKE_MIN * MIN, at + SLEEP_MAX_H * 60 * MIN)
  return now >= up && now < Math.max(atHour(today, 15), up + 120 * MIN) ? today : null
}

// What goes in the notification queue around each night (sent by
// supabase/functions/send-reminders, which adds the app you're in):
//   half an hour before   "Bedtime is in 30 minutes", and your meds if they're not checked off
//   at bedtime            goodnight
//   half an hour after    only from the cloud, and only if you're still in an app
//   medsLeft(date, untilMs) → true when a dose planned before then isn't checked off
export const WIND_MIN = 30
export function nightReminders({ now = Date.now(), askAt, seen = () => false, medsLeft = () => false, nick = '', url = '/' } = {}) {
  const out = []
  for (const { date, at } of upcomingGoodnights({ now, askAt, seen })) {
    const wind = at - WIND_MIN * MIN
    if (wind > now) out.push({ id: `wind:${date}`, at: wind, name: 'Bedtime is in 30 minutes', url,
      body: medsLeft(date, at) ? `${called('Please take your meds', nick)}, if you haven’t.` : '' })
    out.push({ id: `goodnight:${date}`, at, name: 'Bloom', body: 'Bloom wants to go to sleep with you.', url })
    out.push({ id: `stillup:${date}`, at: at + WIND_MIN * MIN, name: 'It’s past bedtime', body: '', url, trigger: true })
  }
  return out
}

// ── The coin ───────────────────────────────────────────────────
// Vivian (2026-12-10): "make the coins special to each day, and that includes
// like color. And if you get everything done, the coin is like cooler."
// So each day's coin has its own color and rim pattern, worked out from the
// date (coinLook), and a day where everything planned was done gets the
// finished-day coin: a gold rim, a deeper color and a rainbow sheen.
// `metal` is kept on old coins but no longer decides the look.
export const METALS = ['silver', 'gold', 'rose']
export const COIN_PATTERNS = ['beads', 'reeded', 'rays', 'rings', 'petals']

// A whole-number day count for 'YYYY-MM-DD' (days since 1970-01-01), or null.
const dayNumber = (date) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''))
  return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null
}
// The look of one day's coin. The color steps round the color wheel by the
// golden angle from one day to the next, so days side by side never look
// alike and the colors don't repeat in a pattern you'd notice. The rim
// pattern and the angle it's turned to come from the date too.
//   full — everything planned that day was done: deeper color, gold rim
// → { hue, pattern, turn, full, vars: { '--m-hi', '--m-1', '--m-2', '--m-3', '--m-ink', '--glow' } } | null
export function coinLook(date, { full = false } = {}) {
  const n = dayNumber(date)
  if (n == null) return null
  const hue = Math.round(((n * 137.508) % 360 + 360) % 360)
  const mix = ((n * 2654435761) >>> 0)                     // a scrambled copy of the day, for the pattern
  const pattern = COIN_PATTERNS[mix % COIN_PATTERNS.length]
  const turn = (mix >>> 8) % 360
  const s = full ? 72 : 34
  const hsl = (sat, light) => `hsl(${hue} ${sat}% ${light}%)`
  return {
    hue, pattern, turn, full: !!full,
    vars: {
      '--m-hi': hsl(Math.min(100, s + 10), full ? 92 : 95),
      '--m-1': hsl(s, full ? 76 : 83),
      '--m-2': hsl(s, full ? 58 : 66),
      '--m-3': hsl(Math.min(100, s + 6), full ? 36 : 44),
      '--m-ink': hsl(Math.min(100, s + 12), full ? 20 : 24),
      '--glow': `hsl(${hue} 95% 62% / .55)`,
    },
  }
}
// What a symbol is called, said literally: 'glyph:book' → 'Book'.
export const glyphLabel = (glyph) => {
  const id = String(glyph || '').replace(/^glyph:/, '').replace(/[-_]+/g, ' ').trim()
  return id ? id[0].toUpperCase() + id.slice(1) : ''
}
export const normalizeBadge = (b) => {
  if (!b || typeof b !== 'object' || typeof b.glyph !== 'string' || !b.glyph) return null
  return { glyph: b.glyph, metal: METALS.includes(b.metal) ? b.metal : 'silver', full: b.full === true, why: String(b.why || glyphLabel(b.glyph)), at: Number(b.at) || 0, ...(stuffRank(b.stuff) >= 0 ? { stuff: b.stuff } : {}) }
}
// The coin the goodnight sheet shows. One already saved keeps its symbol and,
// as a memento, the finished-day look it was given; it also gets that look if
// everything has been done since. `saysDone` is whether "Everything you planned
// is done" may be said: only when today's recap of the day says so, never on
// the saved coin's word, since something may have been unticked since.
//   saved — normalizeBadge(saved coin) | null;  recap — dayRecap(..)
// → { badge, saysDone }
export function goodnightCoin(saved, recap) {
  const fresh = recap?.badge || { glyph: 'glyph:moon', why: 'Moon', metal: 'silver', full: false }
  const badge = saved ? { ...saved, full: saved.full === true || fresh.full === true } : fresh
  // What the coin jar bought (lib/coinJar.js): always the most expensive the day can buy.
  if (saved && stuffRank(fresh.stuff) > stuffRank(saved.stuff)) badge.stuff = fresh.stuff
  return { badge, saysDone: recap?.finished === true }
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
export function liftPrompt(liftLines = null, you = null) {
  const mine = normalizeLiftLines(liftLines)
  const block = (get) => KIND_IDS.map(k => `[${k}]\n${get(k).join('\n')}`).join('\n')
  return [
    'I use a planner app. Five minutes before my bedtime it shows a short recap of my day, then one message meant to lift my mood before I sleep. I don’t like how the current messages sound.',
    '',
    'The app picks the message by the kind of day it was:',
    ...LIFT_KINDS.map(([k, when]) => `${k}: ${when}`),
    '',
    'These are the current messages. {it} stands for the name of the main thing I finished that day. {name} stands for my nickname.' + (you?.pronouns ? ` My pronouns are ${you.pronouns}.` : ''),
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

// What is tonight's sleep, not part of the day's plan: a Sleep-category row,
// or one called sleep / bed / bedtime, starting from 6 PM (as sleepAskMs reads it).
const isSleepRow = (t, date) => {
  const eve = atHour(date, 18)
  if (!Number.isFinite(eve) || !(t.startMs >= eve)) return false
  return String(t.cat || '').toLowerCase() === 'sleep' || /^sleep$/i.test(String(t.catName || '').trim()) || (SLEEP_WORD.test(String(t.title || '')) && !WAKE_WORD.test(String(t.title || '')))
}

// The day, said back.
//   tasks:      the day's planned things [{ title, startMs, endMs, done, assumed, block, icon }].
//               Time blocks (block: true) are only looked at for whether one is still under way.
//   checkins:   wellness check-ins [{ date, ts, mood, moodFine }]   (mood 1 low … 5 high)
//   activities: names of things Bloom logged from places that day ['Gym', …]
//   openUntimed: how many things on the day with no time are still unticked (they are part of the plan too)
//   now:        the moment of asking
//   bedMs:      when tonight's goodnight is asked, if known. Unticked things that start
//               then or later (and tonight's sleep itself) aren't part of the day's plan.
//   loggedDone: how many things the done-log holds for the day. Only used when no
//               finished task can be named: the log and the plan can't be matched up
//               safely, so a total is never put beside names it might not cover.
//   liftLines:  your own lines per kind of day { kind: [..] } (see LIFT_KINDS), or null
//   glyphOf:    (title) → 'glyph:<id>' | null, only when the title clearly means one
//               (lib/glyphs.jsx confidentGlyph)
//   runBefore:  how many days in a row, up to yesterday, had everything planned done
// → { date, lines: [..] (0 or 1), lift, kind, finished, streak, badge: { glyph, metal, why, full }, choices: [{ glyph, why }] }
//   lines — the synopsis, shown by a tap on the medal at the fire (Vivian, 2026-12-28: "Only by tapping on it
//           when it's by the campfire is the little synopsis available"), when Insights has none (lib/daySays.js):
//           where the most time went. Of "You got to Breakfast, Grit and 11 more." and "You logged Car ride." read
//           out at the fire, she said "Lame" and "IDK what that mean": a list of names is what she already knows,
//           and the second was Bloom's own place-log said back as hers. Neither is said now.
//   finished / badge.full — every planned thing was ticked by you, nothing untimed is open, and at least one thing was done.
//   Something still running, or planned for later this evening, and not ticked is not done yet.
//   streak — this day and the days in a row before it with everything done; 0 when this one isn't.
export function dayRecap({ date, tasks = [], checkins = [], activities = [], loggedDone = 0, openUntimed = 0, now = Date.now(), bedMs = null, glyphOf = () => null, liftLines = null, stuffs = [], runBefore = 0 } = {}) {
  const planned = (tasks || []).filter(t => t && !t.block)
  // Only what you ticked (or what was logged as done) counts. A tick the clock
  // made for you (t.assumed: a routine step, something inside a block) is
  // Bloom's guess, so it isn't counted as finished, before or after its time.
  const done = planned.filter(t => t.done && !t.assumed)
  const logged = done.length ? 0 : Math.max(0, Math.floor(Number(loggedDone) || 0))
  const anyDone = done.length > 0 || logged > 0
  // The plan the finished-day coin is measured against: everything planned for
  // the day, whether its time is over, still running or later this evening.
  // Only tonight's sleep and what starts at goodnight or after are left out.
  const tonight = (t) => isSleepRow(t, date) || (Number.isFinite(bedMs) && Number.isFinite(t.startMs) && t.startMs >= bedMs)
  const counted = planned.filter(t => done.includes(t) || !tonight(t))
  // A time block (Work, a class) is a frame for the tasks inside it, which are
  // counted one by one. A block still running or still ahead today, and not
  // ticked by you, means the plan isn't done yet; once its time is over the
  // tasks inside it decide.
  const openBlocks = (tasks || []).filter(t => t && t.block && !t.done && !tonight(t) && (t.endMs ?? t.startMs) > now)
  const allDone = done.length > 0 && done.length === counted.length && !openBlocks.length && !(Number(openUntimed) > 0)
  // What is over and wasn't ticked (for the quote), and the share done (for the kind of day).
  const due = counted.filter(t => done.includes(t) || (t.endMs ?? t.startMs) <= now)
  const moods = (checkins || []).filter(c => c && c.date === date && (c.moodFine ?? c.mood) != null)
    .map(c => Number(c.moodFine ?? c.mood)).filter(Number.isFinite)
  const avg = mean(moods)
  const acts = [...new Set((activities || []).map(a => String(a || '').trim()).filter(Boolean))]
  const heavy = avg != null && avg <= 2.2
  // The thing the most done time went on; {it} in a line of your own. Sleep isn't time spent,
  // and a title that is hard on you is never read back (the same words as lib/timeSpent.js).
  const minsOf = (t) => Math.max(0, Math.round(((t.endMs ?? t.startMs) - t.startMs) / MIN) || 0)
  const spent = done.filter(t => !isSleepRow(t, date) && !LEAVE.test(String(t.title || ''))).sort((a, b) => minsOf(b) - minsOf(a))
  const top = spent[0]?.title || '', topMins = spent[0] ? minsOf(spent[0]) : 0

  // Only for a day Insights has nothing to say about (lib/daySays.js): where the time went. How many got done isn't said:
  // it's a tally, and she already knows (Vivian, 2026-12-28: "crappy ending messages. Insights should help with that").
  const lines = top && topMins >= 45 ? [`The most time went to ${top}, ${durationLabel(topMins)}.`] : []

  // The closing line, from your own lines for this kind of day if you have
  // given any (liftLines). Otherwise a quote (lib/blobSays.js), not a line
  // Bloom made up. Vivian (2026-12-09): "It doesn't feel good to read generic
  // bullshit lines."
  const ratio = counted.length ? done.length / counted.length : 0
  const kind = heavy && anyDone ? 'heavyDone' : heavy ? 'heavy' : allDone ? 'allDone' : ratio >= 0.6 ? 'mostDone' : anyDone ? 'someDone' : (moods.length || acts.length) ? 'cared' : 'quiet'
  const mine = Array.isArray(liftLines?.[kind]) && liftLines[kind].length ? liftLines[kind] : null
  const lift = mine ? pick(mine, date).replaceAll('{it}', top || 'what you did') : ''
  // What the quote is matched on (lib/blobSays.js daySignals); the sheet picks it.
  const signals = mine ? null : { done: done.map(t => t.title), open: due.filter(t => !done.includes(t)).map(t => t.title), low: heavy, night: true }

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
  return { date, lines, lift, signals, kind, finished: allDone, streak: allDone ? Math.max(0, Math.floor(Number(runBefore) || 0)) + 1 : 0, badge: { glyph: suggested, why: glyphLabel(suggested), metal: 'silver', full: allDone, ...(stuffs.length ? { stuff: stuffs.at(-1) } : {}) }, choices, stuffs }
}
