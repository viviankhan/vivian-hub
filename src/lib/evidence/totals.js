// Plain counts from this week, each kept only when there's a reason to say it:
// it's well off your own usual, a set of things is finished, something named for
// someone is close and still open, or a dose has no answer. A count with no such
// reason goes to `quiet`, with why. These are facts, never put as patterns.
import { shift } from './episodes.js'
import { isAct } from './purpose.js'
import { inUse, isPlan } from './days.js'
import { DEFAULT_MIND_RULES } from '../mind.js'
import { facts } from './facts.js'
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
  used: 3,                  // days with anything recorded a week needs before it can be compared with another
  nights: 4,                // recorded nights a week needs before its average is given
  short: 0.9,               // of the hours you set in Bloom
}

// This week is the 7 days up to and including today; "before" is the 4 weeks ahead of that.
// The number of hours a night is compared with is the one you set in Bloom, under
// Sleep & evenings (sleepNeedHours). It starts at 8 for everyone, so an 8 may be
// nobody's choice: then nights are only compared with your own usual. It's a
// setting, not a medical target, and nothing here says it is one.
export function totals(eps, table, { today, sleepNeedHours = null }) {
  const NIGHT = sleepNeedHours && sleepNeedHours !== DEFAULT_MIND_RULES.sleepNeedHours ? sleepNeedHours * 60 : null
  const from = shift(today, -6), back = shift(today, -34), out = [], quiet = []
  const week = (e) => e.date >= from && e.date <= today, before = (e) => e.date >= back && e.date < from, wk = (e) => Math.floor((Date.parse(from) - Date.parse(e.date) - 1) / 604800000)
  const say = (f) => out.push({ kind: 'total', when: today, sure: 1, ...f }), hush = (id, why, what) => quiet.push({ id, why, what })
  const src = (l) => ({ ids: l.flatMap(e => e.src), dates: [...new Set(l.map(e => e.date))].sort() })
  const tasks = eps.filter(e => isAct(e) && !e.routine)
  // Only weeks with enough recorded are compared. A week Bloom wasn't opened isn't a week nothing happened.
  const days = new Map(); for (const e of eps) if (e.date >= shift(today, -35) && e.date <= today) days.set(e.date, [...(days.get(e.date) || []), e])
  const usedIn = (a, b) => [...days].filter(([d, l]) => d >= a && d <= b && (inUse(l, isPlan) || l.some(e => isPlan(e) && e.status === 'done'))).length
  const good = [0, 1, 2, 3].filter(n => usedIn(shift(from, -7 * (n + 1)), shift(from, -7 * n - 1)) >= TOTAL.used), thisOk = usedIn(from, today) >= TOTAL.used
  const inGood = (l) => l.filter(e => good.includes(wk(e))), per = good.length || 1
  const usually = good.length === 4 ? 'in the preceding four weeks' : `in ${good.length} of the preceding four weeks, the ones with enough recorded`
  // Today isn't over, so "fewer than usual" also has to be true of the 7 full days before it.
  const full = (e) => e.date >= shift(today, -7) && e.date < today

  // ── Goals: how each one moved, by what was finished ──
  const noted = eps.filter(e => e.kind === 'amount' && e.purpose)   // amounts written in a note that no task has
  for (const [id, mine] of groupBy(tasks.filter(e => e.purpose), e => e.purpose.id)) {
    const wrote = noted.filter(e => e.purpose.id === id), wrotePast = inGood(wrote.filter(before))
    const { name, rank } = mine[0].purpose, now = mine.filter(week), done = now.filter(e => e.status === 'done'), was = inGood(mine.filter(e => before(e) && e.status === 'done'))
    const weeks = new Set(was.map(wk)).size, usual = was.length / per, evidence = { from, to: today, num: done.length, den: now.length, n: now.length, before: { from: back, to: shift(from, -1), done: was.length, weeks }, ...src(now), open: now.filter(e => e.status !== 'done').map(e => e.what) }
    const base = { id: `goal:${id}`, blobs: ['goals'], about: ['goal:' + id], evidence, goal: rank }
    const ratio = usual ? done.length / usual : 0, fewer = usual && mine.filter(e => full(e) && e.status === 'done').length / usual <= 1 / TOTAL.pace
    if (thisOk && weeks >= TOTAL.weeksBefore && Math.abs(done.length - usual) >= TOTAL.paceBy && (ratio >= TOTAL.pace || (ratio <= 1 / TOTAL.pace && fewer)))
      say({ ...base, family: 'progress', say: `${name}: ${plural(done.length, 'task')} checked off this week, ${done.length > usual ? 'up' : 'down'} from about ${one(usual)} a week ${usually}.`, size: Math.min(1, Math.abs(done.length - usual) / Math.max(usual, 3)) })
    else if (done.length >= TOTAL.finished && done.length === now.length) say({ ...base, family: 'progress', say: `${name}: all ${now.length} tasks planned for this week are checked off.`, size: 0.6 })
    else if (now.length) hush(base.id, 'near your usual week', `${done.length} of ${now.length} ticked, usually about ${one(usual)}`)

    // Amounts you typed in yourself, never a count of ticks. A finished task
    // with the field left empty is said, not guessed.
    for (const unit of new Set([...mine, ...wrote].flatMap(e => e.qty.map(q => q.unit)))) {
      const has = (e) => e.qty.some(q => q.unit === unit), of = (l) => sum(l.flatMap(e => e.qty.filter(q => q.unit === unit).map(q => q.n))), gave = [...done, ...wrote.filter(week)].filter(has), past = [...was, ...wrotePast].filter(has), n = of(gave), wasN = of(past) / per, r = wasN ? n / wasN : 0
      const kin = new Set(mine.filter(has).map(e => stem(e.what))), blank = done.filter(e => !gave.includes(e) && kin.has(stem(e.what)))
      if (!gave.length) continue
      if (new Set(past.map(wk)).size >= TOTAL.weeksBefore && thisOk && (r >= TOTAL.pace || (r <= 1 / TOTAL.pace && fewer)))
        say({ ...base, id: `amount:${id}:${unit}`, about: ['goal:' + id, `amount:${unit}`], family: 'progress', say: `${name}: ${one(n)} ${unit.toLowerCase()} recorded this week, ${n > wasN ? 'up' : 'down'} from about ${Math.round(wasN)} a week ${usually}.`, note: blank.length ? `${plural(blank.length, 'finished task')} had no recorded quantity.` : '', evidence: { ...evidence, num: n, den: null, n: gave.length, read: [...new Set(gave.flatMap(e => e.qty.filter(q => q.unit === unit).map(q => (q.from === 'typed' ? 'numbers you typed in' : q.from))))], blank: blank.map(e => e.what), ...src(gave) }, size: 0.1 + Math.min(1, Math.abs(n - wasN) / wasN) })
      else hush(`amount:${id}:${unit}`, 'near your usual week', `${one(n)} ${unit}, usually about ${Math.round(wasN)}`)
    }
  }
  // ── Goals: what's named for someone ──
  for (const [name, mine] of groupBy(tasks.flatMap(e => e.who.map(p => ({ ...e, p }))), e => e.p.name)) {
    const now = mine.filter(week), soon = mine.filter(e => e.status === 'open' && e.date >= from && e.date <= shift(today, TOTAL.promiseDays)).sort((a, b) => a.date.localeCompare(b.date)), all = [...new Map([...now, ...soon].map(e => [e.id, e])).values()], done = all.filter(e => e.status === 'done')
    if (!all.length) continue
    const role = mine[0].p.role, who = role ? `${name} (${role})` : name, rel = all.every(e => e.p.rel === 'for') ? 'for' : 'with', next = soon.find(e => e.date >= today) || soon[0], purposes = [...new Set(all.map(e => e.purpose?.name).filter(Boolean))]
    const base = { id: `who:${name}`, family: 'commitment', due: next?.date, blobs: ['goals'], about: ['who:' + name], evidence: { from, to: shift(today, TOTAL.promiseDays), num: done.length, den: all.length, n: all.length, open: soon.map(e => e.what), relation: all.map(e => ({ what: e.what, rel: e.p.rel, from: e.p.from })), purposes, ...src(all) }, goal: Math.min(...all.map(e => e.purpose?.rank ?? 9)) }
    const left = next && (next.date < today ? `“${next.what}”, planned for ${dayName(next.date, today)}, isn’t checked off` : `“${next.what}” is planned for ${dayName(next.date, today)}`)
    if (next && all.length > 1) say({ ...base, say: `You’ve checked off ${done.length} of ${all.length} tasks linked to ${who}. ${cap(left)}.`, size: 0.5 + 0.5 * (soon.length / all.length), action: 1 })
    else if (next) say({ ...base, say: `${cap(left)}. It’s ${rel} ${who}.`, size: 0.5, action: 1 })
    else if (done.length >= TOTAL.finished) say({ ...base, say: `All ${done.length} tasks ${rel} ${who} this week are checked off.`, size: 0.6 })
    else hush(base.id, 'nothing open, and too few to call finished', `${done.length} ticked`)
  }

  // ── Body: nights, against your own usual, and the hours you set if you set any ──
  const nights = eps.filter(e => e.kind === 'night'), seen = nights.filter(week), own = nights.filter(before)
  if (seen.length < TOTAL.nights) { if (seen.length) hush('sleep', 'too few recorded nights', `${seen.length} of 7`) } else {
    const avg = mean(seen.map(e => e.actual.mins)), usual = own.length >= 10 ? mean(own.map(e => e.actual.mins)) : null, said = seen.filter(e => e.sure === 'said').length
    const d = usual == null ? 0 : avg - usual, off = Math.abs(d) >= 40, under = NIGHT && avg < NIGHT * TOTAL.short
    const what = said === seen.length ? `The sleep times you gave average ${dur(avg)} this week` : `Your phone was quiet overnight for ${dur(avg)} on average this week`
    if (under || off) say({ id: 'sleep', family: 'baseline', blobs: ['body'], about: ['sleep'], size: Math.min(1, Math.max(Math.abs(d) / 120, NIGHT ? (NIGHT - avg) / 180 : 0)),
      say: `${what}${off ? `, ${d > 0 ? 'up' : 'down'} from ${dur(usual)} in the preceding four weeks` : ''}${under ? `. That’s ${Math.round(avg / NIGHT * 100)}% of the ${dur(NIGHT)} set in Bloom` : ''}. ${seen.length} of 7 nights were recorded.`,
      evidence: { from, to: today, num: Math.round(sum(seen.map(e => e.actual.mins))), den: NIGHT ? seen.length * NIGHT : null, n: seen.length, missing: 7 - seen.length, before: usual == null ? null : { from: back, to: shift(from, -1), avg: usual, n: own.length }, said, measures: said === seen.length ? 'the times you gave' : 'how long the phone was quiet, which is the most sleep there can have been, unless you gave the times', ...src(seen) } })
    else hush('sleep', 'near your usual', dur(avg))
  }
  // ── Body: each medicine by itself, only where a dose wasn't recorded as taken ──
  for (const [name, mine] of groupBy(eps.filter(e => e.kind === 'dose' && week(e) && e.status !== 'open' && !(e.date === today && e.status === 'unknown')), e => e.what)) {
    const took = mine.filter(e => e.status === 'done'), no = mine.filter(e => e.status === 'skipped'), unknown = mine.filter(e => e.status === 'unknown'), units = [...new Set(mine.flatMap(e => e.qty.map(q => q.unit)))], every = units.length === 1 && mine.every(e => e.qty.length)
    const mg = (l) => one(sum(l.flatMap(e => e.qty.map(q => q.n))))
    // Many people don't tick every dose. No answer is only news when you usually
    // give one: at least a third fewer recorded than in the 4 weeks before.
    const past = eps.filter(e => e.kind === 'dose' && e.what === name && before(e)), usual = past.length ? past.filter(e => e.status !== 'unknown').length / past.length : 0, fewer = unknown.length >= 2 && usual - (mine.length - unknown.length) / mine.length >= 0.33
    if (!no.length && !fewer && !mine.some(e => e.status === 'unavailable')) { hush(`dose:${name}`, 'recorded about as usual', `${took.length} of ${mine.length}`); continue }
    const count = (n) => ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'][n] || String(n), away = mine.filter(e => e.status === 'unavailable')
    const rest = [no.length && `${count(no.length)} skipped`, away.length && `${count(away.length)} you couldn’t take`, unknown.length && `${count(unknown.length)} unconfirmed`].filter(Boolean).map((x, i) => (i ? x[0].toLowerCase() + x.slice(1) : x))
    say({ id: `dose:${name}`, family: 'dose', blobs: ['body'], about: ['dose:' + name], size: (mine.length - took.length) / mine.length,
      say: `${name}: ${took.length} of ${mine.length} scheduled dose${mine.length === 1 ? '' : 's'} recorded as taken this week${every ? ` (${mg(took)} of ${mg(mine)} ${units[0]})` : ''}. ${rest.join('; ')}.`,
      evidence: { from, to: today, num: took.length, den: mine.length, n: mine.length, skipped: no.map(e => e.date), unknown: unknown.map(e => e.date), tickedWithTask: unknown.filter(e => e.withTask).map(e => e.date), amount: every ? 'the amount in its name, times the doses recorded taken' : null, ...src(mine) } })
  }

  // A week's average rating isn't compared with other weeks. Moods wander from day
  // to day, and with ratings on 3 days a week an ordinary wander was called a
  // change in 13 of 60 histories with none in them.

  // ── Mind: an app that takes much more or less of the day than it did ──
  for (const c of table.causes.filter(c => c.key.startsWith('app:'))) {
    const d = [...c.by], a = d.filter(([k]) => k >= from && k < today).map(([, v]) => v), b = d.filter(([k]) => k >= back && k < from).map(([, v]) => v), app = c.key.slice(4)
    if (a.length < 4 || b.length < 14) continue
    const x = mean(a), y = mean(b)
    if (Math.abs(x - y) < 30 || (x / (y || 1) < 1.5 && x / (y || 1) > 1 / 1.5)) { hush(`week:${c.key}`, 'near your usual', `${dur(x)} a day, usually ${dur(y)}`); continue }
    say({ id: `week:${c.key}`, family: 'baseline', blobs: ['mind'], about: [c.key], size: Math.min(1, Math.abs(x - y) / 120), say: `${app} averaged ${dur(x)} open on recorded days this week, ${x > y ? 'up' : 'down'} from ${dur(y)} in the preceding four weeks.`, evidence: { from, to: shift(today, -1), n: a.length, with: x, without: y, before: { from: back, to: shift(from, -1), n: b.length }, covered: { now: a.length, before: b.length }, measures: 'how long it was open, by your phone’s signals, on days with any app recorded. Open isn’t the same as looked at' } })
  }
  facts(eps, { today, say, hush })
  return { said: out, quiet }
}
export const groupBy = (l, f) => { const m = new Map(); for (const x of l) m.set(f(x), [...(m.get(f(x)) || []), x]); return m }
// "Run plate 3" and "Run plate 4" are the same kind of task.
export const stem = (s) => String(s).toLowerCase().replace(/[\d#]+/g, '').replace(/[^\p{L}]+/gu, ' ').trim()
