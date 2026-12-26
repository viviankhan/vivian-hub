// A symptom across a repeating dose: is it recorded higher as the next one comes
// due? Two questions, kept apart:
//
//   due    the day before a dose was due, and the due day up to its time or to
//          when it was taken, against the days earlier in the same cycle. From
//          the schedule alone, so it says nothing about what was taken.
//   since  from about a day and a half before a full interval had passed since a
//          dose you confirmed with a time, against the days soon after it. A
//          dose with no confirmed time isn't used, and none is filled in.
//
// One cycle is one piece of evidence. Entries become a day's average, days a
// cycle's two averages, and only a cycle with both sides counts. The entry's own
// name and place on the body are kept apart from others.
//
// With ratings, the gap is in points of the 1 to 10 scale. Without enough, it's
// the share of days it was recorded, out of the days you recorded how you were
// at all (a check-in, a journal entry or any symptom). A day without any of
// those is unknown and in neither number. Only whole days are counted that way,
// so the due day itself is left out: a check-in later that evening would be missed.
//
//   MIN      6 cycles with both sides. In 5, even all agreeing happens by luck
//            1 time in 32, too often when two or more questions are asked.
//   luck     which of a cycle's days are the "before" ones is shuffled, and
//            the result is judged against how many questions were asked
//   later    the last third of the cycles must show it too, at least half as big
//   still    and the last two, if they have both sides, mustn't both go against it
//
// One in 100 by luck, not one in 20: it's looked at again every day, and health is
// no place for a guess.
//
// Only "higher before" is asked, because that was the question. Nothing here
// says why, or anything about taking a dose.
//
// Pure: tests/evidenceDose.test.mjs.
import { shift } from './episodes.js'
import { stepUp } from './checks.js'
import { isMove } from './move.js'
import { cantTakeLine } from '../doseTime.js'

const DAY = 86400000, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, one = (v) => String(Math.round(v * 10) / 10), pct = (v) => `${Math.round(v * 100)}%`
export const CYCLE = { min: 6, points: 1, share: 0.25, p: 0.01, every: [5, 35], days: 6, top: 2, keep: 0.5 }
const nice = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const label = (e) => (e.region && !e.what.toLowerCase().includes(e.region) ? `${e.what.toLowerCase()} (${e.region})` : e.what.toLowerCase())
const groupBy = (l, f) => { const m = new Map(); for (const x of l) m.set(f(x), [...(m.get(f(x)) || []), x]); return m }

// Repeating doses at least 5 days apart, each with its due days.
export const slowDoses = (eps) => [...groupBy(eps.filter(e => e.kind === 'dose' && e.every >= CYCLE.every[0] && e.every <= CYCLE.every[1]), e => e.series)].map(([series, l]) => ({ series, name: l[0].what, every: l[0].every, list: l.sort((a, b) => a.date.localeCompare(b.date)) }))

// → [{ start, end, near: [day], early: [day] }], a day being { date, y, n }
function cyclesOf(dose, anchor, rows, today) {
  const spans = anchor === 'due'
    ? dose.list.filter(d => d.date <= today).slice(1).map(d => { const stop = Math.min(d.due ?? Infinity, d.takenAt ?? Infinity); return { start: shift(d.date, -dose.every), end: d.date, side: (r) => (r.date <= shift(d.date, -dose.every) || r.date > d.date ? null : r.date === shift(d.date, -1) ? 1 : r.date === d.date ? (!r.any && r.at != null && (stop < Infinity ? r.at < stop : false) ? 1 : null) : 0) } })
    : dose.list.filter(d => d.status === 'done' && d.takenAt).map((d, i, l) => { const until = Math.min(l[i + 1]?.takenAt ?? Infinity, d.takenAt + (dose.every + 7) * DAY); return { start: d.date, end: l[i + 1]?.date || today, side: (r) => { const t = r.at ?? Date.parse(r.date + 'T12:00:00'), x = (t - d.takenAt) / DAY; return t >= until || x < 0.5 ? null : +(x >= dose.every - 1.5) } } })
  return spans.map(s => {
    const by = new Map()
    for (const r of rows) { const x = s.side(r); if (x == null) continue; const k = `${r.date}|${x}`; by.set(k, [...(by.get(k) || []), r]) }
    // A day has one row on a side, however often it was logged.
    const days = [...by].map(([k, l]) => ({ date: k.slice(0, 10), x: +k.slice(11), y: l[0].any ? Math.max(...l.map(r => r.y)) : mean(l.map(r => r.y)), n: l.length }))
    return { ...s, near: days.filter(d => d.x), early: days.filter(d => !d.x) }
  })
}
const gapOf = (l) => mean(l.map(c => mean(c.near.map(d => d.y)) - mean(c.early.map(d => d.y))))
function luck(cycles, times = 4000) {
  let s = 11 + cycles.length, hits = 0; const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }, real = gapOf(cycles)
  const cs = cycles.map(c => ({ k: c.near.length, y: [...c.near, ...c.early].map(d => d.y) }))
  for (let t = 0; t < times; t++) {
    let g = 0
    for (const c of cs) { let on = 0, all = 0; for (let i = 0; i < c.y.length; i++) all += c.y[i]; for (let i = 0; i < c.k; i++) { const j = i + Math.floor(rand() * (c.y.length - i)), v = c.y[j]; c.y[j] = c.y[i]; c.y[i] = v; on += v } g += on / c.k - (all - on) / (c.y.length - c.k) }
    if (g / cs.length >= real - 1e-9) hits++
  }
  return (hits + 1) / (times + 1)
}

