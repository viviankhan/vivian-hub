// src/lib/study.js
// ─────────────────────────────────────────────────────────────
// The study of you. You are the subject; Bloom is keeping the notebook.
//
// From what gets recorded each day (when the phone is first and last used,
// how long it is on, what you planned and what happened, the moods you log,
// when you reach work) it does three things:
//
//   1. FINDINGS    statements about how you run, each with what it rests on
//                  (how many days) and how sure it is. They start broad and
//                  get more specific as the days add up: first "you get up
//                  around 8", then weekdays against weekends, then "after a
//                  night on your phone past midnight, the next day's mood is
//                  lower". Each can be marked true or not-me, and that is kept.
//   2. PREDICTIONS what it expects of tomorrow (when you will get up, how
//                  much phone, how the mood will sit, whether the morning
//                  will slip), written down BEFORE the day happens.
//   3. THE SCORE   each prediction is checked against what actually happened
//                  and marked right or wrong. The running hit rate is the
//                  honest measure of how well Bloom knows you, and it is shown.
//
// Nothing here is a diagnosis. It is counting, comparing and guessing forward
// from your own records, and it says how thin the evidence is when it is thin.
//
//   dayRecords(input)                 → [{ date, dow, weekend, wake, bed, phone, night, video, mood, moods, planned, missed, arrive }]
//   findings(records)                 → [{ id, level, text, basis, n, sure }]
//   locked(records)                   → [{ text, need }]   what more days will unlock
//   predict(records, forDate)         → [{ id, kind, text, lo, hi, basis }]
//   score(prediction, record)         → true | false | null (can't tell yet)
//
// Pure: tests/study.test.mjs.
// ─────────────────────────────────────────────────────────────
const MIN = 60000, HOUR = 3600000, DAY = 86400000

