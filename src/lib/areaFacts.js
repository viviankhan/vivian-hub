// What each of the three blobs on Insights opens to: the most important things
// recorded for Body, Mind and Goals, best first, and what links them.
//
// Nothing here finds a pattern or decides one is good enough. Those come from
// lib/scientist.js and lib/moodLinks.js and pass their rules there. The rest
// are counts and averages of what was recorded, each with its dates and how
// many records it rests on. Something with no record is left out.
//
//   areaFacts(input) → { body: [item], mind: [item], goals: [item], links: [item], before: { body, mind, goals, links } }
//   item: { id, head, sub, rank, glance, part?, t?, c?, mark? }
//     head    the whole thing in one sentence        sub   what it rests on
//     also    a sentence that follows it on the page
//     long    the same thing over the months, a line of its own when it's opened
//     glance  one short phrase for the blob, or null. { text, short, name } when
//             a long name in it may be cut
//     data    what it says when it's opened: this week beside your usual, the
//             days a symptom came. The sentence is the headline, this is the rest
//     part    the view that has all of it            t/c   the pattern or change it is
//     pic     the picture it has, when it isn't one the page already draws (a mood, faded with `ghost` for days with little logged)
//     mark    the id to keep "This is wrong" under
//     aside   only under More, never a blob's own line: true of Goals for
//             anything that isn't progress on a goal (lib/goalProgress.js)
//
// A pattern that hasn't passed its check is early evidence. It is only ever in
// `links`, with the dates and how many records it is from.
//
// To add a richer kind of finding, push an item for it: the page draws any item.
// Pure: tests/areaFacts.test.mjs.
import { areaOf } from './organism.js'
import { clock, dur, dayKey } from './study.js'
import { usageByDay } from './usage.js'
import { trackKey } from './music.js'
import { MOVE, mixedP, putAway } from './scientist.js'
import { rated, beside, usual, longRun } from './ratingWords.js'
import { nameOf } from './around.js'
import { timeSpent } from './timeSpent.js'
import { focusFacts } from './focusBreaks.js'
import { lateRatings, quietSpell } from './quietSpell.js'

const has = (v) => v != null && Number.isFinite(v)
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const back = (key, n) => dayKey(new Date(key + 'T12:00:00').getTime() - n * 86400000)
const WEEK = 'the last 7 days', MONTH = 'the last 28 days'
const say = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const span = (from, to) => (from === to ? say(from) : `${say(from)} to ${say(to)}`)