export function doseCycles(eps, { today, table }) {
  const found = [], left = [], doses = slowDoses(eps), ill = eps.filter(e => e.kind === 'symptom' && e.date <= today)
  if (!doses.length || !ill.length) return { found, left, tried: 0 }
  const asked = [...groupBy(ill, label)].filter(([, l]) => new Set(l.map(e => e.date)).size >= CYCLE.days).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, CYCLE.top)
  const told = eps.filter(e => ['rating', 'note', 'symptom'].includes(e.kind) && e.date <= today), tests = []
  for (const dose of doses) for (const [name, l] of asked) for (const anchor of ['due', 'since']) {
    const id = `cycle:${dose.series}>${name}:${anchor}`, whole = (rows) => cyclesOf(dose, anchor, rows, today).filter(c => c.near.length && c.early.length)
    const rated = whole(l.filter(e => e.value > 0).map(e => ({ date: e.date, at: e.at, y: e.value })))
    // Any entry that day makes it a day with it; every other day you said something is one without.
    const had = new Set(l.map(e => e.date)), days = rated.length >= CYCLE.min ? [] : whole(told.map(e => ({ date: e.date, at: e.at, y: +had.has(e.date), any: true })))
    const scale = rated.length >= CYCLE.min, cycles = scale ? rated : days
    if (cycles.length < CYCLE.min) { left.push({ id, why: 'too few cycles with an entry both before and earlier', what: `${Math.max(rated.length, days.length)} of the ${CYCLE.min} needed, from ${cyclesOf(dose, anchor, [], today).length} ${anchor === 'due' ? 'due days' : 'doses with a confirmed time'}` }); continue }
    tests.push({ id, dose, name, l, anchor, scale, cycles, all: cyclesOf(dose, anchor, [], today).length, p: luck(cycles), gap: gapOf(cycles) })
  }
  const lucky = stepUp(tests, CYCLE.p)
  for (const t of tests) {
    const { cycles, scale, gap, dose, name, anchor } = t, no = (why) => left.push({ id: t.id, why, p: t.p, gap, n: cycles.length }), tail = cycles.slice(-Math.max(2, Math.ceil(cycles.length / 3))), last = cycles.slice(-2)
    if (!lucky.has(t)) { no('could be luck, for the number of questions asked'); continue }
    if (gap < (scale ? CYCLE.points : CYCLE.share)) { no('too small to matter'); continue }
    if (gapOf(tail) < gap * CYCLE.keep) { no('didn’t hold in the later cycles'); continue }
    if (last.every(c => gapOf([c]) < 0)) { no('the last two cycles went the other way'); continue }
    const near = mean(cycles.map(c => mean(c.near.map(d => d.y)))), early = mean(cycles.map(c => mean(c.early.map(d => d.y)))), dates = (k) => [...new Set(cycles.flatMap(c => c[k].map(d => d.date)))].sort(), dow = (d) => new Date(d + 'T12:00:00').getDay(), due = dose.list.filter(d => d.date <= today), week = new Set(due.map(d => dow(d.date))), N = dates('near'), E = dates('early')
    // When due days fall on different weekdays, the same weekdays can be compared.
    let weekday = 'Every due day here is the same day of the week, so these records can’t tell the dose’s cycle from that weekday itself.'
    if (week.size > 1) {
      const y = new Map(cycles.flatMap(c => [...c.near, ...c.early].map(d => [d.date, d.y]))), both = [0, 1, 2, 3, 4, 5, 6].map(w => [N.filter(d => dow(d) === w), E.filter(d => dow(d) === w)]).filter(([a, b]) => a.length && b.length), g = both.length && mean(both.map(([a, b]) => mean(a.map(d => y.get(d))) - mean(b.map(d => y.get(d)))))
      if (both.length >= 3 && g < gap * CYCLE.keep) { no('the day of the week explains it'); continue }
      weekday = both.length >= 3 ? `Due days fell on ${week.size} different weekdays, and it was still higher when the same weekdays were compared.` : 'Due days mostly fall on the same weekdays, so the weekday can’t be ruled out.'
    }
    // What else differed between those days. Said, not adjusted for.
    const at = (key, ds, f = (v) => v) => { const c = [...table.causes, table.work].find(c => c.key === key), v = c ? ds.map(d => c.by.get(d)).filter(x => x != null).map(f) : []; return v.length >= 5 ? mean(v) : null }
    const also = [['work days', 'work', v => +(v > 0), pct], ['nights before', 'sleep', v => v / 60, v => `${one(v)} h`], ['days with exercise', 'moved', v => v, pct]].flatMap(([w, key, f, show]) => { const a = at(key, N, f), b = at(key, E, f); return a == null || b == null ? [] : [{ what: w, before: show(a), earlier: show(b) }] })
    const how = scale ? `${one(near)} vs ${one(early)} of 10` : `on ${pct(near)} vs ${pct(early)} of the days you recorded how you were`, before = anchor === 'due' ? `in the day before ${dose.name} was due than earlier in the cycle` : `once ${dose.every - 1} days or more had passed since a confirmed dose of ${dose.name} than in the days soon after it`
    found.push({ id: t.id, set: `${dose.series}>${name}`, family: 'cycle', kind: 'pattern', blobs: ['body'], about: ['dose:' + dose.name, 'sym:' + name], due: dose.series, every: dose.every, size: Math.min(1, scale ? gap / 4 : gap), sure: Math.min(1, cycles.length / 12), when: today,
      say: `In ${cycles.length} cycles with entries to compare, ${name} was ${scale ? 'rated higher' : 'recorded more often'} ${before} (${how}).`,
      note: `${weekday} Something else that repeats with it could be why. It doesn’t show that the dose, or being due for one, changes anything.`,
      evidence: { from: cycles[0].start, to: cycles.at(-1).end, n: cycles.length, nWith: N.length, nWithout: E.length, with: near, without: early, p: t.p, tried: tests.length, scale: scale ? 'intensity, 1 to 10' : 'recorded that day or not', dates: { with: N, without: E }, coverage: `${cycles.length} of ${t.all} ${anchor === 'due' ? 'cycles' : 'confirmed doses'} had an entry on both sides. The others aren’t counted either way.`,
        denominator: scale ? 'only entries with an intensity. A day without one is unknown, not a day without it' : 'days with a check-in, a journal entry or a symptom logged. Other days are unknown and left out', cycles: cycles.map(c => ({ from: c.start, to: c.end, before: mean(c.near.map(d => d.y)), earlier: mean(c.early.map(d => d.y)), days: c.near.length + c.early.length })), differs: also,
        sameWeekday: week.size === 1, doses: { due: due.length, taken: due.filter(d => d.status === 'done').length, timed: due.filter(d => d.takenAt).length, skipped: due.filter(d => d.status === 'skipped').length, unavailable: due.filter(d => d.status === 'unavailable').length, unanswered: due.filter(d => d.status === 'unknown' && !d.withTask).length, tickedWithTask: due.filter(d => d.withTask).length }, sources: ['symptoms you recorded', anchor === 'due' ? 'the schedule you set' : 'doses you confirmed with a time'], order: 'before' } })
  }
  // The same symptom by both questions is one finding: the surer one.
  const out = found.filter(f => { const o = found.find(o => o !== f && o.set === f.set && (o.evidence.p < f.evidence.p || (o.evidence.p === f.evidence.p && o.id < f.id))); if (o) left.push({ id: f.id, why: `said by ${o.id}` }); return !o })
  return { found: out, left, tried: tests.length }
}