export const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const dayStart = (key) => new Date(key + 'T00:00:00').getTime()
const median = (a) => { const s = [...a].sort((x, y) => x - y); if (!s.length) return null; const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
const quart = (a, q) => { const s = [...a].sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo) }
const has = (v) => v != null && Number.isFinite(v)
export const clock = (mins) => { const m = ((Math.round(mins) % 1440) + 1440) % 1440, h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }
export const dur = (mins) => { const m = Math.round(mins); return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h` }

// One row per day that has anything recorded.
//   sessions: [{ app, s, e }]   checkins: [{ ts, mood, moodFine }]
//   tasksOn(date) → [{ title, startMs, endMs, done, block }]   arrivals: { date: minutes }   today: 'YYYY-MM-DD'
export function dayRecords({ sessions = [], checkins = [], tasksOn = null, arrivals = {}, today, days = 60 } = {}) {
  const out = []
  const t0 = dayStart(today)
  for (let i = days - 1; i >= 0; i--) {
    const start = t0 - i * DAY, key = dayKey(start + 12 * HOUR)
    const use = sessions.filter(x => x.e > start && x.s < start + DAY)
    const morning = use.filter(x => x.s >= start + 3 * HOUR && x.s < start + 14 * HOUR).map(x => x.s)
    const wake = morning.length ? (Math.min(...morning) - start) / MIN : null
    // Bedtime: the last use between 6 PM and 4 AM the next morning.
    const late = sessions.filter(x => x.e > start + 18 * HOUR && x.e <= start + 28 * HOUR).map(x => x.e)
    const bed = late.length ? (Math.max(...late) - start) / MIN : null
    let phone = 0, night = 0, video = 0, end = -Infinity
    for (const x of [...use].sort((a, b) => a.s - b.s)) {
      const s = Math.max(x.s, start, end), e = Math.min(x.e, start + DAY)
      if (e > s) { phone += e - s; end = e; if (/crunchyroll|netflix|prime video|youtube|hulu|disney|twitch|tiktok/i.test(x.app || '')) video += e - s }
      const ns = Math.max(x.s, start), ne = Math.min(x.e, start + 5 * HOUR)
      if (ne > ns) night += ne - ns
    }
    const ms = checkins.map(c => ({ at: Date.parse(c.ts), v: Number(c.moodFine ?? c.mood) })).filter(c => c.at >= start && c.at < start + DAY && has(c.v))
    const tasks = tasksOn ? (tasksOn(key) || []).filter(t => !t.block && (t.endMs ?? t.startMs) < Math.min(Date.now(), start + DAY)) : []
    const missed = tasks.filter(t => !t.done)
    const early = tasks.filter(t => t.startMs < start + 10 * HOUR)
    const rec = {
      date: key, dow: new Date(start + 12 * HOUR).getDay(), weekend: [0, 6].includes(new Date(start + 12 * HOUR).getDay()),
      wake, bed, phone: use.length ? Math.round(phone / MIN) : null, night: use.length ? Math.round(night / MIN) : null, video: use.length ? Math.round(video / MIN) : null,
      mood: ms.length ? mean(ms.map(m => m.v)) : null, moods: ms.map(m => ({ hour: new Date(m.at).getHours(), v: m.v })),
      planned: tasks.length || null, missed: tasks.length ? missed.length : null,
      earlyPlanned: early.length || null, earlyMissed: early.length ? early.filter(t => !t.done).length : null,
      missedTitles: missed.map(t => t.title), plannedTitles: tasks.map(t => t.title),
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
  const add = (id, level, text, n, strong = true) => out.push({ id, level, text, n, basis: `${n} day${n === 1 ? '' : 's'}`, sure: sureness(n, strong) })
  const col = (k, rows = R) => rows.map(r => r[k]).filter(has)

  // ── Level 1: the plain shape of a day (3+ days) ──
  const wakes = col('wake')
  if (wakes.length >= 3) add('wake', 1, `You are first on your phone around ${clock(median(wakes))}. The middle half of your mornings fall between ${clock(quart(wakes, 0.25))} and ${clock(quart(wakes, 0.75))}.`, wakes.length)
  const beds = col('bed')
  if (beds.length >= 3) add('bed', 1, `Your phone goes down for the night around ${clock(median(beds))}.`, beds.length)
  const both = R.filter(r => has(r.wake)).map((r, i, a) => { const prev = R[R.indexOf(r) - 1]; return prev && has(prev.bed) && dayStart(r.date) - dayStart(prev.date) === DAY ? r.wake + 1440 - prev.bed : null }).filter(has).filter(x => x > 120 && x < 960)
  if (both.length >= 3) add('sleep', 1, `Between putting the phone down and picking it up again you get about ${dur(median(both))}. That is the most sleep you could be getting, not a measure of it.`, both.length)
  const phones = col('phone')
  if (phones.length >= 3) add('phone', 1, `A typical day has about ${dur(median(phones))} on the phone in the apps Bloom can see.`, phones.length)
  const moods = col('mood')
  if (moods.length >= 3) add('mood', 1, `Your logged mood averages ${mean(moods).toFixed(1)} of 5, and moves between ${Math.min(...moods).toFixed(1)} and ${Math.max(...moods).toFixed(1)} from day to day.`, moods.length)
  const withPlan = R.filter(r => r.planned)
  if (withPlan.length >= 3) { const p = withPlan.reduce((a, r) => a + r.planned, 0), m = withPlan.reduce((a, r) => a + r.missed, 0); add('follow', 1, `Of what you plan, about ${Math.round((1 - m / p) * 100)}% happens (${p - m} of ${p} planned things).`, withPlan.length) }
  const arr = col('arrive')
  if (arr.length >= 3) add('arrive', 1, `You reach work around ${clock(median(arr))}, give or take ${dur((quart(arr, 0.75) - quart(arr, 0.25)) / 2 || 5)}.`, arr.length)

  // ── Level 2: differences inside the week and the day (7+ days) ──
  if (R.length >= 7) {
    const wd = col('wake', R.filter(r => !r.weekend)), we = col('wake', R.filter(r => r.weekend))
    if (wd.length >= 3 && we.length >= 2 && Math.abs(median(we) - median(wd)) >= 30) add('wake-week', 2, `On weekends you get up about ${dur(Math.abs(median(we) - median(wd)))} ${median(we) > median(wd) ? 'later' : 'earlier'} than on weekdays (${clock(median(we))} against ${clock(median(wd))}).`, wd.length + we.length, Math.abs(median(we) - median(wd)) >= 60)
    const all = R.flatMap(r => r.moods)
    const part = (lo, hi) => all.filter(m => m.hour >= lo && m.hour < hi).map(m => m.v)
    const parts = [['mornings', part(5, 12)], ['afternoons', part(12, 18)], ['evenings', part(18, 24)]].filter(p => p[1].length >= 3)
    if (parts.length >= 2) {
      const lo = [...parts].sort((a, b) => mean(a[1]) - mean(b[1]))[0], hi = [...parts].sort((a, b) => mean(b[1]) - mean(a[1]))[0]
      if (mean(hi[1]) - mean(lo[1]) >= 0.5) add('mood-time', 2, `Your mood is lowest in the ${lo[0]} (${mean(lo[1]).toFixed(1)}) and highest in the ${hi[0]} (${mean(hi[1]).toFixed(1)}), going by when you check in.`, all.length ? new Set(R.filter(r => r.moods.length).map(r => r.date)).size : 0, mean(hi[1]) - mean(lo[1]) >= 1)
    }
    const titles = new Map()
    for (const r of R) { for (const t of r.plannedTitles || []) { const v = titles.get(t) || { n: 0, miss: 0 }; v.n++; titles.set(t, v) } for (const t of r.missedTitles || []) { const v = titles.get(t); if (v) v.miss++ } }
    const worst = [...titles].filter(([, v]) => v.n >= 4 && v.miss / v.n >= 0.5).sort((a, b) => b[1].miss / b[1].n - a[1].miss / a[1].n)[0]
    if (worst) add('skip', 2, `"${worst[0]}" is the plan that slips most: missed ${worst[1].miss} of the ${worst[1].n} times it came up.`, worst[1].n, worst[1].miss / worst[1].n >= 0.7)
    const em = R.filter(r => r.earlyPlanned)
    if (em.length >= 5) { const p = em.reduce((a, r) => a + r.earlyPlanned, 0), m = em.reduce((a, r) => a + r.earlyMissed, 0); if (m / p >= 0.3) add('morning-slip', 2, `Mornings are where plans slip: ${Math.round((m / p) * 100)}% of what you schedule before 10 AM does not happen.`, em.length, m / p >= 0.5) }
  }

  // ── Level 3: what follows what (14+ days) ──
  if (R.length >= 14) {
    const pairs = []
    for (let i = 1; i < R.length; i++) if (dayStart(R[i].date) - dayStart(R[i - 1].date) === DAY) pairs.push([R[i - 1], R[i]])
    const cmp = (id, test, pick, say, min = 0.4) => {
      const yes = pairs.filter(([a, b]) => test(a) === true && has(pick(b))).map(([, b]) => pick(b))
      const no = pairs.filter(([a, b]) => test(a) === false && has(pick(b))).map(([, b]) => pick(b))
      if (yes.length >= 3 && no.length >= 3 && Math.abs(mean(yes) - mean(no)) >= min) add(id, 3, say(mean(yes), mean(no), yes.length, no.length), yes.length + no.length, yes.length >= 5 && Math.abs(mean(yes) - mean(no)) >= min * 2)
    }
    cmp('night-mood', a => (has(a.bed) ? a.bed >= 24 * 60 + 30 : null), b => b.mood, (y, n) => `After a night your phone was still going past 12:30 AM, the next day's mood averages ${y.toFixed(1)}; after an earlier night, ${n.toFixed(1)}.`)
    cmp('night-wake', a => (has(a.bed) ? a.bed >= 24 * 60 + 30 : null), b => b.wake, (y, n) => `A late night moves the next morning: you are up around ${clock(y)} after one, ${clock(n)} otherwise.`, 30)
    cmp('night-miss', a => (has(a.bed) ? a.bed >= 24 * 60 + 30 : null), b => (b.planned ? b.missed / b.planned : null), (y, n) => `After a late night ${Math.round(y * 100)}% of the next day's plans are missed, against ${Math.round(n * 100)}% after an earlier one.`, 0.15)
    cmp('low-phone', a => (has(a.mood) ? a.mood <= 2.5 : null), b => b.phone, (y, n) => `The day after a low mood you spend ${dur(y)} on your phone, against ${dur(n)} after other days.`, 30)
    cmp('mood-holds', a => (has(a.mood) ? a.mood <= 2.5 : null), b => b.mood, (y, n) => `A low day tends to be followed by another: the day after one averages ${y.toFixed(1)}, against ${n.toFixed(1)} after better days.`, 0.5)
  }
  return out
}

