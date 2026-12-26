// Things the tasks, places and notes can say with few or no ratings. All but
// the last are plain counts of what's recorded, each with its own reason to be
// said. None needs a check for luck, because none says two things go together.
//
//   time      how long something you repeat took, against what was planned
//   steps     the step of a repeated task that's mostly left
//   quiet     a goal that has gone longer without a tick than ever before
//   effort    time recorded for a goal, against its usual week
//   open      a goal whose recent plans are mostly still open
//   place     days at a place longer or shorter than any recent week
//   symptom   one you logged on more or fewer days than any recent week
//   severe    one symptom you rated yourself, high for you, in the last two days
//   music     an artist or a genre that took over the week, in plays
//   theme     a phrase that has come up in several notes lately and not before
//   day       a day rated above every other recent one
//   habit     something repeated that became much rarer or more frequent. The
//             turning point is picked from the records, so that one is checked
//             against chance.
import { rated, beside } from '../ratingWords.js'
import { shift } from './episodes.js'
import { isAct } from './purpose.js'
import { inUse, isPlan } from './days.js'
import { stepUp } from './checks.js'
import { effort } from './tree.js'
import { computeTopics } from '../topics.js'
import { groupBy, stem } from './totals.js'
import { dur } from '../study.js'

export const FACT = {
  timed: 5, off: 1.25, offBy: 15, agree: 0.75,   // 5 timed rounds, a quarter and 15 minutes off the plan, 3 in 4 the same way
  rounds: 6, left: 0.5, rest: 0.8, luck: 0.01,   // a step left in half of 6 rounds or more, when the others were ticked in 4 of 5, and that seldom happens by chance
  gaps: 5, quiet: 10,                            // at least 5 earlier gaps to be longer than, and 10 days
  open: 3, openBy: 0.2,                          // open plans, at least half of them, and more than you usually leave
  weeks: 5, placeDays: 3, placeBy: 30,           // outside each of 5 earlier weeks, by half an hour a day
  notes: 3,                                      // different days a phrase is written on
  effort: 1.5, effortBy: 60,                     // half as much time again as usual, and by an hour
  severe: 8, severeOf: 5,                        // 8 of 10 or more, or the highest of at least 5 ratings
  plays: 12, share: 0.4, shareBy: 2,             // 12 plays of 30 or more, 4 in 10 of the week's, twice the usual share
  dayOf: 12, dayBy: 0.8, dayRatings: 2,          // the highest of 12 rated days or more, by 0.8 over their average, from 2 ratings
  habit: 12, habitSide: 12, habitTimes: 2, habitP: 0.01, habitNew: 63,   // 12 times, 12 days in use on each side, twice as often, 1 in 100 by luck, and turned in the last 9 weeks
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const days = (l) => [...new Set(l.map(e => e.date))].sort(), apart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
export const nice = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const src = (l) => ({ ids: l.flatMap(e => e.src), dates: days(l) })
// How often a step left this rarely elsewhere would be left this many times or more.
const atLeast = (k, n, p) => { let t = 0; for (let i = k; i <= n; i++) { let c = 1; for (let j = 0; j < i; j++) c = c * (n - j) / (j + 1); t += c * p ** i * (1 - p) ** (n - i) } return t }
const last = (a) => a[a.length - 1]

export function facts(eps, { today, say, hush }) {
  const byDay = groupBy(eps.filter(e => e.date <= today), e => e.date), tasks = eps.filter(e => isAct(e) && !e.routine), begin = days(eps)[0]
  const about = (e) => (e.purpose ? ['goal:' + e.purpose.id] : []), rank = (e) => e.purpose?.rank

  // ── time ──
  for (const [k, l] of groupBy(tasks.filter(e => e.planned?.mins && e.actual?.mins && e.status === 'done' && e.date <= today), e => stem(e.what))) {
    const t = l.sort((a, b) => a.date.localeCompare(b.date)).slice(-10), real = median(t.map(e => e.actual.mins)), plan = median(t.map(e => e.planned.mins)), more = real > plan
    if (t.length < FACT.timed) continue
    const agree = t.filter(e => (more ? e.actual.mins > e.planned.mins : e.actual.mins < e.planned.mins)).length
    if (Math.max(real / plan, plan / real) < FACT.off || Math.abs(real - plan) < FACT.offBy || agree / t.length < FACT.agree) { hush(`time:${k}`, 'takes about as long as planned', `${dur(real)}, planned ${dur(plan)}`); continue }
    // Would going by the times before have been nearer than the plan? Asked of each time after the third.
    const tries = t.slice(3).map((e, i) => Math.abs(median(t.slice(0, i + 3).map(x => x.actual.mins)) - e.actual.mins) < Math.abs(e.planned.mins - e.actual.mins)), next = tasks.filter(e => e.status === 'open' && e.date >= today && stem(e.what) === k && e.planned?.mins).sort((a, b) => a.date.localeCompare(b.date))[0]
    const tell = next && tries.filter(Boolean).length / tries.length >= FACT.agree && Math.abs(next.planned.mins - real) >= FACT.offBy
    const e = last(t)
    say({ id: `time:${k}`, family: 'time', blobs: ['goals'], about: ['time:' + k], goal: rank(e), size: Math.min(1, Math.abs(Math.log2(real / plan))), action: tell ? 1 : 0.4,
      say: `“${e.what}” usually takes ${dur(real)}, and ${dur(plan)} is planned for it. That’s from the last ${t.length} times it was timed.${tell ? ` The next one, on ${nice(next.date)}, has ${dur(next.planned.mins)}.` : ''}`,
      evidence: { from: t[0].date, to: e.date, n: t.length, with: real, without: plan, num: agree, den: t.length, each: t.map(x => ({ date: x.date, took: Math.round(x.actual.mins), planned: x.planned.mins, from: x.actual.from })), forecast: { right: tries.filter(Boolean).length, of: tries.length }, measures: 'the middle one of the recorded times: a timer, a time you logged, or when your phone arrived and left', ...src(t) } })
  }

  // ── steps ──
  const kids = groupBy(eps.filter(e => e.kind === 'step' && e.date <= today), e => e.parent)
  for (const [k, l] of groupBy(eps.filter(e => e.kind === 'task' && e.role?.is !== 'container' && kids.has(e.id)), e => stem(e.what))) {
    // A round with no step ticked says nothing: the steps may not be how it's kept.
    const rounds = l.filter(e => e.date < today && kids.get(e.id).some(s => s.status === 'done')).sort((a, b) => a.date.localeCompare(b.date)).slice(-10)
    if (rounds.length < FACT.rounds) continue
    const each = [...groupBy(rounds.flatMap(e => kids.get(e.id)), s => s.what.toLowerCase().trim()).values()].filter(s => s.length >= FACT.rounds).map(s => ({ what: last(s).what, of: s.length, left: s.filter(x => x.status !== 'done').length }))
    const skip = each.filter(s => s.left / s.of >= FACT.left), rest = each.filter(s => !skip.includes(s))
    if (skip.length !== 1 || !rest.length || mean(rest.map(s => 1 - s.left / s.of)) < FACT.rest || atLeast(skip[0].left, skip[0].of, mean(rest.map(s => s.left / s.of)) + 0.05) * each.length > FACT.luck) { hush(`steps:${k}`, 'no one step stands out', `${rounds.length} rounds`); continue }
    const e = last(rounds), s = skip[0]
    say({ id: `steps:${k}`, family: 'steps', blobs: ['goals'], about: ['steps:' + k], goal: rank(e), size: s.left / s.of, action: 0.5,
      say: `“${s.what}” was left in ${s.left} of the last ${s.of} times you did “${e.what}”. The other steps were mostly checked off.`,
      evidence: { from: rounds[0].date, to: e.date, n: rounds.length, num: s.left, den: s.of, steps: each, measures: 'steps with no tick, which may be done and not ticked', ...src(rounds) } })
  }

  // ── quiet and open: the goals ──
  for (const [id, l] of groupBy(tasks.filter(e => e.purpose), e => e.purpose.id)) {
    const { name, rank: goal } = l[0].purpose, done = days(l.filter(e => e.status === 'done' && e.date <= today)), gaps = done.slice(1).map((d, i) => apart(done[i], d)), now = done.length ? apart(last(done), today) : 0, longest = Math.max(0, ...gaps)
    const next = l.filter(e => e.status === 'open' && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0], since = [...byDay].filter(([d, x]) => d > last(done) && inUse(x, isPlan)).length
    if (gaps.length >= FACT.gaps && now >= FACT.quiet && now > longest * 1.2 && since >= 4) say({ id: `quiet:${id}`, family: 'progress', pace: true, blobs: ['goals'], about: ['goal:' + id], goal, size: Math.min(1, now / longest - 0.6), action: next ? 0.6 : 0.3,
      say: `${name}: nothing checked off since ${nice(last(done))}, ${now} days ago. The longest gap before that was ${longest} days.${next ? ` “${next.what}” is planned for ${nice(next.date)}.` : ''}`,
      evidence: { from: done[0], to: today, n: done.length, num: now, before: { longest, gaps }, used: since, dates: done, ids: l.flatMap(e => e.src) } })
    const lately = l.filter(e => e.date >= shift(today, -14) && e.date < today && inUse(byDay.get(e.date) || [], isPlan)), left = lately.filter(e => e.status === 'open').sort((a, b) => a.date.localeCompare(b.date))
    const older = l.filter(e => e.date < shift(today, -14) && e.date >= shift(today, -70) && inUse(byDay.get(e.date) || [], isPlan)), usual = older.length >= 6 ? older.filter(e => e.status === 'open').length / older.length : null
    if (left.length >= FACT.open && left.length * 2 >= lately.length && usual != null && left.length / lately.length < usual + FACT.openBy) hush(`open:${id}`, 'about as many left open as usual', `${left.length} of ${lately.length}`)
    else if (left.length >= FACT.open && left.length * 2 >= lately.length) say({ id: `open:${id}`, family: 'open', blobs: ['goals'], about: ['goal:' + id, 'open'], goal, size: left.length / lately.length, action: 1,
      say: `${name}: ${left.length} of ${lately.length} tasks planned in the last two weeks aren’t checked off. The earliest is “${left[0].what}”, from ${nice(left[0].date)}.`,
      evidence: { from: shift(today, -14), to: shift(today, -1), n: lately.length, num: left.length, den: lately.length, open: left.map(e => `${e.what}, ${nice(e.date)}`), measures: 'plans on days Bloom was in use, with no tick. They may be done and not ticked', ...src(lately) } })
  }

  // ── effort ── Minutes recorded on what each goal is for: timers, times you logged, and arrivals. Two at once count once.
  for (const [id, l] of groupBy(eps.filter(e => ['task', 'step', 'time'].includes(e.kind) && e.purpose && e.actual?.mins > 0 && e.date <= today), e => e.purpose.id)) {
    const wk = (n) => l.filter(e => e.date > shift(today, -7 * (n + 1)) && e.date <= shift(today, -7 * n)), now = effort(wk(0)), was = [1, 2, 3, 4].map(n => effort(wk(n))), some = was.filter(v => v > 0), usual = mean(was), full = effort(l.filter(e => e.date >= shift(today, -7) && e.date < today)), { name, rank: goal } = l[0].purpose
    if (some.length < 3 || !now || Math.abs(now - usual) < FACT.effortBy || !(now / usual >= FACT.effort || (now / usual <= 1 / FACT.effort && full / usual <= 1 / FACT.effort))) { if (now) hush(`effort:${id}`, 'near your usual time, or too few weeks with any recorded', `${dur(now)}, usually ${dur(usual)}`); continue }
    say({ id: `effort:${id}`, family: 'progress', pace: true, blobs: ['goals'], about: ['goal:' + id, 'effort'], goal, size: Math.min(1, Math.abs(now - usual) / Math.max(usual, 120)),
      say: `${name}: ${dur(now)} recorded this week, ${now > usual ? 'up' : 'down'} from about ${dur(usual)} a week in the preceding four weeks.`,
      evidence: { from: shift(today, -6), to: today, n: wk(0).length, num: Math.round(now), before: { avg: usual, weeks: was }, sources: [...new Set(wk(0).map(e => e.actual.from))], untimed: eps.filter(e => isAct(e) && e.purpose?.id === id && e.status === 'done' && !e.actual && e.date > shift(today, -7) && e.date <= today).map(e => e.what), measures: 'time that was recorded. Two things at the same time count once, and time on a step is part of its task’s', ...src(wk(0)) } })
  }

  // ── place ──
  const stops = eps.filter(e => e.kind === 'place' && e.what && !/^home$/i.test(e.what) && e.actual.mins > 0 && e.actual.mins < 1200 && e.date < today)
  for (const [k, l] of groupBy(stops, e => e.what)) {
    const per = groupBy(l, e => e.date), avg = (n) => { const d = [...per].filter(([x]) => x >= shift(today, -7 * (n + 1)) && x < shift(today, -7 * n)); return d.length >= FACT.placeDays ? { days: d.length, mins: mean(d.map(([, x]) => x.reduce((s, e) => s + e.actual.mins, 0))) } : null }
    const now = avg(0), was = Array.from({ length: 12 }, (_, i) => avg(i + 1)).filter(Boolean)
    if (!now || was.length < FACT.weeks) continue
    const hi = Math.max(...was.map(w => w.mins)), lo = Math.min(...was.map(w => w.mins)), up = now.mins - hi >= FACT.placeBy, down = lo - now.mins >= FACT.placeBy
    if (!up && !down) { hush(`place:${k}`, 'within your usual range', dur(now.mins)); continue }
    say({ id: `place:${k}`, family: 'baseline', blobs: ['goals'], about: ['place:' + k], size: Math.min(1, (up ? now.mins - hi : lo - now.mins) / 120), sure: Math.min(1, was.length / 8),
      say: `${dur(now.mins)} a day at ${k} on ${now.days} recorded days this past week, ${up ? 'more' : 'less'} than in any of the ${was.length} earlier weeks recorded (${dur(lo)} to ${dur(hi)}).`,
      evidence: { from: shift(today, -7), to: shift(today, -1), n: now.days, with: now.mins, before: { weeks: was }, measures: 'when your phone arrived and left. Days with no stop recorded there are left out', ...src(l.filter(e => e.date >= shift(today, -7))) } })
  }

  // ── symptom ── Days it was logged. A day with no entry is unknown, so this is only ever about what was logged.
  for (const [k, l] of groupBy(eps.filter(e => e.kind === 'symptom' && e.date <= today), e => e.what)) {
    const on = (n) => days(l.filter(e => e.date > shift(today, -7 * (n + 1)) && e.date <= shift(today, -7 * n))).length, used = (n) => [...byDay].filter(([d, x]) => d > shift(today, -7 * (n + 1)) && d <= shift(today, -7 * n) && inUse(x, e => e.kind === 'symptom')).length
    const now = on(0), was = [1, 2, 3, 4, 5, 6, 7, 8].filter(n => used(n) >= 3).map(on)
    if (now >= 3 && was.length >= FACT.weeks && now >= Math.max(...was) + 2) { const f = l.filter(e => e.date > shift(today, -7)), v = f.map(e => e.value).filter(x => x != null)
      say({ id: `symptom:${k}`, family: 'baseline', blobs: ['body'], about: ['sym:' + k], size: Math.min(1, (now - Math.max(...was)) / 4),
        say: `${k} is recorded on ${now} days this week. In the ${was.length} earlier weeks with enough recorded, it was never more than ${Math.max(...was)}.${v.length >= 2 ? ` Intensity was ${Math.min(...v) === Math.max(...v) ? v[0] : `${Math.min(...v)} to ${Math.max(...v)}`} of 10.` : ''}`,
        evidence: { from: shift(today, -6), to: today, n: now, before: { weeks: was }, scale: '1 to 10', measures: 'days it’s in your log or your notes. A day without an entry is unknown, not a day without it', ...src(f) } }) }
    else if (now) hush(`symptom:${k}`, 'within the usual number of days logged', `${now} days this week`)
  }

  // ── severe ── One entry you rated yourself. What it means isn't said.
  for (const [k, l] of groupBy(eps.filter(e => e.kind === 'symptom' && e.value > 0 && e.date <= today), e => `${e.what}${e.region && !e.what.toLowerCase().includes(e.region) ? `, ${e.region}` : ''}`)) {
    const late = l.filter(e => e.date >= shift(today, -1)).sort((a, b) => b.value - a.value || b.at - a.at)[0], old = l.filter(e => e.date < shift(today, -1))
    if (!late) continue
    const top = old.length >= FACT.severeOf && late.value > Math.max(...old.map(e => e.value))
    if (late.value < FACT.severe && !(top && late.value >= 6)) continue
    say({ id: `severe:${k}:${late.date}`, family: 'severe', blobs: ['body'], about: ['sym:' + late.what], size: late.value / 10, first: true,
      say: `You rated ${k.toLowerCase()} ${late.value} of 10 ${late.date === today ? 'today' : 'yesterday'}${top ? `, the highest of ${old.length + 1} ratings since ${nice(old.sort((a, b) => a.date.localeCompare(b.date))[0].date)}` : ''}.`,
      evidence: { from: old[0]?.date || late.date, to: late.date, n: old.length + 1, with: late.value, before: { ratings: old.map(e => e.value) }, scale: '1 to 10', dates: [late.date], ids: late.src, measures: late.from || 'the intensity you gave it' } })
  }

  // ── music ── Counted in plays. Minutes only when a play says how long it ran.
  const plays = eps.filter(e => e.kind === 'play' && e.date <= today), thisWeek = plays.filter(e => e.date > shift(today, -7)), before = plays.filter(e => e.date > shift(today, -35) && e.date <= shift(today, -7))
  if (thisWeek.length >= 30 && before.length >= 60 && days(before).length >= 10) for (const [type, of] of [['artist', e => [e.by]], ['genre', e => e.genre || []]]) {
    const count = (l) => { const m = new Map(); for (const e of l) for (const k of of(e)) if (k) m.set(k, (m.get(k) || 0) + 1); return m }, known = (l) => l.filter(e => of(e).some(Boolean)), a = count(thisWeek), b = count(before), [k, n] = [...a].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0] || [], N = known(thisWeek).length, M = known(before).length
    if (!k || N < 30 || M < 60) continue
    const x = n / N, y = (b.get(k) || 0) / M
    if (n < FACT.plays || x < FACT.share || x < y * FACT.shareBy) { hush(`music:${type}`, 'near your usual share', `${k}, ${n} of ${N}`); continue }
    const mine = thisWeek.filter(e => of(e).includes(k)), timed = mine.every(e => e.actual?.mins)
    say({ id: `music:${type}:${k.toLowerCase()}`, family: 'music', blobs: ['mind'], about: ['music:' + type], size: Math.min(1, x - y + 0.2), say: `${k} was ${n} of ${N} plays this week${timed ? ` (${dur(mine.reduce((s, e) => s + e.actual.mins, 0))})` : ''}, up from ${b.get(k) || 0} of ${M} in the preceding four weeks.`,
      evidence: { from: shift(today, -6), to: today, n: N, num: n, den: N, before: { num: b.get(k) || 0, den: M }, measures: `plays your music service recorded${type === 'genre' ? ', where the genre is known' : ''}. ${timed ? '' : 'It doesn’t say how long each one ran, so there are no minutes'}`, ...src(mine) } })
    break
  }

  // ── theme ── The phrase only, never what was said around it.
  const notes = eps.filter(e => e.kind === 'note' && e.text && e.date > shift(today, -56) && e.date <= today)
  if (days(notes).length >= 6) for (const t of computeTopics(notes.map((e, i) => ({ title: '', desc: e.text, date: e.date, mins: 1, i })), { max: 12, minSessions: FACT.notes }).filter(t => !t.fallback)) {
    const l = [...new Set(t.entries.map(e => e.date))].sort(), late = l.filter(d => d > shift(today, -14)), early = l.filter(d => d <= shift(today, -14)), earlier = days(notes.filter(e => e.date <= shift(today, -14))).length
    if (late.length < FACT.notes || early.length || earlier < 5) continue
    say({ id: `theme:${t.id}`, family: 'theme', blobs: ['mind'], about: ['theme:' + t.id], size: Math.min(1, late.length / 6), say: `“${t.label}” is in your journal on ${late.length} days in the last two weeks, and on none of the ${earlier} days you wrote in the six weeks before.`,
      evidence: { from: shift(today, -13), to: today, n: late.length, before: { n: earlier }, dates: late, ids: notes.filter(e => late.includes(e.date)).map(e => e.id), measures: 'the days a phrase appears in what you wrote' } })
    break   // one, the most written
  }

  // ── day ── A one-off, and only the good ones. What was ticked is what's recorded, not why.
  const rated = [...byDay].map(([d, l]) => [d, l.filter(e => e.kind === 'rating' && e.value.mood != null).map(e => e.value.mood)]).filter(([, v]) => v.length).sort((a, b) => a[0].localeCompare(b[0])), [d, v] = last(rated) || [], was = rated.slice(0, -1).filter(([x]) => x >= shift(today, -56)).map(([, x]) => mean(x))
  if (d >= shift(today, -2) && d < today && v.length >= FACT.dayRatings && was.length >= FACT.dayOf && mean(v) > Math.max(...was) && mean(v) - mean(was) >= FACT.dayBy) {
    const what = [...new Set(byDay.get(d).filter(e => (isAct(e) || e.kind === 'time') && e.status === 'done' && !e.routine && (e.purpose || e.who?.length || e.kind === 'time')).map(e => e.what))].slice(0, 2)
    say({ id: `day:${d}`, family: 'day', blobs: ['mind'], about: ['day', 'mood'], size: Math.min(1, (mean(v) - mean(was)) / 1.5), say: `${d === shift(today, -1) ? 'Yesterday' : nice(d)} was your highest-rated day in eight weeks: ${rated(mean(v))}, where ${beside(mean(was), mean(v))} is your usual.${what.length ? ` You recorded ${what.map(w => `“${w}”`).join(' and ')} that day.` : ''}`,
      evidence: { from: shift(today, -56), to: d, n: was.length + 1, with: mean(v), without: mean(was), dates: [d], ids: byDay.get(d).filter(e => e.kind === 'rating').flatMap(e => e.src), measures: `${v.length} mood ratings that day, against ${was.length} other rated days` } })
  }

  // ── habit ──
  const did = eps.filter(e => (isAct(e) || e.kind === 'time') && !e.routine && e.date < today && e.date > begin), found = []
  const groups = [...[...groupBy(did.filter(e => e.purpose), e => 'goal:' + e.purpose.id)].map(([k, l]) => ({ k, l, name: l[0].purpose.name, goal: l[0].purpose.rank })), ...[...groupBy(did, e => stem(e.what))].map(([k, l]) => ({ k: 'habit:' + k, l, name: `“${last(l).what}”`, goal: rank(last(l)) }))]
    .map(g => ({ ...g, on: new Set(g.l.filter(e => e.status === 'done').map(e => e.date)) })).filter(g => g.on.size >= FACT.habit).sort((a, b) => b.on.size - a.on.size || a.k.localeCompare(b.k)).slice(0, 8)
  const live = new Map([...byDay].map(([d, l]) => [d, l.filter(e => inUse([e], isPlan) || (isPlan(e) && e.status === 'done'))]))
  for (const g of groups) {
    const mine = new Set(g.l), weeks = new Map(), born = g.l.reduce((d, e) => (e.date < d ? e.date : d), today)   // before it was ever planned, it wasn't a habit that was missing
    // Only days with something else recorded: otherwise a break from Bloom would look like a break from this.
    for (const [day, l] of live) if (day > begin && day >= born && day < today && (g.on.has(day) || l.some(e => !mine.has(e)))) { const w = Math.floor(apart(born, day) / 7), x = weeks.get(w) || { n: 0, on: 0, first: day }; x.n++; x.on += g.on.has(day); if (day < x.first) x.first = day; weeks.set(w, x) }
    const list = [...weeks].sort((a, b) => a[0] - b[0]).map(([, x]) => x), best = (l) => { let out = null; const N = l.reduce((s, x) => s + x.n, 0), O = l.reduce((s, x) => s + x.on, 0), p = O / N; let n = 0, o = 0; for (let i = 0; i < l.length - 3; i++) { n += l[i].n; o += l[i].on; if (i < 3 || n < FACT.habitSide || N - n < FACT.habitSide) continue; const z = Math.abs(o / n - (O - o) / (N - n)) / Math.sqrt((p * (1 - p) || 1e-9) * (1 / n + 1 / (N - n))); if (!out || z > out.z) out = { z, i, n, o, n2: N - n, o2: O - o } } return out }
    const b = list.length >= 8 && best(list); if (!b) continue
    // Whole weeks are shuffled, so a run of days alike doesn't count as many.
    let s = 7, hits = 0; const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    for (let t = 0; t < 2000; t++) { const l = [...list]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [l[i], l[j]] = [l[j], l[i]] } const x = best(l); if (x && x.z >= b.z - 1e-9) hits++ }
    found.push({ g, b, list, p: (hits + 1) / 2001 })
  }
  const lucky = stepUp(found, FACT.habitP)
  for (const f of found) {
    const { g, b, list } = f, x = b.o / b.n, y = b.o2 / b.n2, tail = list.slice(-2), near = tail.reduce((s, w) => s + w.on, 0) / tail.reduce((s, w) => s + w.n, 0)
    if (!lucky.has(f) || Math.max(x / (y || 1e-9), y / (x || 1e-9)) < FACT.habitTimes || Math.abs(near - y) > Math.abs(near - x)) { hush(`change:${g.k}`, lucky.has(f) ? 'changed, but not by much or not lately' : 'about as often as before', `${b.o} of ${b.n} days, then ${b.o2} of ${b.n2}`); continue }
    const turn = list[b.i + 1].first
    if (turn < shift(today, -FACT.habitNew)) { hush(`change:${g.k}`, 'changed too long ago to be news', nice(turn)); continue }
    say({ id: `change:${g.k}`, family: 'habit', pace: true, blobs: ['goals'], about: [g.k], goal: g.goal, size: Math.min(1, Math.abs(x - y) * 2), sure: 0.8,
      say: `${g.name} was checked off on ${b.o2} of ${b.n2} days since ${nice(turn)}, ${y > x ? 'up' : 'down'} from ${b.o} of ${b.n} before that.`,
      evidence: { from: g.l.reduce((d, e) => (e.date < d ? e.date : d), today), to: shift(today, -1), n: b.n + b.n2, with: y, without: x, p: f.p, tried: found.length, turn, dates: [...g.on].sort(), measures: 'days with anything else recorded in Bloom. The turning point is the week where the two sides differ most, and shuffled weeks seldom differ as much' } })
  }
}
