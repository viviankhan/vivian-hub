// Two things Insights could not see before, because both are about what a record leaves out.
//
//   quietSpell: a stretch of days with far less logged than your own usual just before it.
//     A day with nothing on it was only ever skipped, so a week of silence looked like no
//     news. It is said as what it is, less logged, never as a low mood: nobody rated those
//     days. A good rating just before it is said too, and doesn't cancel it.
//     Weeks are uneven, so most gaps are nothing: by itself one has to be rarer than the same days
//     shuffled would give. One that starts within 3 days of something that mattered doesn't, as
//     when it came is what makes it worth knowing. It's said with the date, never as the reason.
//   lateRatings: moods rated late at night beside the ones rated by day. A rating made
//     while up late can be about being up late, not about how the day felt, and the record
//     can't tell which. So the difference is shown, and sleep is never compared with those
//     ratings (moodDay in lib/scientist.js).
//
// Pure: no clock, no storage. tests/quietSpell.test.mjs.
import { atNight, dayKey } from './study.js'
import { mixedP } from './scientist.js'
import { isBig } from './followUp.js'

export const QUIET = {
  min: 5, most: 21,     // days in a stretch
  base: 28, known: 21,  // the days before it that are your usual, and how many Bloom must have been in use for
  usual: 1.5,           // things a day there had to be usually, or a gap is nothing new
  under: 1 / 3, top: 2, // how much less than usual, and never more than this many a day
  luck: 0.05,           // how often the same days shuffled hold a stretch as quiet
  back: 60,             // days since it ended for it to still be said
  after: 3,             // days before it that something that mattered may have been
}
const has = (v) => v != null && Number.isFinite(v)
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const shift = (key, n) => dayKey(new Date(key + 'T12:00:00').getTime() + n * 86400000)
const apart = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000)

// How much was logged on a day: things done or logged, and one each for a mood, a condition and the journal.
export const loggedOn = (r) => (r?.done || 0) + (has(r?.mood) ? 1 : 0) + (r?.sore === 1 || r?.well === 1 ? 1 : 0) + (r?.wrote === 1 ? 1 : 0)

function luck(all, len, sum, times = 1000) {
  let seed = 7, hits = 0; const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }, a = [...all]
  for (let t = 0; t < times; t++) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
    let s = 0
    for (let i = 0; i < a.length; i++) { s += a[i] - (i >= len ? a[i - len] : 0); if (i >= len - 1 && s <= sum) { hits++; break } }
  }
  return (hits + 1) / (times + 1)
}

//   table: lib/scientist.js dayTable()   events: [{ title, date, off }]
//   → { from, to, days, now, before, base: [from, to], going, last: { date, mood }, event: { title, date, gap } } or null
export function quietSpell(table = [], { today, events = [] } = {}) {
  const past = (table || []).filter(r => r.date < today), n = past.map(loggedOn), first = n.findIndex(v => v > 0)
  if (first < 0) return null
  let best = null
  // Something that mattered, in the days just before.
  const came = (from) => (events || []).filter(x => x?.date && !x.off && isBig(x.title) && apart(x.date, from) >= 0 && apart(x.date, from) <= QUIET.after).sort((a, b) => (a.date < b.date ? 1 : -1))[0] || null
  for (let s = first + QUIET.known; s < past.length; s++) {
    if (n[s] > 1) continue
    const from = Math.max(first, s - QUIET.base), base = n.slice(from, s), usual = mean(base)
    if (usual < QUIET.usual || n.slice(s, s + QUIET.min - 1).some(v => v >= usual)) continue
    for (let e = s + QUIET.min - 1, sum = n.slice(s, e).reduce((x, y) => x + y, 0); e < Math.min(past.length, s + QUIET.most); e++) {
      sum += n[e]
      if (n[e] >= usual) break      // an ordinary day ends it
      const len = e - s + 1, now = sum / len
      if (n[e] > 1 || now > Math.min(usual * QUIET.under, QUIET.top) || apart(past[e].date, today) > QUIET.back) continue
      const event = came(past[s].date), force = (usual - now) * len
      if (!best || !!event > !!best.event || (!!event === !!best.event && force > best.force)) best = { s, e, from, len, now, usual, sum, force, event }
    }
  }
  if (!best || (!best.event && luck(n.slice(best.from, best.e + 1), best.len, best.sum) > QUIET.luck)) return null
  const from = past[best.s].date, to = past[best.e].date
  const rated = past.slice(Math.max(0, best.s - QUIET.after), best.s).filter(r => has(r.mood)).at(-1)
  const { event } = best
  return { from, to, days: best.len, now: best.now, before: best.usual, base: [past[best.from].date, past[best.s - 1].date], going: to === shift(today, -1),
    last: rated ? { date: rated.date, mood: rated.mood } : null, event: event ? { title: String(event.title).trim(), date: event.date, gap: apart(event.date, from) } : null }
}

// One number a night and one a day, so five ratings on one hard night are one.
//   → { night, day, nights, days, from, to } or null when they don't really differ
export const LATE = { each: 8, diff: 0.4, luck: 0.05, back: 90 }
export function lateRatings(checkins = [], { today } = {}) {
  const night = new Map(), day = new Map()
  for (const c of checkins || []) {
    const at = Date.parse(c?.ts), v = Number(c?.moodFine ?? c?.mood)
    // Only ones made at the time: a day filled in later is stamped at its midnight.
    if (!Number.isFinite(at) || !(v > 0) || c.via === 'absence' || c.retrospective) continue
    const k = dayKey(new Date(at).getHours() < 6 ? at - 6 * 3600000 : at)
    if (k > today || apart(k, today) > LATE.back) continue
    const m = atNight(at) ? night : day; m.set(k, [...(m.get(k) || []), v])
  }
  const a = [...night.values()].map(mean), b = [...day.values()].map(mean)
  if (a.length < LATE.each || b.length < LATE.each || Math.abs(mean(a) - mean(b)) < LATE.diff || mixedP(a, b) > LATE.luck) return null
  const all = [...night.keys(), ...day.keys()].sort()
  return { night: mean(a), day: mean(b), nights: a.length, days: b.length, from: all[0], to: all.at(-1) }
}
