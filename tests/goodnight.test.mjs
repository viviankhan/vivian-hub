// Goodnight (lib/goodnight.js): when it is due, what it says about the day,
// and the coin the day is given.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

process.env.TZ = 'America/Chicago'
const REPO = fileURLToPath(new URL('..', import.meta.url))
const G = await import(resolve(REPO, 'src/lib/goodnight.js'))
const M = await import(resolve(REPO, 'src/lib/mind.js'))

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const ms = (s) => Date.parse(s)
const due = (at, bedtime, seen) => G.goodnightDue({ now: ms(at), bedtime, seen })?.date ?? null

console.log('\n— when —')
eq('six minutes before bed: not yet', due('2026-12-09T22:54', '23:00'), null)
eq('five minutes before bed: now', due('2026-12-09T22:55', '23:00'), '2026-12-09')
eq('an hour after bed, still there', due('2026-12-10T00:10', '23:00'), '2026-12-09')
eq('by morning it is gone', due('2026-12-10T07:00', '23:00'), null)
eq('a bedtime after midnight closes the day before', due('2026-12-10T00:26', '00:30'), '2026-12-09')
eq('and is not due the evening before that', due('2026-12-09T23:00', '00:30'), null)
eq('said already: not again', due('2026-12-09T22:58', '23:00', (d) => d === '2026-12-09'), null)
{
  const up = G.upcomingGoodnights({ now: ms('2026-12-09T12:00'), bedtime: '23:00', days: 3 })
  eq('the queue: tonight first, five minutes early', [up.length, up[0].date, new Date(up[0].at).toTimeString().slice(0, 5)], [3, '2026-12-09', '22:55'])
  eq('a night already said is left out', G.upcomingGoodnights({ now: ms('2026-12-09T12:00'), bedtime: '23:00', days: 3, seen: (d) => d === '2026-12-09' })[0].date, '2026-12-10')
  eq('past tonight’s moment: tomorrow first', G.upcomingGoodnights({ now: ms('2026-12-09T22:56'), bedtime: '23:00', days: 2 })[0].date, '2026-12-10')
}

{
  // Chicago springs forward at 2 AM on 2026-03-08 and falls back on 2026-11-01.
  const hm = (t) => new Date(t).toTimeString().slice(0, 5)
  eq('a 3:30 AM bedtime is 3:30 by the clock on the night the clocks go forward', [hm(G.bedMsFor('2026-03-07', '03:30')), hm(G.bedMsFor('2026-10-31', '03:30')), hm(G.bedMsFor('2026-03-07', '23:00'))], ['03:30', '03:30', '23:00'])
}

console.log('\n— what it says —')
const glyphOf = (t) => (/mcat/i.test(t) ? 'glyph:book' : /gym/i.test(t) ? 'glyph:dumbbell' : null)
const task = (title, h, mins, done) => ({ title, startMs: ms(`2026-12-09T${h}:00`), endMs: ms(`2026-12-09T${h}:00`) + mins * 60000, done })
{
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, tasks: [task('MCAT practice', '07', 90, true), task('Gym', '17', 45, true)], checkins: [{ date: '2026-12-09', ts: '2026-12-09T09:00', mood: 4 }] })
  eq('everything done is said so', r.lines[0], 'You did everything you planned: MCAT practice and Gym.')
  eq('one check-in', r.lines[1], 'You took a moment to check in with yourself.')
  eq('the coin is where the time went, in gold', [r.badge.glyph, r.badge.metal, r.badge.why], ['glyph:book', 'gold', 'MCAT practice'])
  eq('other symbols to choose from', r.choices.map(c => c.glyph), ['glyph:book', 'glyph:dumbbell', 'glyph:trophy', 'glyph:moon'])
}
{
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, tasks: [task('MCAT practice', '07', 90, false), task('Gym', '17', 45, true), task('Laundry', '19', 30, false)] })
  eq('some done: only what was done is named', r.lines, ['You got Gym done.'])
  eq('and the lift names it', /Gym/.test(r.lift), true)
  eq('silver', [r.badge.glyph, r.badge.metal], ['glyph:dumbbell', 'silver'])
}
{
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, tasks: [task('MCAT practice', '07', 90, false)], checkins: [{ date: '2026-12-09', ts: '2026-12-09T15:00', mood: 2 }, { date: '2026-12-08', ts: '2026-12-08T15:00', mood: 5 }] })
  eq('a heavy day is not called a productive one', [r.lines, /low|rough/i.test(r.lift), /proud|everything you/.test(r.lift)], [['You took a moment to check in with yourself.'], true, false])
  eq('its coin is rose, with a heart', [r.badge.glyph, r.badge.metal], ['glyph:heart', 'rose'])
}
{
  const r = G.dayRecap({ date: '2026-12-09', glyphOf })
  eq('nothing recorded: says so, kindly, and still a coin', [r.lines, r.badge.glyph, r.badge.metal], [['Not much got written down today.'], 'glyph:sparkle', 'rose'])
  const up = G.dayRecap({ date: '2026-12-09', glyphOf, checkins: [{ date: '2026-12-09', ts: '2026-12-09T09:00', mood: 2 }, { date: '2026-12-09', ts: '2026-12-09T20:00', mood: 4 }] })
  eq('a mood that rose is noticed', up.lines[0], 'You kept checking in with yourself, and the day ended lighter than it began.')
}