const ago = (k, today) => { const n = Math.round((new Date(today + 'T12:00:00') - new Date(k + 'T12:00:00')) / 86400000); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago` }

// What is worth knowing about a symptom: when in the day it starts, whether it
// has come more or less often than the 4 weeks before, and how long ago the last
// one was. How many days it was logged on says little by itself, so that isn't
// said. Each needs enough logged for it, or else the last one is what's left.
const PARTS = [['morning', 5, 12], ['afternoon', 12, 17], ['evening', 17, 22]]
export function symptomSays(r, episodes = [], today, logged = null) {
  const mine = (episodes || []).filter(e => e?.effectId === r.id && has(Date.parse(e.start))).map(e => Date.parse(e.start))
  const starts = mine.filter(at => dayKey(at) > back(today, 60) && dayKey(at) <= today).map(at => new Date(at).getHours()), last = ago(r.dates.at(-1), today)
  const parts = [...PARTS.map(([name, a, b]) => [name, starts.filter(h => h >= a && h < b).length]), ['night', starts.filter(h => h >= 22 || h < 5).length]].sort((a, b) => b[1] - a[1]), [part, n] = parts[0]
  // Not when most of everything is logged at that time of day anyway.
  const every = (episodes || []).filter(e => e?.effectId !== r.id && has(Date.parse(e?.start)) && dayKey(Date.parse(e.start)) > back(today, 60)).map(e => new Date(e.start).getHours()), inPart = (h) => (part === 'night' ? h >= 22 || h < 5 : (([, a, b]) => h >= a && h < b)(PARTS.find(p => p[0] === part)))
  const base = every.length >= 8 ? every.filter(inPart).length / every.length : .3
  const usually = starts.length >= 6 && n / starts.length >= .7 && n / starts.length >= base * 1.5 ? part : null
  const days = (from, to) => new Set(mine.map(dayKey).filter(k => k > back(today, from) && k <= back(today, to))).size, now = days(28, 0), was = days(56, 28)
  // Compared only when it had already been logged before those weeks, so a new habit of logging isn't taken for more of it.
  // And only when both stretches were logged in about as much, and the difference is more than counts like these vary by.
  const wrote = (from, to) => new Set((logged || (episodes || []).map(e => dayKey(Date.parse(e?.start)))).filter(k => k > back(today, from) && k <= back(today, to))).size, nowOf = wrote(28, 0), wasOf = wrote(56, 28)
  const known = mine.some(at => dayKey(at) <= back(today, 56)) && Math.min(nowOf, wasOf) >= 8 && Math.min(nowOf, wasOf) * 2 >= Math.max(nowOf, wasOf), way = known && (now - was) ** 2 >= 3.84 * (now + was) ? (now > was ? 'more' : 'less') : null
  const latest = `The last one was ${last}.`, often = way ? `Logged ${way} often than in the 4 weeks before.` : ''
  if (usually) return { head: `${r.name} usually starts ${part === 'night' ? 'at night' : `in the ${part}`}.`, also: latest, sub: [latest, often].filter(Boolean).join(' '), glance: `${r.name} starts ${part === 'night' ? 'at night' : `in the ${part}s`}` }
  if (way) return { counts: [now, was], head: `${r.name} has been logged ${way} often lately.`, sub: `Compared with the 4 weeks before. ${latest}`, also: latest, glance: `${r.name} ${way} often lately` }
  return { plain: true, head: `${r.name} was last logged ${last}.`, sub: r.dates.length > 1 ? `Before that, ${say(r.dates.at(-2))}.` : `The only time in ${MONTH}.`, glance: `${r.name} last logged ${last}` }
}

// The times it came, newest first, and what those days had that others didn't:
// something else logged, or energy and mood away from your other days. From 5
// days up, on most of them, and more than luck gives after looking at this many
// things at once (`rare`, the odds times how many were looked at).
const cap = (t) => t[0].toUpperCase() + t.slice(1)
// Fisher's exact test, one way: the odds of `a` or more of the shared days falling
// on the days it came, if the two had nothing to do with each other.
const choose = (n, k) => { let v = 0; for (let i = 1; i <= k; i++) v += Math.log(n - k + i) - Math.log(i); return v }
export function byLuck(a, n, b, m) {
  let p = 0; const all = a + b
  for (let k = a; k <= Math.min(n, all); k++) if (all - k <= m) p += Math.exp(choose(n, k) + choose(m, all - k) - choose(n + m, all))
  return p
}
export function symptomDays(r, { episodes = [], table = [], effects = [], today }) {
  const from = back(today, 60), mine = (episodes || []).filter(e => e?.effectId === r.id && has(Date.parse(e.start)) && dayKey(Date.parse(e.start)) > from && dayKey(Date.parse(e.start)) <= today).sort((a, b) => Date.parse(b.start) - Date.parse(a.start))
  const on = new Set(mine.map(e => dayKey(Date.parse(e.start)))), row = new Map(table.map(x => [x.date, x])), other = new Map(), shared = []
  for (const e of episodes || []) { const at = Date.parse(e?.start); if (has(at) && e.effectId !== r.id && dayKey(at) > from) other.set(e.effectId, (other.get(e.effectId) || new Set()).add(dayKey(at))) }
  const times = mine.slice(0, 4).map(e => { const date = dayKey(Date.parse(e.start)), len = e.end ? Math.round((Date.parse(e.end) - Date.parse(e.start)) / 60000) : null, x = row.get(date) || {}
    return { date, at: clock(new Date(e.start).getHours() * 60 + new Date(e.start).getMinutes()), mins: len >= 5 && len < 960 ? len : null, note: String(e.note || '').trim(), energy: has(x.energy) ? x.energy : null, mood: has(x.mood) ? x.mood : null, also: [...other].filter(([, d]) => d.has(date)).map(([id]) => (effects || []).find(f => f.id === id)?.name).filter(Boolean) } })
  if (on.size >= 5) {
    const known = table.filter(x => x.date > from && x.date <= today && (on.has(x.date) || has(x.mood) || has(x.done) || has(x.energy))), yes = known.filter(x => on.has(x.date)), no = known.filter(x => !on.has(x.date))
    let looked = 0
    const add = (name, is, rows = [yes, no]) => { const [a, b] = rows.map(l => l.map(is).filter(v => v != null)); if (a.length < 5 || b.length < 5) return; const p = mean(a), q = mean(b); looked++; if (p >= .6 && p - q >= .35) shared.push({ name, by: p - q, odds: byLuck(a.filter(v => v === 1).length, a.length, b.filter(v => v === 1).length, b.length) }) }
    for (const [id, d] of other) { const f = (effects || []).find(x => x.id === id); if (f) add(f.name, x => +d.has(x.date)) }
    for (const k of table.things || []) if (/^(task|with|at|said|med):/.test(k)) add(k.startsWith('said:') ? `writing about ${k.slice(5)}` : k.replace(/^\w+:/, ''), x => (has(x[k]) ? x[k] : null))
    for (const k of ['moved', 'dose', 'did:fun', 'did:learning']) add(nameOf({ key: k }).toLowerCase(), x => (has(x[k]) ? x[k] : null))
    for (const [k, w] of [['energy', 'energy'], ['mood', 'mood']]) { const a = yes.map(x => x[k]).filter(has), b = no.map(x => x[k]).filter(has); if (a.length < 5 || b.length < 5) continue; looked++; if (Math.abs(mean(a) - mean(b)) >= .6) shared.push({ name: `${mean(a) < mean(b) ? 'lower' : 'higher'} ${w}`, by: Math.abs(mean(a) - mean(b)) / 2, odds: mixedP(a, b) }) }
    shared.splice(0, shared.length, ...shared.filter(x => x.odds * looked <= .05))
  }
  const dates = [...on].sort(), gaps = dates.slice(1).map((d, i) => Math.round((new Date(d + 'T12:00:00') - new Date(dates[i] + 'T12:00:00')) / 86400000))
  return { kind: 'times', times, shared: shared.sort((a, b) => b.by - a.by).slice(0, 3).map(x => x.name), every: gaps.length >= 2 ? Math.round(median(gaps)) : null }
}

export function areaFacts({ portrait: s, today, now = Date.now(), entries = [], sessions = [], nights = [], plays = [], effects = [], episodes = [], stops = [], links = [], goalTime = null, focusRuns = {}, webRows = [], checkins = [], events = [], feedback = {} }) {
  const out = { body: [], mind: [], goals: [], links: [], before: { body: [], mind: [], goals: [], links: [] } }
  if (!s) return out
  const off = (id) => putAway(feedback, id), add = (area, item) => { if (!off(item.mark || item.id)) out[area].push({ glance: null, ...item }) }
  const week = s.table.filter(r => r.date > back(today, 7)), month = s.table.filter(r => r.date > back(today, 28))
  // The last 7 days when there is anything in them, or else the last 28.
  const lately = (pick) => { for (const [rows, name] of [[week, WEEK], [month, MONTH]]) { const v = rows.filter(pick); if (v.length) return { rows: v, name } } return null }

  // ── Patterns: a checked one inside one blob belongs to it. Across two it is a link, and so is every one still being checked ──
  for (const t of s.theories || []) {
    if (off(t.id)) continue
    const from = areaOf(t.driver), to = areaOf(t.outcome), where = from === to ? to : 'links'
    const item = { id: t.id, t, head: t.head, from, to, rank: t.verdict === 'held' ? 100 : t.strength === 'early pattern' ? 64 : 40 }
    item.rank += Math.min(20, (t.salience ?? t.force ?? 0) * 12)
    if (t.verdict === 'dropped' || t.past || (t.lately && t.lately.state !== 'holds')) out.before[t.verdict ? where : 'links'].push(item)
    else out[t.verdict === 'held' && where !== 'goals' ? where : 'links'].push({ glance: null, ...item })
  }
  // This week beside your usual: what each day was, and the two put next to each
  // other. `past` is 1 when the week is the last 7 finished days, without today.
  // `base` is the first and last day the usual was worked out from.
  const firstLast = (rows) => (rows.length ? [rows[0].date, rows.at(-1).date] : null)
  const beside7 = (key, now, before, past = 0, rows = s.table.filter(r => r.date >= back(today, 35) && r.date < back(today, 7) && has(r[key]))) => ({ kind: 'usual', key, now, base: has(before) ? firstLast(rows) : null, before: has(before) ? before : null, days: Array.from({ length: 7 }, (_, i) => { const date = back(today, 6 - i + past), v = s.table.find(r => r.date === date)?.[key]; return { date, v: has(v) ? v : null } }) })
  // ── What is different this week ──
  const changed = new Set()
  for (const [i, c] of (s.changes || []).entries()) {
    changed.add(c.key)
    const name = { mood: 'Mood', energy: 'Energy' }[c.key]
    add(areaOf(c.key), { id: 'change:' + c.key, c, data: beside7(c.key, c.now, c.before, 1), aside: areaOf(c.key) === 'goals', head: c.head, sub: c.text, rank: 90 - i, glance: name ? `${name} ${c.now > c.before ? 'higher' : 'lower'} than usual in the last 7 days` : c.key === 'wake' ? c.head.replace('You’ve been beginning', 'Beginning').replace(/\.$/, '') : ['phone', 'work'].includes(c.key) ? `${dur(c.now)} a day ${c.key === 'phone' ? 'on your phone' : 'at work'}` : null })
  }
  // ── Ratings: this week beside your own usual, in words. A number out of 5
  // says little, so none is given (lib/ratingWords.js). ──
  for (const [key, area, what, name, rank, part] of [['mood', 'mind', 'Your mood', 'Mood', 85, 'recent'], ['energy', 'body', 'Your energy', 'Energy', 75, 'recent'], ['body', 'body', 'How your body felt', 'Felt', 58, 'body']]) {
    const v = changed.has(key) ? null : lately(r => has(r[key]))
    if (!v) continue
    const inWeek = v.name === WEEK, u = inWeek ? usual(s.table, key, today) : null, word = rated(mean(v.rows.map(r => r[key])), key)
    const ends = u?.high && u?.low ? `${u.high} was the highest and ${u.low} the lowest.` : u?.high ? `${u.high} was the highest.` : u?.low ? `${u.low} was the lowest.` : ''
    const head = u?.way === 'same' ? `${what} has been about the same as usual in the last 7 days.` : u?.way ? `${what} has been ${u.little ? 'a little ' : ''}${u.way} than usual in the last 7 days.` : `${what} has ${v.rows.length > 1 && !word.startsWith('between') ? 'mostly ' : ''}been ${word} ${inWeek ? 'in the last 7 days' : `in ${MONTH}`}.`
    const was = s.table.filter(r => r.date <= back(today, 7) && r.date > back(today, 35) && has(r[key])), earlier = was.map(r => r[key]), long = longRun(s.table, key, today, { mood: 'your mood', energy: 'your energy', body: 'how your body felt' }[key])
    add(area, { id: 'avg:' + key, data: inWeek ? beside7(key, mean(v.rows.map(r => r[key])), earlier.length >= 8 ? mean(earlier) : null, 0, was) : null, head, sub: [ends, u?.way ? `Compared with the 4 weeks before, ${plural(was.length, 'rated day')}.` : `From ${plural(v.rows.length, 'day')} you rated it.`].filter(Boolean).join(' '), rank, part,
      also: [ends, long?.text].filter(Boolean).join(' ') || undefined,
      glance: u?.way ? { same: `${name} about the same as usual`, higher: `${name} higher than usual in the last 7 days`, lower: `${name} lower than usual in the last 7 days` }[u.way] : { text: `${name} ${word} ${inWeek ? 'in the last 7 days' : 'lately'}`, short: `${name} ${word.replace(/^between (.*) and (.*)$/, '$1 to $2')}` } })
  }

  // ── Body ──
  const logged = [...new Set([...s.table.filter(r => has(r.mood) || has(r.energy) || has(r.body)).map(r => r.date), ...(episodes || []).filter(e => has(Date.parse(e?.start))).map(e => dayKey(Date.parse(e.start)))])]
  for (const [i, r] of (s.strata?.rows || []).entries()) {
    // When it was last logged says nothing you don't know, so by itself it waits
    // under More. What those days shared is worth a place.
    const { plain, counts = null, ...says } = symptomSays(r, episodes, today, logged), data = { ...symptomDays(r, { episodes, table: s.table, effects, today }), counts }, often = data.shared[0]
    add('body', { id: 'fx:' + r.id, ...says, ...(plain && often ? { head: `${cap(r.name)} and ${often} often occur together.`, sub: says.head, glance: `${cap(r.name)} and ${often} often occur together` } : {}), data, aside: !!plain && !often, rank: i ? 56 - i : 80, part: 'body' })
  }
  const known = nights.filter(n => n.bedMs && n.wakeMs && n.date >= back(today, 7) && n.date <= today)
  if (known.length && !changed.has('bed') && !changed.has('wake')) {
    const mins = (ms) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() }
    const bed = median(known.map(n => (mins(n.bedMs) + 720) % 1440)) + 720, wake = median(known.map(n => mins(n.wakeMs))), said = known.every(n => n.said)
    add('body', { id: 'sleep', head: known.length > 2 ? `In the last 7 days your nights ran about ${clock(bed)} to ${clock(wake)}.` : `The last recorded night ran ${clock(mins(known.at(-1).bedMs))} to ${clock(mins(known.at(-1).wakeMs))}.`,
      sub: `${plural(known.length, 'night')} in ${WEEK}${said ? ', set by you' : ', mostly from when your phone was last and first used'}.`, rank: 70, part: 'sleep', glance: known.length > 2 ? `Up around ${clock(wake)} in the last 7 days` : null })
  }
  // Exercise this week beside your usual week, once there are 3 earlier weeks to go by.
  const moves = s.table.filter(r => r.moved === 1).map(r => r.date), lastMove = moves.at(-1)
  if (lastMove && lastMove > back(today, 28)) {
    const now = moves.filter(k => k > back(today, 7)).length, was = [1, 2, 3, 4].map(w => s.table.filter(r => r.date > back(today, 7 * w + 7) && r.date <= back(today, 7 * w))).filter(w => w.some(r => has(r.moved)))
    const per = was.length >= 3 ? was.reduce((a, w) => a + w.filter(r => r.moved === 1).length, 0) / was.length : null, way = per == null ? null : now - per >= 1 ? 'more' : per - now >= 1 ? 'less' : 'same'
    const did = (date) => [...new Set((entries || []).filter(e => e?.date === date && MOVE.test(e.title)).map(e => e.title))]
    add('body', { id: 'moved', data: { kind: 'count', now, before: per, base: per == null ? null : firstLast(was.flat().sort((a, b) => (a.date < b.date ? -1 : 1))), days: Array.from({ length: 7 }, (_, i) => back(today, 6 - i)).map(date => ({ date, v: moves.includes(date) ? 1 : null, names: did(date) })) }, head: way === 'same' ? 'You’ve logged about as much exercise as usual in the last 7 days.' : way ? `You’ve logged ${way} exercise than usual in the last 7 days.` : `Exercise was last logged ${ago(lastMove, today)}.`, sub: way ? `The latest was ${ago(lastMove, today)}.` : `In ${MONTH}.`, rank: 65, part: 'time',
      glance: way ? { same: 'As much exercise as usual', more: 'More exercise than usual', less: 'Less exercise than usual' }[way] : `Exercise ${ago(lastMove, today)}` })
  }
  const doses = month.filter(r => has(r.dose)), skipped = doses.filter(r => r.dose === 1).length
  if (skipped) add('body', { id: 'dose', head: `You didn’t get to a dose on ${plural(skipped, 'day')}.`, sub: `Of ${plural(doses.length, 'day')} with an answer, in ${MONTH}.`, rank: 55, part: 'body' })
  for (const slot of ['breakfast', 'lunch', 'dinner']) {
    const had = week.filter(r => r['meal:' + slot] === 1).length
    if (had) add('body', { id: 'meal:' + slot, head: `${slot[0].toUpperCase() + slot.slice(1)} was recorded ${had >= 7 ? 'every day' : had >= 5 ? 'most days' : had >= 2 ? 'some days' : 'once'} in the last 7 days.`, sub: `A day without one may just not have been logged.`, aside: true, rank: 50, part: 'body' })
  }
  const mental = new Set((effects || []).filter(f => f.kind === 'mental').map(f => f.id)), drawn = new Set((s.strata?.rows || []).map(r => r.id))
  for (const b of s.body || []) if (!drawn.has(b.id)) add(mental.has(b.id) ? 'mind' : 'body', { id: 'fx:' + b.id, head: `${b.name} was logged.`, sub: `${b.text} From the last 60 days.`, aside: true, rank: 54, part: 'body' })

  // ── Mind ──
  const helped = (s.helped?.rows || []).find(h => h.with?.of >= 5 && h.without.of >= 5)
  if (helped) { const d = [...helped.with.dates, ...helped.without.dates].sort()
    add('links', { from: 'mind', to: 'mind', id: 'helped:' + helped.name, head: `${helped.name === 'A night' ? 'A night passed' : helped.name.startsWith('Thought') ? 'A thought-journal entry came' : helped.name === 'Exercise' ? 'Exercise came' : `Time at ${helped.name} came`} between some low moods and higher ones.`, sub: `Early evidence, ${span(d[0], d.at(-1))}. ${helped.text}`, rank: 62, part: 'study' }) }
  // Counted in days, so three check-ins on one hard day are one. The last 28 days,
  // then the 28 before when there was enough logged in them to say.
  const felt = s.mood?.feelings?.[0], share = (f, rows) => { const l = rows.filter(r => has(r['feel:' + f.id])); return { n: l.filter(r => r['feel:' + f.id] === 1).length, of: l.length } }
  const before28 = s.table.filter(r => r.date <= back(today, 28) && r.date > back(today, 56)), tops = (s.mood?.feelings || []).filter(f => s.table.some(r => has(r['feel:' + f.id]))).map(f => ({ ...f, now: share(f, month), was: share(f, before28) })).filter(f => f.now.n > 1).sort((a, b) => b.now.n - a.now.n), top = tops[0]
  if (top) add('mind', { id: 'felt', head: `${top.name} is the feeling you’ve tagged on the most days lately.`, sub: `${top.now.n} of ${plural(top.now.of, 'day')} you checked in, in ${MONTH}.${top.was.of >= 5 ? ` In the 28 days before, ${top.was.n} of ${top.was.of}.` : ''}${tops[1] ? ` Next: ${tops.slice(1, 3).map(f => `${f.name.toLowerCase()} on ${f.now.n}`).join(', ')}.` : ''}`, rank: 72, part: 'study', glance: `Mostly tagged ${top.name.toLowerCase()} lately` })
  else if (felt?.n > 1) add('mind', { id: 'felt', head: `${felt.name} is the feeling you’ve tagged most in the last 60 days.`, sub: `${plural(felt.n, 'time')} in the last 60 days.${s.mood.feelings[1] ? ` Next: ${s.mood.feelings.slice(1, 3).map(f => `${f.name.toLowerCase()} ${f.n}`).join(', ')}.` : ''}`, rank: 72, part: 'study', glance: `Mostly tagged ${felt.name.toLowerCase()}` })
  const used = usageByDay(sessions), apps = new Map(); let phoneMins = 0
  for (const r of week) for (const a of used[r.date]?.apps || []) { apps.set(a.app, (apps.get(a.app) || 0) + a.mins); phoneMins += a.mins }
  // Bloom keeps its own time open. When that is all there is, it isn’t what you use your phone for.
  const app = [...apps.keys()].every(n => n === 'Bloom' || n === 'Phone') ? null : [...apps].filter(([name]) => name !== 'Phone').sort((a, b) => b[1] - a[1])[0]
  if (app?.[1] >= 1) add('mind', { id: 'app', head: `${app[0]} was your most used app, ${dur(app[1])}.`, sub: `In ${WEEK}, out of ${dur(phoneMins)} of recorded phone use.`, rank: 60, part: 'screen', glance: `Mostly on ${app[0]} in the last 7 days` })
  const songs = new Map()
  for (const p of plays || []) if (p?.track && p.at <= now && dayKey(p.at) > back(today, 28)) { const k = trackKey(p.artist, p.track), x = songs.get(k) || { ...p, n: 0 }; x.n++; songs.set(k, x) }
  const song = [...songs.values()].sort((a, b) => b.n - a.n)[0]
  if (song?.n > 1) add('mind', { id: 'song', head: `${song.track}, by ${song.artist}, played ${song.n} times.`, sub: `The most of any song recorded in ${MONTH}.`, rank: 62, part: 'music', glance: `${song.track} played most lately` })
  // What goes with your mood. A first guess stays in the notebook.
  for (const f of links) {
    if (f.level !== 4 || f.sure === 'first guess' || f.days < 5 || (s.theories || []).some(t => f.factor === 'move' && t.driver === 'moved' && t.outcome === 'mood' && !t.lag)) continue
    const when = /on average (.*), compared with/.exec(f.text)?.[1]
    if (!when) continue
    const from = ['move', 'tiring', 'well'].includes(f.factor) ? 'body' : 'mind'
    add('links', { id: f.id, mark: f.id, from, to: 'mind', days: f.days, head: `Your moods were ${f.diff > 0 ? 'higher' : 'lower'} ${when}.`, sub: `Early evidence, ${span(dayKey(f.first), dayKey(f.last))}. Your mood was ${rated(f.withMean)} on average across ${plural(f.nWith, 'mood')} on ${plural(f.days, 'day')}, and ${beside(f.withoutMean, f.withMean)} across the ${f.nWithout} at other times.`, rank: f.sure === 'likely' ? 76 : 66 })
  }
  for (const v of (s.values?.rows || []).filter(v => v.saidDays >= 2 && !off('value:' + v.id)).slice(0, 2)) if (!(v.gap && v.didDays === 0)) add('mind', { id: 'said:' + v.id, mark: 'value:' + v.id, head: `You wrote about ${v.name[0].toLowerCase() + v.name.slice(1)} on ${plural(v.saidDays, 'day')}.`, sub: `In the last 60 days, matched by words. Logged on ${plural(v.didDays, 'day')}.`, aside: true, rank: 45, part: 'study' })

  // ── Where your time went, from everything you checked off (lib/timeSpent.js) ──
  const spent = timeSpent({ entries, goals: goalTime?.goals || [], today })
  if (spent) add('mind', { id: 'spent', ...spent, rank: 78, part: 'study' })

  // ── What a record leaves out (lib/quietSpell.js): a stretch with little logged, and moods rated late at night ──
  const q = quietSpell(s.table, { today, events })
  if (q) {
    const a = (v) => (v < .75 ? `About ${plural(Math.max(1, Math.round(v * 7)), 'thing')} a week` : `About ${plural(Math.round(v), 'thing')} a day`), when = q.going ? `since ${say(q.from)}` : `from ${span(q.from, q.to)}`
    const after = q.event ? `${q.event.title} was ${q.event.gap ? plural(q.event.gap, 'day') + ' before it' : 'the day it began'}.` : '', last = q.last ? `The last mood before it was ${rated(q.last.mood)}.` : ''
    add('mind', { id: 'quiet', pic: { kind: 'mood', v: Math.round(q.last?.mood || 3), ghost: true }, mark: 'quiet:' + q.from, head: `You logged much less than usual ${when}.`, sub: [after, last].filter(Boolean).join(' ') || `${a(q.now)}, compared with ${a(q.before).toLowerCase()} in the 4 weeks before.`, also: [after, last].filter(Boolean).join(' ') || undefined,
      data: { kind: 'two', two: [[q.going ? `Since ${say(q.from)}` : span(q.from, q.to), a(q.now)], ['The 4 weeks before', a(q.before), q.base]] }, rank: q.going ? 92 : 84, part: 'study', glance: { text: `Logged much less ${when}`, short: `Quiet ${when}` } })
  }
  const late = lateRatings(checkins, { today })
  if (late) add('mind', { id: 'late-mood', pic: { kind: 'mood', v: Math.round(late.night) }, head: `You rate your mood ${late.night < late.day ? 'lower' : 'higher'} after 10 PM.`, sub: `${cap(rated(late.night))} on average across ${plural(late.nights, 'night')}, and ${beside(late.day, late.night)} by day across ${plural(late.days, 'day')}.`,
    data: { kind: 'two', key: 'mood', two: [['After 10 PM', cap(rated(late.night)), null, late.night], ['By day', cap(rated(late.day)), null, late.day]] }, also: `From ${plural(late.nights, 'night')} and ${plural(late.days, 'day')}. Sleep is only compared with the ones from the day.`, rank: 74, part: 'recent', glance: { text: `Moods rated ${late.night < late.day ? 'lower' : 'higher'} after 10 PM`, short: `${late.night < late.day ? 'Lower' : 'Higher'} after 10 PM` } })

  // ── Pauses in Focus, and the site a task was named for (lib/focusBreaks.js) ──
  const focus = focusFacts({ runs: focusRuns, entries, webRows, sessions, now })
  if (focus.breaks) add('mind', { id: 'focus-breaks', ...focus.breaks, rank: 58, part: 'study', aside: true })
  if (focus.site) add('mind', { id: 'focus-site', ...focus.site, rank: 56, part: 'study', aside: true })

  // ── Goals ──
  for (const [i, g] of (goalTime?.progress || []).entries()) add('goals', { also: g.sub, ...g, rank: 88 - i, part: 'goals' })
  // What else is kept under Goals, for More.
  const at = changed.has('work') ? [] : week.filter(r => r.work > 0)
  if (at.length) add('goals', { id: 'work', aside: true, head: `Your phone was at work on ${plural(at.length, 'day')}, about ${dur(mean(at.map(r => r.work)))} each.`, sub: `In ${WEEK}, from its check-ins.`, rank: 60, part: 'places' })
  const gap = (s.values?.rows || []).find(v => v.gap && v.didDays === 0)
  if (gap) add('mind', { id: 'gap', mark: 'value:' + gap.id, head: `You wrote about ${gap.name[0].toLowerCase() + gap.name.slice(1)}, and no log matched it.`, sub: gap.gap, rank: 66, part: 'study' })
  const been = new Map()
  for (const x of stops || []) { const name = String(x?.name || '').split(',')[0].trim(); if (name && name !== 'Somewhere else') for (const k of x.days || [dayKey(x.start)]) if (k > back(today, 28)) been.set(name, (been.get(name) || new Set()).add(k)) }
  const where = [...been].map(([name, d]) => [name, d.size]).sort((a, b) => b[1] - a[1]).slice(0, 3)
  if (where.length) add('goals', { id: 'places', aside: true, head: `${where[0][0]} was recorded on ${plural(where[0][1], 'day')}.`, sub: `In ${MONTH}.${where[1] ? ` Next: ${where.slice(1).map(([n, d]) => `${n}, ${plural(d, 'day')}`).join('. ')}.` : ''}`, rank: 30, part: 'places' })

  for (const k of ['body', 'mind', 'goals', 'links']) out[k].sort((a, b) => !!a.aside - !!b.aside || b.rank - a.rank)
  return out
}

// The one thing at the top. The checked pattern or the change lib/scientist.js
// puts first; with none, the best of what was recorded; with nothing recorded, that.
export function firstThing({ portrait: s, facts, org }) {
  if (!s) return null
  const lead = s.lead, t = lead?.theory && s.theories.find(x => x.id === lead.theory)
  // Something written about and not logged takes its turn among the records.
  if (lead && lead.kind !== 'gap') {
    // The same counts as the line it opens to.
    const g = !t ? null : t.verdict && t.check ? (t.lately?.state === 'holds' && t.span?.to < t.lately.days.from ? t.lately : t.check) : t
    return { kind: 'lead', title: lead.title, note: lead.kind === 'past' ? lead.turn : t && !lead.change ? `This keeps showing up. ${g.nWith} days with it, ${g.nWithout} without.` : lead.lines[0] }
  }
  const best = ['mind', 'body', 'goals'].flatMap(area => facts[area].map(x => ({ ...x, area }))).sort((a, b) => !!a.aside - !!b.aside || b.rank - a.rank)[0]
  if (best) return { kind: 'fact', title: best.head, note: best.sub, area: best.area }
  return { kind: 'none', title: org?.any ? `Something was recorded on ${org.any} of the last 28 days.` : 'Nothing recorded in the last 28 days.', note: '' }
}
// A phrase broken into lines of at most `room` letters, as even as they go, or
// null when it needs more than three.
export function wrap(phrase, room, most = 3) {
  const words = String(phrase || '').split(' ').filter(Boolean)
  const fit = (n) => { const lines = ['']; for (const w of words) { if (w.length > n) return null; const last = lines.at(-1), next = last ? `${last} ${w}` : w; if (next.length <= n) lines[lines.length - 1] = next; else lines.push(w) } return lines }
  let best = fit(room)
  if (!words.length || !best || best.length > most) return null
  for (let n = room - 1; n > 0; n--) { const tighter = fit(n); if (!tighter || tighter.length > best.length) break; best = tighter }
  return best
}
// What a blob says: the first phrase in it that fits.
export function glanceOf(items, room) {
  for (const { glance: g, aside } of items) {
    if (!g || aside) continue
    const lines = wrap(g.text || g, room) || wrap(g.short, room)
    if (lines) return lines
  }
  return null
}
// The same for Goals when no name fits whole: the first goal's own name, cut
// short, with its amount. A blob never says there was progress without on what.
export function goalGlance(items, room) {
  const whole = glanceOf(items, room), g = items.find(x => x.glance?.name && !x.aside)?.glance
  if (whole || !g) return whole
  for (let n = g.name.length - 1; n > 2; n--) for (const s of [g.text, g.short]) { const lines = wrap(s.replace(g.name, `${g.name.slice(0, n).trim()}…`), room); if (lines) return lines }
  return null
}
