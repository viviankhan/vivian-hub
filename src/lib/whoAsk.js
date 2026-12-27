// What Bloom doesn't know about you and can't work out. Vivian (2026-12-27):
// "the blob is hungry for more information to add to the data set to flesh out
// who I am". Bloom counts what happens. It can't count who someone is to you,
// why a goal is yours, or what a thing does for you, so it asks those, from what
// it has already seen, and never one that would fit anybody.
//
//   nextWho({ entries, goals, feelings, checkins, answers, asked, plan, now }) → { key, say } | null
//     entries:  lib/insights.js entries tagged with .people
//     goals:    the saved goals, in order    feelings: { [id]: name }
//     answers:  the `study` blob's answers, by the same keys: one that's there is never asked again
//     asked:    { [key]: { at, asks, answered, closed } }, the follow_ups store
//
// One a day at most, when you're free, never after a low mood. Closed with ×,
// that one is never asked again. Pure: tests/whoAsk.test.mjs.
import { dayKey } from './study.js'
import { MOVE } from './scientist.js'

const HOUR = 3600000, DAY = 24 * HOUR
export const WHO = { person: 4, back: 60, goal: 3, feeling: 4, move: 3, from: 9, to: 22, open: HOUR, low: 6 * HOUR, every: 20 * HOUR, tired: 4 * DAY }
const GLAD = new Set(['contentment', 'joy', 'happiness', 'calm', 'gratitude', 'excitement', 'pride', 'love', 'hope'])
const slug = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')

// Everything there is to ask, the best supported first.
export function gaps({ entries = [], goals = [], feelings = {}, checkins = [], now }) {
  const from = dayKey(now - WHO.back * DAY), today = dayKey(now), near = entries.filter(e => e?.date >= from && e.date <= today), out = []
  const days = (list, of) => { const m = new Map(); for (const x of list) for (const k of of(x)) m.set(k, (m.get(k) || new Set()).add(x.date || dayKey(Date.parse(x.ts)))); return [...m].map(([k, d]) => [k, d.size]).sort((a, b) => b[1] - a[1]) }
  // One plain first name, or a first and last: a title that leads with a subject can look like a name.
  for (const [name, n] of days(near, e => e.people || [])) if (n >= WHO.person && /^\p{Lu}[\p{Ll}'’-]+$/u.test(name)) out.push({ key: `who:person:${slug(name)}`, say: `Who’s ${name} to you?`, n })
  // The reason saved with a goal can be Bloom's own words, so it isn't taken for yours.
  goals.slice(0, WHO.goal).forEach((g, i) => { if (g?.id && g.name) out.push({ key: `who:goal:${g.id}`, say: `What do you want out of ${g.name}?`, n: 12 - i * 2 }) })
  const move = days(near, e => { const m = MOVE.exec(e.title || ''); return m ? [m[1].toLowerCase()] : [] })[0]
  if (move && move[1] >= WHO.move && /ing$/.test(move[0])) out.push({ key: `who:move:${slug(move[0])}`, say: `What does ${move[0]} do for you?`, n: 7 })
  const glad = days(checkins.filter(c => Date.parse(c?.ts) > now - WHO.back * DAY), c => c.emotions || []).find(([id, n]) => n >= WHO.feeling && GLAD.has(slug(feelings[id] || id)))
  if (glad) out.push({ key: `who:feel:${slug(glad[0])}`, say: `You’ve tagged ${String(feelings[glad[0]] || glad[0]).toLowerCase()} on ${glad[1]} days. What usually brings it?`, n: 9 })
  return out.sort((a, b) => b.n - a.n || a.key.localeCompare(b.key))
}

export function nextWho({ answers = {}, asked = {}, checkins = [], plan = [], now, ...rest }) {
  const h = new Date(now).getHours(), mine = Object.entries(asked || {}).filter(([k]) => k.startsWith('who:'))
  const done = (k) => !!answers[k] || !!asked[k]?.answered || !!asked[k]?.closed, all = () => gaps({ checkins, now, ...rest })
  if (h < WHO.from || h >= WHO.to || plan.some(p => !p.block && !p.done && p.s <= now && p.e > now)) return null
  if (checkins.some(c => { const t = Date.parse(c?.ts); return t <= now && now - t < WHO.low && c.mood != null && c.mood <= 2 })) return null
  // The one that's up now stays a while.
  const up = mine.find(([k, r]) => now - r.at >= 0 && now - r.at < WHO.open && !done(k))
  if (up) return all().find(x => x.key === up[0]) || null
  // Two put away in a row, and it waits longer.
  const last = mine.map(([, r]) => r).sort((a, b) => Math.max(b.answered || 0, b.closed || 0, b.at || 0) - Math.max(a.answered || 0, a.closed || 0, a.at || 0))
  const wait = last.length > 1 && last.slice(0, 2).every(r => r.closed) ? WHO.tired : WHO.every
  if (last.some(r => now - Math.max(r.answered || 0, r.closed || 0, r.at || 0) < wait)) return null
  // One left alone three times has had its answer.
  return all().find(x => !done(x.key) && (asked[x.key]?.asks || 0) < 3) || null
}