console.log('\n— not claiming more than happened —')
{
  const now = ms('2026-12-09T22:55')
  const routine = { ...task('Bedtime routine', '23', 30, true), assumed: true }
  const early = G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [routine] })
  eq('a step the clock will tick at 11 is not finished at 10:55', [early.kind, early.lines], ['quiet', ['Not much got written down today.']])
  eq('once its time is over it counts', G.dayRecap({ date: '2026-12-09', glyphOf, now: ms('2026-12-09T23:31'), tasks: [routine] }).kind, 'allDone')
  eq('a real tick counts whenever it was made', G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [task('Bedtime routine', '23', 30, true)] }).kind, 'allDone')
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, now, openUntimed: 1, tasks: [task('Study', '17', 45, true)] })
  eq('an unticked thing with no time means the plan is not all done', [r.kind, r.lines[0]], ['mostDone', 'You got Study done.'])
}

console.log('\n— your own words, by way of ChatGPT —')
{
  const q = G.liftPrompt()
  eq('the question names every kind of day and shows the lines in use', [G.LIFT_KINDS.every(([k]) => q.includes(`[${k}]`)), q.includes(G.DEFAULT_LIFTS.quiet[0]), /tell me honestly what you think/.test(q)], [true, true, true])
  const reply = 'Honestly, these read like a greeting card.\n\nHere you go:\n\n**[someDone]**\n1. "{it} is done. Nice."\n- Good job on {it}.\n\n[quiet]\nSleep.\n[notAKind]\nnot a kind of day, so not kept\n'
  const got = G.parseLiftReply(reply)
  eq('a pasted reply: only what is under a heading, cleaned up', [got.someDone, got.quiet.length, Object.keys(got)], [['{it} is done. Nice.', 'Good job on {it}.'], 1, ['someDone', 'quiet']])
  eq('the layout it is asked for, unfilled, is not taken as lines', G.parseLiftReply(q.slice(q.lastIndexOf('[heavyDone]'))), {})
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, liftLines: got, tasks: [task('Gym', '17', 45, true), task('Laundry', '19', 30, false), task('Dishes', '20', 30, false)] })
  eq('your line is what gets said, with the task named', [r.kind, ['Gym is done. Nice.', 'Good job on Gym.'].includes(r.lift)], ['someDone', true])
  eq('a kind you gave nothing for keeps Bloom’s', G.DEFAULT_LIFTS.allDone.includes(G.dayRecap({ date: '2026-12-09', glyphOf, liftLines: got, tasks: [task('Gym', '17', 45, true)] }).lift), true)
  eq('the question then shows your lines', G.liftPrompt(got).includes('Good job on {it}.'), true)
}

console.log('\n— kept —')
{
  const m = M.normalizeMind({ rules: { bedtime: '22:15', goodnight: false }, badges: { '2026-12-09': { glyph: 'glyph:book', metal: 'gold' } } })
  eq('your bedtime and switch are kept', [m.rules.bedtime, m.rules.goodnight], ['22:15', false])
  eq('on by default at 11', [M.normalizeMind(null).rules.goodnight, M.normalizeMind(null).rules.bedtime], [true, '23:00'])
  eq('coins are history: never pruned', Object.keys(M.pruneMind(m, ms('2028-01-01T00:00')).badges), ['2026-12-09'])
  eq('a coin with no symbol is no coin', [G.normalizeBadge({ metal: 'gold' }), G.normalizeBadge({ glyph: 'glyph:sun', metal: 'tin' }).metal], [null, 'gold'])
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
