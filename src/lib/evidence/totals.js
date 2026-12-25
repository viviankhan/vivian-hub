// Plain counts from this week, each kept only when there's a reason to say it:
// it's well off your own usual, a set of things is finished, something named for
// someone is close and still open, or a dose has no answer. A count with no such
// reason goes to `quiet`, with why. These are facts, never put as patterns.
import { shift } from './episodes.js'
import { dur } from '../study.js'

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, sum = (a) => a.reduce((x, y) => x + y, 0)
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, one = (v) => String(Math.round(v * 10) / 10)
const cap = (s) => s[0].toUpperCase() + s.slice(1), list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const dayName = (k, today) => (k === today ? 'today' : k === shift(today, 1) ? 'tomorrow' : k === shift(today, -1) ? 'yesterday' : new Date(k + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' }))
export const TOTAL = {
  pace: 1.5, paceBy: 2,     // done this week: half as many again as usual (or two thirds of it), and by at least 2
  weeksBefore: 3,           // of the 4 weeks before, how many need a record before "usual" means anything
  promiseDays: 3,           // how close something for a person has to be
  finished: 3,              // the fewest planned things worth calling all done
  ratedWeeks: 12,           // a week's rating has to be outside all of the last 12 weeks (at least 6 of them rated)
  nights: 4,                // recorded nights a week needs before its average is given
  short: 0.9,               // of a 7 h 30 min night, the middle of the 7 to 8 hours usually given
}
const NIGHT = 450

// This week is the 7 days up to and including today; "before" is the 4 weeks ahead of that.
export function totals(eps, table, { today }) {
  const from = shift(today, -6), back = shift(today, -34), out = [], quiet = []
  const week = (e) => e.date >= from && e.date <= today, before = (e) => e.date >= back && e.date < from, wk = (e) => Math.floor((Date.parse(from) - Date.parse(e.date) - 1) / 604800000)
  const say = (f) => out.push({ kind: 'total', when: today, sure: 1, ...f }), hush = (id, why, what) => quiet.push({ id, why, what })
  const src = (l) => ({ ids: l.flatMap(e => e.src), dates: [...new Set(l.map(e => e.date))].sort() })
  const tasks = eps.filter(e => e.kind === 'task' && !e.routine)

  // ── Goals: how each one moved, by what was finished ──
  for (const [id, mine] of groupBy(tasks.filter(e => e.purpose), e => e.purpose.id)) {
    const { name, rank } = mine[0].purpose, now = mine.filter(week), done = now.filter(e => e.status === 'done'), was = mine.filter(e => before(e) && e.status === 'done')
    const weeks = new Set(was.map(wk)).size, usual = was.length / 4, evidence = { from, to: today, num: done.length, den: now.length, n: now.length, before: { from: back, to: shift(from, -1), done: was.length, weeks }, ...src(now), open: now.filter(e => e.status !== 'done').map(e => e.what) }
    const base = { id: `goal:${id}`, blobs: ['goals'], about: ['goal:' + id], evidence, goal: rank }
    const ratio = usual ? done.length / usual : 0
    if (weeks >= TOTAL.weeksBefore && Math.abs(done.length - usual) >= TOTAL.paceBy && (ratio >= TOTAL.pace || ratio <= 1 / TOTAL.pace))
      say({ ...base, family: 'progress', say: `${name}: ${plural(done.length, 'task')} ticked this week, compared with about ${one(usual)} a week in the 4 weeks before.`, size: Math.min(1, Math.abs(done.length - usual) / Math.max(usual, 3)) })
    else if (done.length >= TOTAL.finished && done.length === now.length) say({ ...base, family: 'progress', say: `${name}: all ${now.length} tasks planned for this week are ticked.`, size: 0.6 })
    else if (now.length) hush(base.id, 'near your usual week', `${done.length} of ${now.length} ticked, usually about ${one(usual)}`)

    // Amounts you typed in yourself, never a count of ticks. A finished task
    // with the field left empty is said, not guessed.
    for (const unit of new Set(mine.flatMap(e => e.qty.map(q => q.unit)))) {
      const of = (l) => sum(l.flatMap(e => e.qty.filter(q => q.unit === unit).map(q => q.n))), gave = done.filter(e => e.qty.some(q => q.unit === unit)), n = of(gave), wasN = of(was) / 4, r = wasN ? n / wasN : 0
      const kin = new Set(mine.filter(e => e.qty.some(q => q.unit === unit)).map(e => stem(e.what))), blank = done.filter(e => !gave.includes(e) && kin.has(stem(e.what)))
      if (!gave.length) continue
      if (new Set(was.filter(e => e.qty.some(q => q.unit === unit)).map(wk)).size >= TOTAL.weeksBefore && (r >= TOTAL.pace || r <= 1 / TOTAL.pace))
        say({ ...base, id: `amount:${id}:${unit}`, about: ['goal:' + id, `amount:${unit}`], family: 'progress', say: `${name}: ${one(n)} ${unit.toLowerCase()} recorded this week, compared with about ${Math.round(wasN)} a week in the 4 weeks before.${blank.length ? ` ${plural(blank.length, 'finished task')} had no number.` : ''}`, evidence: { ...evidence, num: n, den: null, n: gave.length, blank: blank.map(e => e.what), ...src(gave) }, size: 0.1 + Math.min(1, Math.abs(n - wasN) / wasN) })
      else hush(`amount:${id}:${unit}`, 'near your usual week', `${one(n)} ${unit}, usually about ${Math.round(wasN)}`)
    }
  }
  // ── Goals: what's named for someone ──
  for (const [name, mine] of groupBy(tasks.flatMap(e => e.who.map(p => ({ ...e, p }))), e => e.p.name)) {
    const now = mine.filter(week), soon = mine.filter(e => e.status === 'open' && e.date >= from && e.date <= shift(today, TOTAL.promiseDays)).sort((a, b) => a.date.localeCompare(b.date)), all = [...new Map([...now, ...soon].map(e => [e.id, e])).values()], done = all.filter(e => e.status === 'done')
    if (!all.length) continue
    const role = mine[0].p.role, who = role ? `${name} (${role})` : name, rel = all.every(e => e.p.rel === 'for') ? 'for' : 'with', next = soon.find(e => e.date >= today) || soon[0], purposes = [...new Set(all.map(e => e.purpose?.name).filter(Boolean))]
    const base = { id: `who:${name}`, family: 'commitment', blobs: ['goals'], about: ['who:' + name], evidence: { from, to: shift(today, TOTAL.promiseDays), num: done.length, den: all.length, n: all.length, open: soon.map(e => e.what), relation: all.map(e => ({ what: e.what, rel: e.p.rel, from: e.p.from })), purposes, ...src(all) }, goal: Math.min(...all.map(e => e.purpose?.rank ?? 9)) }
    const left = next && (next.date < today ? `“${next.what}”, planned for ${dayName(next.date, today)}, isn’t ticked` : `“${next.what}” is planned for ${dayName(next.date, today)}`)
    if (next && all.length > 1) say({ ...base, say: `${done.length} of ${all.length} tasks ${rel} ${who} are ticked. ${cap(left)}.`, size: 0.5 + 0.5 * (soon.length / all.length), action: 1 })
    else if (next) say({ ...base, say: `${cap(left)}. It’s ${rel} ${who}.`, size: 0.5, action: 1 })
    else if (done.length >= TOTAL.finished) say({ ...base, say: `All ${done.length} tasks ${rel} ${who} this week are ticked.`, size: 0.6 })
    else hush(base.id, 'nothing open, and too few to call finished', `${done.length} ticked`)
  }

  // ── Body: nights, against 7 h 30 min and your own usual ──
  const nights = eps.filter(e => e.kind === 'night'), seen = nights.filter(week), own = nights.filter(before)
  if (seen.length < TOTAL.nights) { if (seen.length) hush('sleep', 'too few recorded nights', `${seen.length} of 7`) } else {
    const avg = mean(seen.map(e => e.actual.mins)), usual = own.length >= 10 ? mean(own.map(e => e.actual.mins)) : null, said = seen.filter(e => e.sure === 'said').length
    const d = usual == null ? 0 : avg - usual, off = Math.abs(d) >= 40
    const what = said === seen.length ? 'The sleep times you gave average' : 'Your phone was quiet overnight for'
    if (avg < NIGHT * TOTAL.short || off) say({ id: 'sleep', family: 'baseline', blobs: ['body'], about: ['sleep'], size: Math.min(1, Math.max(Math.abs(d) / 120, (NIGHT - avg) / 180)),
      say: `${what} ${dur(avg)}${said === seen.length ? '' : ' on average'} this week, ${Math.round(avg / NIGHT * 100)}% of a 7h 30m night, from ${seen.length} of 7 nights${off ? `. The 4 weeks before averaged ${dur(usual)}` : ''}.`,
      evidence: { from, to: today, num: Math.round(sum(seen.map(e => e.actual.mins))), den: seen.length * NIGHT, n: seen.length, missing: 7 - seen.length, before: usual == null ? null : { from: back, to: shift(from, -1), avg: usual, n: own.length }, said, measures: 'how long the phone was quiet, which is the most sleep there can have been, unless you gave the times', ...src(seen) } })
    else hush('sleep', 'near your usual, and near 7h 30m', dur(avg))
  }
  // ── Body: each medicine by itself, only where a dose wasn't recorded as taken ──
  for (const [name, mine] of groupBy(eps.filter(e => e.kind === 'dose' && week(e) && e.status !== 'open'), e => e.what)) {
    const took = mine.filter(e => e.status === 'done'), no = mine.filter(e => e.status === 'skipped'), unknown = mine.filter(e => e.status === 'unknown'), units = [...new Set(mine.flatMap(e => e.qty.map(q => q.unit)))], every = units.length === 1 && mine.every(e => e.qty.length)
    const mg = (l) => one(sum(l.flatMap(e => e.qty.map(q => q.n))))
    if (!no.length && !unknown.length) { hush(`dose:${name}`, 'every dose recorded, as usual', `${took.length} of ${mine.length}`); continue }
    const rest = [no.length && `${no.length} marked skipped`, unknown.length && `${unknown.length} with no answer`].filter(Boolean)
    say({ id: `dose:${name}`, family: 'dose', blobs: ['body'], about: ['dose:' + name], size: (no.length + unknown.length) / mine.length,
      say: `${name}: ${took.length} of ${mine.length} scheduled doses recorded taken this week${every ? ` (${mg(took)} of ${mg(mine)} ${units[0]})` : ''}, ${list(rest)}.`,
      evidence: { from, to: today, num: took.length, den: mine.length, n: mine.length, skipped: no.map(e => e.date), unknown: unknown.map(e => e.date), amount: every ? 'the amount in its name, times the doses recorded taken' : null, ...src(mine) } })
  }

  // ── Mind and body: this week's ratings, only when no week in the last 12 was
  // as high or as low. Days next to each other are alike, so shuffling days
  // would call an ordinary week's drift a change; whole weeks don't.
  for (const o of table.results.filter(r => r.key !== 'follow')) {
    const weekOf = (n) => [...o.by].filter(([d]) => d > shift(today, -8 - 7 * n) && d <= shift(today, -1 - 7 * n)), now = weekOf(0)
    const past = Array.from({ length: TOTAL.ratedWeeks }, (_, n) => weekOf(n + 1)).filter(w => w.length >= 4).map(w => mean(w.map(([, y]) => y))), b = Array.from({ length: 4 }, (_, n) => weekOf(n + 1)).flat()
    if (now.length < 4 || past.length < TOTAL.ratedWeeks / 2 || b.length < 8) { if (now.length) hush(`week:${o.key}`, 'too few rated days or weeks', `${now.length} days this week, ${past.length} weeks before`); continue }
    const x = mean(now.map(([, y]) => y)), y = mean(b.map(([, v]) => v))
    if (!(past.every(v => x > v) || past.every(v => x < v)) || Math.abs(x - y) < o.min) { hush(`week:${o.key}`, 'within your usual range', `${one(x)}/5 this week, ${one(y)}/5 before`); continue }
    say({ id: `week:${o.key}`, family: 'baseline', blobs: [o.blob], about: [o.key], size: Math.min(1, Math.abs(x - y) / 1.5), sure: Math.min(1, now.length / 6),
      say: `Your ${{ mood: 'mood', energy: 'energy', body: 'physical health' }[o.key]} rating averaged ${one(x)}/5 over the last 7 days, compared with ${one(y)}/5 in the 4 weeks before.`,
      evidence: { from: shift(today, -7), to: shift(today, -1), n: now.length, nWithout: b.length, with: x, without: y, before: { from: shift(today, -35), to: shift(today, -8), n: b.length }, weeks: past, dates: now.map(([d]) => d).sort() } })
  }
  // ── Mind: an app that takes much more or less of the day than it did ──
  for (const c of table.causes.filter(c => c.key.startsWith('app:'))) {
    const d = [...c.by], a = d.filter(([k]) => k >= from && k < today).map(([, v]) => v), b = d.filter(([k]) => k >= back && k < from).map(([, v]) => v), app = c.key.slice(4)
    if (a.length < 4 || b.length < 14) continue
    const x = mean(a), y = mean(b)
    if (Math.abs(x - y) < 30 || (x / (y || 1) < 1.5 && x / (y || 1) > 1 / 1.5)) { hush(`week:${c.key}`, 'near your usual', `${dur(x)} a day, usually ${dur(y)}`); continue }
    say({ id: `week:${c.key}`, family: 'baseline', blobs: ['mind'], about: [c.key], size: Math.min(1, Math.abs(x - y) / 120), say: `${app} was open about ${dur(x)} a day this week, compared with ${dur(y)} in the 4 weeks before.`, evidence: { from, to: shift(today, -1), n: a.length, with: x, without: y, before: { from: back, to: shift(from, -1), n: b.length }, measures: 'how long it was open, by your phone’s signals' } })
  }
  return { said: out, quiet }
}
const groupBy = (l, f) => { const m = new Map(); for (const x of l) m.set(f(x), [...(m.get(f(x)) || []), x]); return m }
// "Run plate 3" and "Run plate 4" are the same kind of task.
const stem = (s) => String(s).toLowerCase().replace(/[\d#]+/g, '').replace(/[^\p{L}]+/gu, ' ').trim()
