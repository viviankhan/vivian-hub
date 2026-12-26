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
//     glance  [what, how much, over what time] in a few words for the blob, or null
//     part    the view that has all of it            t/c   the pattern or change it is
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
import { putAway } from './scientist.js'

const has = (v) => v != null && Number.isFinite(v)
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const one = (v) => String(Math.round(v * 10) / 10)
const back = (key, n) => dayKey(new Date(key + 'T12:00:00').getTime() - n * 86400000)
const WEEK = 'the last 7 days', MONTH = 'the last 28 days'
const say = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const span = (from, to) => (from === to ? say(from) : `${say(from)} to ${say(to)}`)

export function areaFacts({ portrait: s, today, now = Date.now(), sessions = [], nights = [], plays = [], effects = [], stops = [], links = [], goalTime = null, feedback = {} }) {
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
    if (t.verdict === 'dropped' || t.past || (t.lately && t.lately.state !== 'holds')) out.before[t.verdict ? where : 'links'].push(item)
    else out[t.verdict === 'held' && where !== 'goals' ? where : 'links'].push({ glance: null, ...item })
  }
  // ── What is different this week ──
  const changed = new Set()
  for (const [i, c] of (s.changes || []).entries()) {
    changed.add(c.key)
    const name = { mood: 'Mood', energy: 'Energy' }[c.key]
    add(areaOf(c.key), { id: 'change:' + c.key, c, aside: areaOf(c.key) === 'goals', head: c.head, sub: c.text, rank: 90 - i, glance: name ? [`${name} ${one(c.now)}/5`, 'this week'] : ['phone', 'work'].includes(c.key) ? [`${c.key === 'phone' ? 'Phone' : 'Work'} ${dur(c.now)}`, 'a day', 'this week'] : null })
  }
  // ── Ratings: the average, and how many days it is of ──
  for (const [key, area, verb, name, rank, part] of [['mood', 'mind', 'You rated your mood', 'Mood', 85, 'recent'], ['energy', 'body', 'You rated your energy', 'Energy', 75, 'recent'], ['body', 'body', 'You rated how your body felt', 'Body', 58, 'body']]) {
    const v = changed.has(key) ? null : lately(r => has(r[key]))
    if (!v) continue
    const avg = one(mean(v.rows.map(r => r[key]))), n = v.rows.length
    add(area, { id: 'avg:' + key, head: `${verb} ${avg} of 5${n > 1 ? ' on average' : ''}.`, sub: `${plural(n, 'day')} rated in ${v.name}.`, rank, part, glance: [`${name === 'Body' ? 'Felt' : name} ${avg}/5`, v.name === WEEK ? 'this week' : 'in 28 days'] })
  }

  // ── Body ──
  for (const [i, r] of (s.strata?.rows || []).entries()) add('body', { id: 'fx:' + r.id, head: `${r.name} was logged on ${plural(r.dates.length, 'day')}.`, sub: `In ${MONTH}. The latest was ${new Date(r.dates.at(-1) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}.`, rank: i ? 56 - i : 80, part: 'body', glance: [r.name, `${r.dates.length} of 28 days`] })
  const known = nights.filter(n => n.bedMs && n.wakeMs && n.date >= back(today, 7) && n.date <= today)
  if (known.length && !changed.has('bed') && !changed.has('wake')) {
    const mins = (ms) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() }
    const bed = median(known.map(n => (mins(n.bedMs) + 720) % 1440)) + 720, wake = median(known.map(n => mins(n.wakeMs))), said = known.every(n => n.said)
    add('body', { id: 'sleep', head: known.length > 2 ? `Your nights usually run ${clock(bed)} to ${clock(wake)}.` : `The last recorded night ran ${clock(mins(known.at(-1).bedMs))} to ${clock(mins(known.at(-1).wakeMs))}.`,
      sub: `${plural(known.length, 'night')} in ${WEEK}${said ? ', set by you' : ', mostly from when your phone was last and first used'}.`, rank: 70, part: 'sleep', glance: known.length > 2 ? ['Usually up', clock(wake), 'this week'] : null })
  }
  const moved = month.filter(r => r.moved === 1).length
  if (moved) add('body', { id: 'moved', head: `Exercise was logged on ${plural(moved, 'day')}.`, sub: `In ${MONTH}.`, rank: 65, part: 'time', glance: ['Exercise', `${moved} of 28 days`] })
  const doses = month.filter(r => has(r.dose)), skipped = doses.filter(r => r.dose === 1).length
  if (skipped) add('body', { id: 'dose', head: `A dose was marked skipped on ${plural(skipped, 'day')}.`, sub: `Of ${plural(doses.length, 'day')} with an answer, in ${MONTH}.`, rank: 55, part: 'body' })
  for (const slot of ['breakfast', 'lunch', 'dinner']) {
    const had = week.filter(r => r['meal:' + slot] === 1).length
    if (had) add('body', { id: 'meal:' + slot, head: `${slot[0].toUpperCase() + slot.slice(1)} was recorded on ${plural(had, 'day')}.`, sub: `In ${WEEK}. A day without one may just not have been logged.`, rank: 50, part: 'body', glance: [slot[0].toUpperCase() + slot.slice(1), `${had} of 7 days`] })
  }
  const mental = new Set((effects || []).filter(f => f.kind === 'mental').map(f => f.id)), drawn = new Set((s.strata?.rows || []).map(r => r.id))
  for (const b of s.body || []) if (!drawn.has(b.id)) add(mental.has(b.id) ? 'mind' : 'body', { id: 'fx:' + b.id, head: `${b.name} was logged.`, sub: `${b.text} From the last 60 days.`, rank: 54, part: 'body' })

  // ── Mind ──
  const helped = (s.helped?.rows || []).find(h => h.with)
  if (helped) { const d = [...helped.with.dates, ...helped.without.dates].sort()
    add('links', { from: 'mind', to: 'mind', id: 'helped:' + helped.name, head: `${helped.name === 'A night' ? 'A night passed' : helped.name.startsWith('Thought') ? 'A thought-journal entry came' : helped.name === 'Exercise' ? 'Exercise came' : `Time at ${helped.name} came`} between some low moods and higher ones.`, sub: `Early evidence, ${span(d[0], d.at(-1))}. ${helped.text}`, rank: 62, part: 'study' }) }
  const felt = s.mood?.feelings?.[0]
  if (felt?.n > 1) add('mind', { id: 'felt', head: `${felt.name} is the feeling you tagged most, ${felt.n} times.`, sub: `From the last 60 days.${s.mood.feelings[1] ? ` Next: ${s.mood.feelings.slice(1, 3).map(f => `${f.name.toLowerCase()} ${f.n}`).join(', ')}.` : ''}`, rank: 72, part: 'study', glance: [felt.name, plural(felt.n, 'time'), 'in 60 days'] })
  const used = usageByDay(sessions), apps = new Map(); let phoneMins = 0
  for (const r of week) for (const a of used[r.date]?.apps || []) { apps.set(a.app, (apps.get(a.app) || 0) + a.mins); phoneMins += a.mins }
  // Bloom keeps its own time open. When that is all there is, it isn’t what you use your phone for.
  const app = [...apps.keys()].every(n => n === 'Bloom' || n === 'Phone') ? null : [...apps].filter(([name]) => name !== 'Phone').sort((a, b) => b[1] - a[1])[0]
  if (app?.[1] >= 1) add('mind', { id: 'app', head: `${app[0]} was your most used app, ${dur(app[1])}.`, sub: `In ${WEEK}, out of ${dur(phoneMins)} of recorded phone use.`, rank: 60, part: 'screen', glance: [app[0], dur(app[1]), 'this week'] })
  const songs = new Map()
  for (const p of plays || []) if (p?.track && p.at <= now && dayKey(p.at) > back(today, 28)) { const k = trackKey(p.artist, p.track), x = songs.get(k) || { ...p, n: 0 }; x.n++; songs.set(k, x) }
  const song = [...songs.values()].sort((a, b) => b.n - a.n)[0]
  if (song?.n > 1) add('mind', { id: 'song', head: `${song.track}, by ${song.artist}, played ${song.n} times.`, sub: `The most of any song recorded in ${MONTH}.`, rank: 62, part: 'music', glance: [song.track, plural(song.n, 'play'), 'in 28 days'] })
  // What goes with your mood. A first guess stays in the notebook.
  for (const f of links) {
    if (f.level !== 4 || f.sure === 'first guess' || (s.theories || []).some(t => f.factor === 'move' && t.driver === 'moved' && t.outcome === 'mood' && !t.lag)) continue
    const when = /on average (.*), compared with/.exec(f.text)?.[1]
    if (!when) continue
    const from = ['move', 'tiring'].includes(f.factor) ? 'body' : 'mind'
    add('links', { id: f.id, mark: f.id, from, to: 'mind', days: f.days, head: `Your moods were ${f.diff > 0 ? 'higher' : 'lower'} ${when}.`, sub: `Early evidence, ${span(dayKey(f.first), dayKey(f.last))}. ${one(f.withMean)} of 5 across ${plural(f.nWith, 'mood')} on ${plural(f.days, 'day')}, and ${one(f.withoutMean)} across the ${f.nWithout} at other times.`, rank: f.sure === 'likely' ? 76 : 66 })
  }
  for (const v of (s.values?.rows || []).filter(v => v.saidDays >= 2 && !off('value:' + v.id)).slice(0, 2)) if (!(v.gap && v.didDays === 0)) add('mind', { id: 'said:' + v.id, mark: 'value:' + v.id, head: `You wrote about ${v.name[0].toLowerCase() + v.name.slice(1)} on ${plural(v.saidDays, 'day')}.`, sub: `In the last 60 days, matched by words. Logged on ${plural(v.didDays, 'day')}.`, rank: 45, part: 'study' })

  // ── Goals ──
  for (const [i, g] of (goalTime?.progress || []).entries()) add('goals', { ...g, rank: 88 - i, part: 'goals' })
  // What else is kept under Goals, for More.
  const at = changed.has('work') ? [] : week.filter(r => r.work > 0)
  if (at.length) add('goals', { id: 'work', aside: true, head: `Your phone was at work on ${plural(at.length, 'day')}, about ${dur(mean(at.map(r => r.work)))} each.`, sub: `In ${WEEK}, from its check-ins.`, rank: 60, part: 'places', glance: ['At work', `${at.length} of 7 days`] })
  const gap = (s.values?.rows || []).find(v => v.gap && v.didDays === 0)
  if (gap) add('mind', { id: 'gap', mark: 'value:' + gap.id, head: `You wrote about ${gap.name[0].toLowerCase() + gap.name.slice(1)}. No log matched it.`, sub: gap.gap, rank: 66, part: 'study' })
  const been = new Map()
  for (const x of stops || []) { const name = String(x?.name || '').split(',')[0].trim(); if (name && name !== 'Somewhere else') for (const k of x.days || [dayKey(x.start)]) if (k > back(today, 28)) been.set(name, (been.get(name) || new Set()).add(k)) }
  const where = [...been].map(([name, d]) => [name, d.size]).sort((a, b) => b[1] - a[1]).slice(0, 3)
  if (where.length) add('goals', { id: 'places', aside: true, head: `${where[0][0]} was recorded on ${plural(where[0][1], 'day')}.`, sub: `In ${MONTH}.${where[1] ? ` Next: ${where.slice(1).map(([n, d]) => `${n}, ${plural(d, 'day')}`).join('. ')}.` : ''}`, rank: 30, part: 'places', glance: [where[0][0], `${where[0][1]} of 28 days`] })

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
// The short lines in a blob, from the first thing in it that has some that fit:
// what it is, then how much and over what time, on one line when there is room.
export function glanceOf(items, room) {
  for (const { glance: g, aside } of items) {
    if (!g || aside) continue
    const two = [g[0], g.slice(1).join(' ')]
    if (two.every(x => x.length <= room)) return two
    if (room < 12) continue
    if (g.length === 3 && g.every(x => x.length <= room)) return g
    // A longer name goes over two lines.
    const words = g[0].split(' ')
    for (let i = words.length - 1; i > 0; i--) { const three = [words.slice(0, i).join(' '), words.slice(i).join(' '), two[1]]; if (three.every(x => x.length <= room)) return three }
  }
  return null
}
// The same for Goals when no name fits whole: the first goal's own name, cut
// short, with its amount. A blob never says there was progress without on what.
export function goalGlance(items, room) {
  const whole = glanceOf(items, room), g = items.find(x => x.glance && !x.aside)?.glance
  if (whole || !g) return whole
  return [g[0].length > room ? `${g[0].slice(0, room - 1).trim()}…` : g[0], ...g.slice(1)]
}