// What more recording will open up, so the page can say what it is waiting for.
export function locked(records) {
  const n = (records || []).length, out = []
  if (n < 3) out.push({ text: 'The plain shape of your days: when you get up, phone time, mood, how much of a plan happens', need: 3 - n })
  if (n < 7) out.push({ text: 'Weekdays against weekends, the time of day your mood dips, which plans slip most', need: 7 - n })
  if (n < 14) out.push({ text: 'What follows what: how a late night changes the next day, whether a low day brings another', need: 14 - n })
  return out
}

// What Bloom expects of `forDate`, from every day before it.
export function predict(records, forDate) {
  const R = (records || []).filter(r => r.date < forDate), out = []
  if (R.length < 3) return out
  const d = new Date(forDate + 'T12:00:00'), weekend = [0, 6].includes(d.getDay())
  const like = R.filter(r => r.weekend === weekend), pool = (k) => { const a = like.map(r => r[k]).filter(has); return a.length >= 3 ? a : R.map(r => r[k]).filter(has) }
  const basis = (a) => `from ${a.length} ${like.length >= 3 ? (weekend ? 'weekend' : 'week') : ''}day${a.length === 1 ? '' : 's'}`.replace('  ', ' ')
  const range = (id, kind, a, pad, say) => { if (a.length < 3) return; const lo = quart(a, 0.25) - pad, hi = quart(a, 0.75) + pad; out.push({ id: `${forDate}:${id}`, kind: id, forDate, lo: Math.round(lo), hi: Math.round(hi), text: say(lo, hi), basis: basis(a) }) }
  range('wake', 'time', pool('wake'), 15, (lo, hi) => `You will first pick up your phone between ${clock(lo)} and ${clock(hi)}.`)
  range('phone', 'mins', pool('phone'), 15, (lo, hi) => `You will spend between ${dur(Math.max(0, lo))} and ${dur(hi)} on your phone.`)
  range('arrive', 'time', weekend ? [] : pool('arrive'), 10, (lo, hi) => `You will reach work between ${clock(lo)} and ${clock(hi)}.`)
  // Mood: yesterday's, pulled halfway back toward your usual.
  const moods = R.map(r => r.mood).filter(has), last = [...R].reverse().find(r => has(r.mood))
  if (moods.length >= 3 && last) { const c = (last.mood + mean(moods)) / 2; out.push({ id: `${forDate}:mood`, kind: 'mood', forDate, lo: Math.round((c - 0.8) * 10) / 10, hi: Math.round((c + 0.8) * 10) / 10, text: `If you log a mood, it will average between ${Math.max(1, c - 0.8).toFixed(1)} and ${Math.min(5, c + 0.8).toFixed(1)}.`, basis: `from your last mood (${last.mood.toFixed(1)}) and your usual (${mean(moods).toFixed(1)})` }) }
  const em = like.filter(r => r.earlyPlanned)
  if (em.length >= 3) { const slipDays = em.filter(r => r.earlyMissed > 0).length, p = slipDays / em.length; out.push({ id: `${forDate}:slip`, kind: 'slip', forDate, lo: p >= 0.5 ? 1 : 0, hi: p >= 0.5 ? 1 : 0, text: p >= 0.5 ? 'At least one thing planned before 10 AM will not happen.' : 'Everything planned before 10 AM will happen.', basis: `a morning plan slipped on ${slipDays} of ${em.length} such days` }) }
  return out
}