// Today only, and only what was recorded: a dose you said you can't take, or a
// symptom rated 5 or more on the day one was due. It never adds that one was missed.
export function doseToday(eps, { today }) {
  return slowDoses(eps).flatMap(({ name, every, list }) => {
    const d = list.find(d => d.date === today), base = { family: 'dose', kind: 'total', blobs: ['body'], about: ['dose:' + name], when: today, sure: 1 }
    if (!d) return []
    if (d.status === 'unavailable') return [{ ...base, id: `dose-today:${d.id}`, size: 0.8, today: true, say: cantTakeLine({ title: name, date: today, now: Date.parse(today + 'T12:00:00') }), evidence: { from: today, to: today, n: 1, ids: d.src, measures: 'the schedule, and what you tapped' } }]
    const s = eps.filter(e => e.kind === 'symptom' && e.date === today && e.value >= 5).sort((a, b) => b.value - a.value)[0]
    return s ? [{ ...base, id: `dose-today:${d.id}:${label(s)}`, about: ['dose:' + name, 'sym:' + s.what, 'today'], size: s.value / 10, today: true, say: `You recorded ${label(s)} today (${s.value} of 10). ${name}, scheduled every ${every} days, was due today.`, evidence: { from: today, to: today, n: 1, ids: [...s.src, ...d.src], scale: '1 to 10', measures: 'two things recorded for the same day. One day can’t show that they go together' } }] : []
  })
}
