// src/lib/study.js
// ─────────────────────────────────────────────────────────────
// The study of you. You are the subject; Bloom is keeping the notebook.
//
// From what gets recorded each day (when the phone is first and last used,
// how long it is on, the moods you log,
// when you reach work) it does three things:
//
//   1. FINDINGS    statements about how you run, each with what it rests on
//                  (how many days) and how sure it is. They start broad and
//                  get more specific as the days add up: first "you get up
//                  around 8", then weekdays against weekends, then "after a
//                  night on your phone past midnight, the next day's mood is
//                  lower". Each can be marked true or not-me, and that is kept.
//   2. PREDICTIONS what it expects of tomorrow (when you will get up, how
//                  much phone use, or what mood you might log), written down BEFORE the day happens.
//   3. THE SCORE   each prediction is checked against what actually happened
//                  and marked right or wrong. The running hit rate is the
//                  honest measure of how well Bloom knows you, and it is shown.
//
// Nothing here is a diagnosis. It is counting, comparing and guessing forward
// from your own records, and it says how thin the evidence is when it is thin.
//
//   dayRecords(input)                 → [{ date, dow, weekend, wake, bed, phone, night, video, mood, moods, arrive }]
//   findings(records)                 → [{ id, level, text, basis, n, sure }]
//   locked(records)                   → [{ text, need }]   what more days will unlock
//   predict(records, forDate)         → [{ id, kind, text, lo, hi, basis }]
//   score(prediction, record)         → true | false | null (can't tell yet)
//
// Pure: tests/study.test.mjs.
// ─────────────────────────────────────────────────────────────
import { rated, beside } from './ratingWords.js'
const MIN = 60000, HOUR = 3600000, DAY = 86400000

