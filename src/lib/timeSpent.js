// Where your time went: what the tasks you checked off, and time you logged by
// hand, add up to. Lately beside the 4 weeks before, and month by month.
//
// Vivian (2026-12-27): "Tasks are obviously relevant to everything", "how I spend my time is" very
// "important and relevant".
//
//   timeSpent({ entries, goals, today }) → { head, sub, long, glance, mins } | null
//
// Things that count toward the same goal are one, by the goal's name. The rest go
// by their own title. Only what has a length counts, and it says so. Sleep isn't
// something you spent time on, and a title that is hard on you is never read back.
//
// Pure: tests/timeSpent.test.mjs.
import { hrs, matchGoal } from './compass.js'
import { dayKey } from './study.js'

export const SPENT = { mins: 60, days: 2, monthMins: 180, months: 3, back: 6 }
export const LEAVE = /^(sleep|nap|bedtime)\b|\b(wast(e|ed|ing)|nothing|procrastinat\w*|rotting|failed)\b/i   // also goodnight.js, for the synopsis at the fire
const back = (key, n) => dayKey(new Date(key + 'T12:00:00').getTime() - n * 86400000)
const list = (a) => new Intl.ListFormat('en-US').format(a)

export function timeSpent({ entries = [], goals = [], today }) {
  const timed = (entries || []).filter(e => e?.date && e.date <= today && Number(e.mins) > 0 && !LEAVE.test(String(e.title || '')))
  const names = new Map()
  const top = (rows) => {
    const by = new Map()
    for (const e of rows) {
      const g = goals.find(x => x.id === (e.goal || matchGoal({ ...e, cat: '' }, goals))), key = g ? 'goal:' + g.id : String(e.title).toLowerCase().trim()
      if (!names.has(key)) names.set(key, g ? g.name : String(e.title).trim())
      by.set(key, (by.get(key) || 0) + Number(e.mins))
    }
    return [...by].sort((a, b) => b[1] - a[1]).map(([key, mins]) => ({ key, name: names.get(key), mins }))
  }
  const week = timed.filter(e => e.date > back(today, 7)), now = top(week)
  if (!now.length || now[0].mins < SPENT.mins || new Set(week.map(e => e.date)).size < SPENT.days) return null
  const before = top(timed.filter(e => e.date <= back(today, 7) && e.date > back(today, 35))), was = before[0]?.mins >= SPENT.mins ? before[0] : null
  const next = now.slice(1, 3).filter(x => x.mins >= 15), first = now[0]
  // A month at a time, what took the most. A month with little logged is left out.
  const months = [...new Set(timed.map(e => e.date.slice(0, 7)))].sort().slice(-SPENT.back).map(m => { const rows = timed.filter(e => e.date.startsWith(m)); return { m, first: top(rows)[0], all: rows.reduce((a, e) => a + Number(e.mins), 0) } }).filter(x => x.all >= SPENT.monthMins)
  const month = (m) => new Date(m + '-15T12:00:00').toLocaleDateString('en-US', { month: 'long' })
  return {
    mins: first.mins,
    head: `${first.name} took the most time of what you checked off in the last 7 days, ${hrs(first.mins)}.`,
    sub: [next.length && `Next: ${list(next.map(x => `${x.name}, ${hrs(x.mins)}`))}.`, was && (was.key === first.key ? 'It was the most in the 4 weeks before, too.' : `In the 4 weeks before, it was ${was.name}.`), 'Only things with a length count.'].filter(Boolean).join(' '),
    long: months.length >= SPENT.months ? `Over the months, what took the most: ${list(months.map(x => `${x.first.name} in ${month(x.m)} (${hrs(x.first.mins)} of ${hrs(x.all)})`))}.` : undefined,
    glance: { text: `${first.name} took the most time in the last 7 days`, short: `${first.name}, ${hrs(first.mins)}`, name: first.name },
  }
}
