// src/lib/wins.js
// ─────────────────────────────────────────────────────────────
// Wins: the things you did that you're proud of.
//
// A send you'd been working on for months, a hard exam, a talk that went well.
// These are easy to forget to write down, and they are what's worth hearing
// about on a bad day. So Bloom does three things with them:
//
//   1. Asks at the moment one is most likely: right after an effortful
//      activity (the gym, a climb, a run, a class, an exam) has just ended,
//      and once a week on Sunday evening ("what went well this week?").
//   2. Keeps them, dated, in the synced mind blob (mind.wins).
//   3. Brings one back when you log a low mood: a big one from the last
//      few months, so a funk is met with evidence.
//
// Pure: tests/wins.test.mjs.
// ─────────────────────────────────────────────────────────────

const DAY = 86400000
const clean = (s, n = 200) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n)
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''))

// An activity whose end is a good moment to ask "anything you're proud of?"
// Matched on the activity's name (what Bloom logged from where you were, or
// what you called it).
export const EFFORT_WORDS = ['gym', 'climb', 'boulder', 'crag', 'run', 'race', 'lift', 'workout', 'yoga', 'swim', 'hike', 'bike', 'ride a bike', 'practice', 'lesson', 'class', 'exam', 'test', 'quiz', 'mcat', 'presentation', 'talk', 'interview', 'recital', 'piano', 'salsa', 'dance', 'match', 'game', 'competition']
const SKIP_WORDS = ['bus ride', 'car ride', 'walk', 'home', 'sleep']
export function isEffort(title = '') {
  const t = String(title || '').toLowerCase()
  if (!t || SKIP_WORDS.some(w => t === w)) return false
  return EFFORT_WORDS.some(w => new RegExp(`(^|[^a-z])${w.replace(/ /g, '\\s+')}`).test(t))
}

// One win: { id, date, text, big, at, via }
//   via: 'asked' (Bloom asked after something), 'week' (the Sunday question),
//        'added' (you wrote it in yourself)
export function normalizeWins(list) {
  const out = []
  const seen = new Set()
  for (const w of Array.isArray(list) ? list : []) {
    const text = clean(w?.text)
    if (!text || !isDate(w?.date)) continue
    const id = clean(w.id, 40) || `w-${w.date}-${out.length}`
    if (seen.has(id)) continue
    seen.add(id)
    out.push({ id, date: w.date, text, big: w.big === true, at: Number(w.at) || 0, via: ['asked', 'week', 'added'].includes(w.via) ? w.via : 'added', ...(w.about ? { about: clean(w.about, 80) } : {}) })
  }
  return out.sort((a, b) => (a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1)).slice(0, 500)
}

export function makeWin({ text, date, big = false, via = 'added', about = '', now = Date.now() }) {
  const t = clean(text)
  if (!t || !isDate(date)) return null
  return { id: `w-${now.toString(36)}`, date, text: t, big: !!big, at: now, via, ...(about ? { about: clean(about, 80) } : {}) }
}

// ── When to ask ──────────────────────────────────────────────────
//   activities: [{ title, endMs }] things that ended today (place stays, named time)
//   answered:   mind.answered (keys already asked)
// → { kind: 'after'|'week', key, keys, about, reason } | null
//
// After an effortful activity: from 10 minutes to 4 hours after it ended, once
// per activity, at most twice a day. On Sunday from 7 PM: the week, once.
export function winAskFor({ today, now = Date.now(), activities = [], answered = {}, rules = {}, weekday = new Date(now).getDay(), hour = new Date(now).getHours() } = {}) {
  if (rules.askWins === false || !today) return null
  const a = answered || {}
  const asked = Object.keys(a).filter(k => k.startsWith(`win:${today}:`))
  if (asked.includes(`win:${today}:off`)) return null
  if (asked.length < 2) {
    const act = (activities || [])
      .filter(x => x && isEffort(x.title) && Number.isFinite(x.endMs) && now - x.endMs >= 10 * 60000 && now - x.endMs <= 4 * 3600000)
      .sort((x, y) => y.endMs - x.endMs)
      .find(x => !(`win:${today}:${clean(x.title, 60).toLowerCase()}` in a))
    if (act) {
      const key = `win:${today}:${clean(act.title, 60).toLowerCase()}`
      return { kind: 'after', key, keys: [key], about: act.title, reason: `You just finished ${act.title.toLowerCase().startsWith('at ') ? 'being ' + act.title.toLowerCase() : act.title}.` }
    }
  }
  if (weekday === 0 && hour >= 19) {
    const key = `win:week:${today}`
    if (!(key in a)) return { kind: 'week', key, keys: [key], about: 'this week', reason: 'It’s the end of the week.' }
  }
  return null
}

// ── What to bring back on a low day ─────────────────────────────
//   checkins: [{ ts, mood, moodFine }] (mood on the 1–5 scale; ≤ 2.2 is low)
// → { key, win, ago } | null — once a day, only after a low mood in the last
// three hours, and only when there is a win from the last 120 days to show.
// Big wins come first; among them, the day decides which, so it isn't always
// the same one.
export function winToRemember({ today, now = Date.now(), wins = [], checkins = [], answered = {} } = {}) {
  if (!today) return null
  const key = `winback:${today}`
  if (key in (answered || {})) return null
  const low = (checkins || []).some(c => {
    const at = Date.parse(c?.ts), m = Number(c?.moodFine ?? c?.mood)
    return Number.isFinite(at) && at <= now && now - at < 3 * 3600000 && m <= 2.2
  })
  if (!low) return null
  const t0 = Date.parse(today + 'T12:00:00')
  const pool = normalizeWins(wins).filter(w => { const d = Date.parse(w.date + 'T12:00:00'); return d <= t0 && t0 - d <= 120 * DAY })
  if (!pool.length) return null
  const big = pool.filter(w => w.big)
  const from = big.length ? big : pool
  const n = Number(today.replace(/-/g, '')) || 0
  const win = from[n % from.length]
  return { key, keys: [key], win, ago: agoText(win.date, today) }
}

export function agoText(date, today) {
  const d = Math.round((Date.parse(today + 'T12:00:00') - Date.parse(date + 'T12:00:00')) / DAY)
  if (!Number.isFinite(d)) return ''
  if (d <= 0) return 'today'
  if (d === 1) return 'yesterday'
  if (d < 14) return `${d} days ago`
  if (d < 60) return `${Math.round(d / 7)} weeks ago`
  return `${Math.round(d / 30)} months ago`
}

// Wins over a window, for the "You" view: how many, how many big, and the list.
export function winsSummary(wins = [], { today, days = 30 } = {}) {
  const t0 = Date.parse(today + 'T12:00:00')
  const list = normalizeWins(wins).filter(w => { const d = Date.parse(w.date + 'T12:00:00'); return d <= t0 && t0 - d < days * DAY })
  return { count: list.length, big: list.filter(w => w.big).length, list }
}