// Was it right? null when the day has not produced the thing being predicted.
export function score(p, rec) {
  if (!p || !rec) return null
  const v = p.kind === 'wake' ? rec.wake : p.kind === 'phone' ? rec.phone : p.kind === 'arrive' ? rec.arrive : p.kind === 'mood' ? rec.mood : p.kind === 'slip' ? (rec.earlyPlanned ? (rec.earlyMissed > 0 ? 1 : 0) : null) : null
  if (!has(v)) return null
  return v >= p.lo && v <= p.hi
}

// What Bloom asks YOU. Counting can say that mornings are your lowest, not
// why. Each question comes from a finding (or from a finding you marked
// "not me"), offers a few likely answers and room for your own, and is asked
// once: what you say is kept beside the finding.
//   answers: { questionId: { choice, text, at } }   feedback: { findingId: 'yes'|'no' }
// → up to `max` unanswered questions, most specific first.
export function questions(found, { feedback = {}, answers = {}, max = 2 } = {}) {
  const out = []
  const ask = (id, about, text, options) => { if (!(id in (answers || {}))) out.push({ id, about, text, options }) }
  for (const f of found || []) {
    if (feedback[f.id] === 'no') { ask(`no:${f.id}`, f.id, `You said this isn’t you: “${f.text}” What is off about it?`, ['The numbers are wrong', 'It was an unusual stretch', 'True, but not the point']); continue }
    if (f.id === 'mood-time') ask('q:mood-time', f.id, 'Your mood dips at one time of day more than others. What is it about that time?', ['Waking up itself', 'What is waiting for me', 'Being tired', 'Being alone', 'Not sure'])
    if (f.id === 'skip') ask('q:skip', f.id, `${f.text.split(' is the plan')[0]} keeps slipping. Why?`, ['I do it but don’t tick it', 'Wrong time of day', 'I forget', 'I don’t actually need it', 'I avoid it'])
    if (f.id === 'morning-slip') ask('q:morning-slip', f.id, 'A lot of what you plan before 10 AM doesn’t happen. What gets in the way?', ['I’m not up yet', 'Mornings take longer than I plan', 'I plan too much', 'I do them but don’t tick them'])
    if (f.id === 'night-mood' || f.id === 'night-wake' || f.id === 'night-miss') ask('q:late', f.id, 'On the nights your phone is still going past 12:30, what is keeping you up?', ['Can’t switch my head off', 'Scrolling or watching', 'Working or studying', 'Talking to someone', 'Not tired'])
    if (f.id === 'mood-holds') ask('q:mood-holds', f.id, 'A low day tends to bring another. What usually ends a low stretch for you?', ['Sleep', 'Seeing people', 'Getting something done', 'It just lifts', 'Not sure'])
    if (f.id === 'follow') ask('q:follow', f.id, 'When a plan doesn’t happen, what is the usual reason?', ['Ran out of time', 'Ran out of energy', 'Something else came up', 'I planned more than a day holds'])
    if (f.id === 'wake') ask('q:wake', f.id, 'Is the first time you touch your phone when you actually wake up?', ['Yes, within minutes', 'No, I’m up a while first', 'No, I lie there a while first'])
  }
  if (!(found || []).length) ask('q:goal', null, 'What would you most like Bloom to work out about you?', ['What sets off a low stretch', 'What sets off a high one', 'Why plans slip', 'How I really spend my time'])
  const rank = (q) => (q.id.startsWith('no:') ? 0 : ['q:late', 'q:mood-holds', 'q:mood-time', 'q:skip', 'q:morning-slip'].includes(q.id) ? 1 : 2)
  return out.sort((a, b) => rank(a) - rank(b)).slice(0, max)
}