export const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const dayStart = (key) => new Date(key + 'T00:00:00').getTime()
const median = (a) => { const s = [...a].sort((x, y) => x - y); if (!s.length) return null; const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
const quart = (a, q) => { const s = [...a].sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo) }
const has = (v) => v != null && Number.isFinite(v)
// A mood rated between 10 PM and 6 AM, or in answer to being late or a late night, can be about the hour
// itself. A day filled in afterwards is stamped at its midnight and isn't one of these.
export const atNight = (ms) => { const h = new Date(ms).getHours(); return h >= 22 || h < 6 }
export const ratedLate = (c) => c?.via === 'late' || c?.via === 'night' || (c?.via !== 'absence' && !c?.retrospective && atNight(Date.parse(c?.ts)))
export const clock = (mins) => { const m = ((Math.round(mins) % 1440) + 1440) % 1440, h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }
export const dur = (mins) => { const m = Math.round(mins); return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h` }

// The first phone use after the longest quiet stretch that ends between 3 AM and
// 2 PM. Still being on the phone at 3 AM isn't waking up at 3 AM. With no quiet
// stretch of 2 hours, when it was isn't known.
function wokeAt(sessions, start) {
  const near = sessions.filter(x => x.e > start - 12 * HOUR && x.s < start + 14 * HOUR).sort((a, b) => a.s - b.s)
  let end = null, best = null, most = 2 * HOUR
  for (const x of near) {
    const quiet = end == null ? null : x.s - end
    if (x.s >= start + 3 * HOUR && (quiet == null ? best == null : quiet >= most)) { best = x.s; if (quiet != null) most = quiet }
    end = Math.max(end ?? -Infinity, x.e)
  }
  return best == null ? null : (best - start) / MIN
}

// One row per day that has anything recorded.
//   sessions: [{ app, s, e }]   checkins: [{ ts, mood, moodFine }]
//   arrivals: { date: minutes }   today: 'YYYY-MM-DD'
export function dayRecords({ sessions = [], checkins = [], arrivals = {}, today, days = 60 } = {}) {
  const out = []
  const t0 = dayStart(today)
  for (let i = days - 1; i >= 0; i--) {
    const start = t0 - i * DAY, key = dayKey(start + 12 * HOUR)
    const use = sessions.filter(x => x.e > start && x.s < start + DAY)
    const wake = wokeAt(sessions, start)
    // Bedtime: the last use between 6 PM and 4 AM the next morning.
    const late = sessions.filter(x => x.e > start + 18 * HOUR && x.e <= start + 28 * HOUR).map(x => x.e)
    const bed = late.length ? (Math.max(...late) - start) / MIN : null
    let phone = 0, night = 0, video = 0, ai = 0, end = -Infinity
    for (const x of [...use].sort((a, b) => a.s - b.s)) {
      const s = Math.max(x.s, start, end), e = Math.min(x.e, start + DAY)
      if (e > s) { phone += e - s; end = e; if (/crunchyroll|netflix|prime video|youtube|hulu|disney|twitch|tiktok/i.test(x.app || '')) video += e - s; if (/^(claude|chatgpt)\b/i.test(x.app || '')) ai += e - s }
      const ns = Math.max(x.s, start), ne = Math.min(x.e, start + 5 * HOUR)
      if (ne > ns) night += ne - ns
    }
    const ms = checkins.map(c => ({ at: Date.parse(c.ts), v: Number(c.moodFine ?? c.mood), late: ratedLate(c) })).filter(c => c.at >= start && c.at < start + DAY && has(c.v))
    const rec = {
      date: key, dow: new Date(start + 12 * HOUR).getDay(), weekend: [0, 6].includes(new Date(start + 12 * HOUR).getDay()),
      wake, bed, phone: use.length ? Math.round(phone / MIN) : null, night: use.length ? Math.round(night / MIN) : null, video: use.length ? Math.round(video / MIN) : null, ai: use.length ? Math.round(ai / MIN) : null,
      mood: ms.length ? mean(ms.map(m => m.v)) : null, moods: ms.map(m => ({ hour: new Date(m.at).getHours(), v: m.v })),
      // Without what was rated late at night: 12:30 AM is before that night's sleep, not after it.
      moodDay: mean(ms.filter(m => !m.late).map(m => m.v)),
      arrive: has(arrivals[key]) ? arrivals[key] : null,
    }
    // A day counts once there is a sign of you in it: the phone, a mood, an
    // arrival. A day that only has plans on it (every repeating task, back to
    // before Bloom was watching) says nothing about what you did.
    if (has(rec.wake) || has(rec.mood) || has(rec.arrive)) out.push(rec)
  }
  return out
}

// How sure, in a word. n is how many days stand behind it; strong says the
// difference found is large next to the spread.
const sureness = (n, strong = true) => (n >= 21 && strong ? 'well supported' : n >= 10 && strong ? 'likely' : n >= 5 ? 'early pattern' : 'first guess')
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function findings(records) {
  const R = records || [], out = []
  // note: what the number is and isn't, shown under it.
  const add = (id, level, text, n, strong = true, note = '') => out.push({ id, level, text, note, n, basis: `${n} day${n === 1 ? '' : 's'}`, sure: sureness(n, strong) })
  const col = (k, rows = R) => rows.map(r => r[k]).filter(has)

  // ── Level 1: the plain shape of a day (3+ days) ──
  const wakes = col('wake')
  if (wakes.length >= 3) add('wake', 1, `Your first recorded phone activity is usually around ${clock(median(wakes))}. Half the mornings in your records fall between ${clock(quart(wakes, 0.25))} and ${clock(quart(wakes, 0.75))}.`, wakes.length)
  const beds = col('bed')
  if (beds.length >= 3) add('bed', 1, `Your phone usually goes quiet for the night around ${clock(median(beds))}.`, beds.length)
  const both = R.filter(r => has(r.wake)).map((r, i, a) => { const prev = R[R.indexOf(r) - 1]; return prev && has(prev.bed) && dayStart(r.date) - dayStart(prev.date) === DAY ? r.wake + 1440 - prev.bed : null }).filter(has).filter(x => x > 120 && x < 960)
  if (both.length >= 3) add('sleep', 1, `Your phone tends to be quiet for about ${dur(median(both))} overnight.`, both.length, true, 'That’s the gap between the last and first recorded phone activity, not the amount of sleep you got.')
  const phones = col('phone')
  if (phones.length >= 3) add('phone', 1, `There’s usually about ${dur(median(phones))} of recorded phone time in your day.`, phones.length, true, 'That’s only time in the apps Bloom can see.')
  const moods = col('mood')
  if (moods.length >= 3) add('mood', 1, moods.length < 5 ? `Your ${moods.length} recent mood ratings were ${rated(mean(moods))} on average.` : `Your mood has been ${rated(mean(moods))} on average lately${rated(Math.min(...moods)) === rated(Math.max(...moods)) ? '' : `, going from ${rated(Math.min(...moods))} to ${rated(Math.max(...moods))}`}.`, moods.length)
  const arr = col('arrive')
  if (arr.length >= 3) add('arrive', 1, `Your workplace check-ins usually begin around ${clock(median(arr))}.`, arr.length, true, `Recorded arrivals have tended to be within about ${dur((quart(arr, 0.75) - quart(arr, 0.25)) / 2 || 5)} of that.`)

  // ── Level 2: differences inside the week and the day (7+ days) ──
  if (R.length >= 7) {
    const wd = col('wake', R.filter(r => !r.weekend)), we = col('wake', R.filter(r => r.weekend))
    if (wd.length >= 3 && we.length >= 2 && Math.abs(median(we) - median(wd)) >= 30) add('wake-week', 2, `Your first recorded phone activity is usually about ${dur(Math.abs(median(we) - median(wd)))} ${median(we) > median(wd) ? 'later' : 'earlier'} on weekends (${clock(median(we))}) than weekdays (${clock(median(wd))}).`, wd.length + we.length, Math.abs(median(we) - median(wd)) >= 60)
    const all = R.flatMap(r => r.moods)
    const part = (lo, hi) => all.filter(m => m.hour >= lo && m.hour < hi).map(m => m.v)
    const parts = [['mornings', part(5, 12)], ['afternoons', part(12, 18)], ['evenings', part(18, 24)]].filter(p => p[1].length >= 3)
    if (parts.length >= 2) {
      const lo = [...parts].sort((a, b) => mean(a[1]) - mean(b[1]))[0], hi = [...parts].sort((a, b) => mean(b[1]) - mean(a[1]))[0]
      if (mean(hi[1]) - mean(lo[1]) >= 0.5) add('mood-time', 2, `You tend to give your ${hi[0]} the highest mood ratings and your ${lo[0]} the lowest.`, all.length ? new Set(R.filter(r => r.moods.length).map(r => r.date)).size : 0, mean(hi[1]) - mean(lo[1]) >= 1, `On average ${rated(mean(hi[1]))} across ${hi[1].length} check-ins, compared with ${beside(mean(lo[1]), mean(hi[1]))} across ${lo[1].length}.`)
    }
  }

  // ── Level 3: what follows what (14+ days) ──
  if (R.length >= 14) {
    const pairs = []
    for (let i = 1; i < R.length; i++) if (dayStart(R[i].date) - dayStart(R[i - 1].date) === DAY) pairs.push([R[i - 1], R[i]])
    const cmp = (id, test, pick, say, min = 0.4, note = '') => {
      const yes = pairs.filter(([a, b]) => test(a) === true && has(pick(b))).map(([, b]) => pick(b))
      const no = pairs.filter(([a, b]) => test(a) === false && has(pick(b))).map(([, b]) => pick(b))
      if (yes.length >= 3 && no.length >= 3 && Math.abs(mean(yes) - mean(no)) >= min) add(id, 3, say(mean(yes), mean(no), yes.length, no.length), yes.length + no.length, yes.length >= 5 && Math.abs(mean(yes) - mean(no)) >= min * 2, note)
    }
    cmp('night-mood', a => (has(a.bed) ? a.bed >= 24 * 60 + 30 : null), b => (b.moodDay !== undefined ? b.moodDay : b.mood), (y, n) => `After nights when your phone was still active past 12:30 AM, you rated your mood ${rated(y)} on average the next day, compared with ${beside(n, y)} after earlier nights.`)
    cmp('night-wake', a => (has(a.bed) ? a.bed >= 24 * 60 + 30 : null), b => b.wake, (y, n) => `After nights your phone was active past 12:30 AM, your first recorded phone activity the next day tended to be around ${clock(y)}, compared with ${clock(n)} after earlier nights.`, 30)
    cmp('low-phone', a => (has(a.mood) ? a.mood <= 2.5 : null), b => b.phone, (y, n) => `You recorded about ${dur(y)} of phone time the day after a low mood rating, compared with ${dur(n)} after other days.`, 30, 'Low means a day rated between low and okay, or under.')
    cmp('mood-holds', a => (has(a.mood) ? a.mood <= 2.5 : null), b => b.mood, (y, n) => `After a low day, your next day’s mood was ${rated(y)} on average, compared with ${beside(n, y)} after the other days.`, 0.5)
  }
  return out
}

// What more recording will open up, so the page can say what it is waiting for.
export function locked(records) {
  const n = (records || []).length, out = []
  if (n < 3) out.push({ text: 'I’d like to understand how your mornings, phone time and mood fit together.', need: 3 - n })
  if (n < 7) out.push({ text: 'I’m looking for differences between weekdays and weekends.', need: 7 - n })
  if (n < 14) out.push({ text: 'I’m still learning what tends to follow a late night or a low day.', need: 14 - n })
  return out
}

// What Bloom expects of `forDate`, from every day before it.
//   notIn: you are off or working remotely that day, so no arrival is guessed.
export function predict(records, forDate, { notIn = false } = {}) {
  const R = (records || []).filter(r => r.date < forDate), out = []
  if (R.length < 3) return out
  const d = new Date(forDate + 'T12:00:00'), weekend = [0, 6].includes(d.getDay())
  // The days a guess is made from: the same kind of day where at least 3 have
  // this recorded, otherwise all of them. What it says it rests on is counted
  // from the same days (ChatGPT, comms #52).
  const NONE = { a: [], of: '' }, WHAT = { wake: 'a first phone use', phone: 'phone time', arrive: 'an arrival' }
  const pool = (k) => {
    const like = R.filter(r => r.weekend === weekend).map(r => r[k]).filter(has), all = R.map(r => r[k]).filter(has)
    return like.length >= 3 ? { a: like, of: `Based on ${like.length} comparable ${weekend ? 'weekend days' : 'weekdays'} with ${WHAT[k]} recorded.` } : { a: all, of: `Based on ${all.length} days with ${WHAT[k]} recorded.` }
  }
  const range = (id, kind, { a, of }, pad, say) => { if (a.length < 3) return; const lo = quart(a, 0.25) - pad, hi = quart(a, 0.75) + pad; out.push({ id: `${forDate}:${id}`, kind: id, forDate, lo: Math.round(lo), hi: Math.round(hi), text: say(lo, hi), basis: of }) }
  range('wake', 'time', pool('wake'), 15, (lo, hi) => `My guess is your first recorded phone activity will be between ${clock(lo)} and ${clock(hi)} tomorrow.`)
  range('phone', 'mins', pool('phone'), 15, (lo, hi) => `You might record somewhere between ${dur(Math.max(0, lo))} and ${dur(hi)} of phone time tomorrow.`)
  range('arrive', 'time', weekend || notIn ? NONE : pool('arrive'), 10, (lo, hi) => `If you’re going in tomorrow, I’d expect your first workplace check-in between ${clock(lo)} and ${clock(hi)}.`)
  // Mood: yesterday's, pulled halfway back toward your usual.
  const moods = R.map(r => r.mood).filter(has), last = [...R].reverse().find(r => has(r.mood))
  if (moods.length >= 3 && last) { const c = (last.mood + mean(moods)) / 2; out.push({ id: `${forDate}:mood`, kind: 'mood', forDate, lo: Math.round((c - 0.8) * 10) / 10, hi: Math.round((c + 0.8) * 10) / 10, text: `If you check in tomorrow, I’d expect your mood to be around ${rated(c)}, based on your recent ratings.`, basis: `Based on your most recent recorded rating (${rated(last.mood)}) and your usual (${rated(mean(moods))}).` }) }
  return out
}

// A past guess beside what was recorded, in words.
export function howItWent(p, rec) {
  const v = p.kind === 'wake' ? rec?.wake : p.kind === 'phone' ? rec?.phone : p.kind === 'arrive' ? rec?.arrive : p.kind === 'mood' ? rec?.mood : null
  const f = p.kind === 'phone' ? (x) => dur(Math.max(0, x)) : p.kind === 'mood' ? (x) => rated(x) : clock
  const what = { wake: 'First phone activity', phone: 'Phone time', arrive: 'Workplace check-in', mood: 'Mood' }[p.kind] || ''
  return `${what}: I guessed ${f(p.lo)} to ${f(p.hi)}. ${has(v) ? `You recorded ${f(v)}.` : 'I couldn’t check this one.'}`
}

// Written down once its day had begun: not a guess ahead, so it isn't scored.
export const madeLate = (p) => !!p && Number.isFinite(p.madeAt) && !!p.forDate && p.madeAt >= dayStart(p.forDate)
// Was it right? null when the day has not produced the thing being predicted.
export function score(p, rec) {
  if (!p || !rec || madeLate(p)) return null
  const v = p.kind === 'wake' ? rec.wake : p.kind === 'phone' ? rec.phone : p.kind === 'arrive' ? rec.arrive : p.kind === 'mood' ? rec.mood : null
  if (!has(v)) return null
  return v >= p.lo && v <= p.hi
}

// What Bloom asks YOU. Counting can say that mornings are your lowest, not
// why. Each question comes from a finding (or from a finding you marked
// "not me"), offers a few likely answers and room for your own, and is asked
// once: what you say is kept beside the finding.
//   answers: { questionId: { choice, text, at } }   feedback: { findingId: 'yes'|'no'|'hide' }
// → up to `max` unanswered questions, most specific first.
export function questions(found, { feedback = {}, answers = {}, max = 2 } = {}) {
  const out = []
  const ask = (id, about, text, options) => { if (!(id in (answers || {}))) out.push({ id, about, text, options }) }
  for (const f of found || []) {
    if (feedback[f.id] === 'no') { ask(`no:${f.id}`, f.id, `You said this is wrong: “${f.text}” What is off about it?`, ['The numbers are wrong', 'It was an unusual stretch', 'True, but not the point']); continue }
    if (f.id === 'mood-time') ask('q:mood-time', f.id, 'You tend to rate your mood lower at one time of day. What is it about that time?', ['Waking up itself', 'What is waiting for me', 'Being tired', 'Being alone', 'Not sure'])
    if (f.id === 'night-mood' || f.id === 'night-wake') ask('q:late', f.id, 'On the nights your phone is still going past 12:30, what is keeping you up?', ['Can’t switch my head off', 'Scrolling or watching', 'Working or studying', 'Talking to someone', 'Not tired'])
    if (f.id === 'mood-holds') ask('q:mood-holds', f.id, 'A low day tends to bring another. What usually ends a low stretch for you?', ['Sleep', 'Seeing people', 'Getting something done', 'It just lifts', 'Not sure'])
    if (f.id === 'wake') ask('q:wake', f.id, 'Is the first time you touch your phone when you actually wake up?', ['Yes, within minutes', 'No, I’m up a while first', 'No, I lie there a while first'])
  }
  if (!(found || []).length) ask('q:goal', null, 'What would you most like Bloom to work out about you?', ['What sets off a low stretch', 'What sets off a high one', 'Why plans slip', 'How I really spend my time'])
  const rank = (q) => (q.id.startsWith('no:') ? 0 : ['q:late', 'q:mood-holds', 'q:mood-time'].includes(q.id) ? 1 : 2)
  return out.sort((a, b) => rank(a) - rank(b)).slice(0, max)
}
