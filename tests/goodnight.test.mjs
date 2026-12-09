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
const glyphOf = (t) => (/gym/i.test(t) ? 'glyph:dumbbell' : null)
const task = (title, h, mins, done, extra = {}) => ({ title, startMs: ms(`2026-12-09T${h}:00`), endMs: ms(`2026-12-09T${h}:00`) + mins * 60000, done, ...extra })
const PEACE = 'I hope the rest of your evening is peaceful.'
{
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, tasks: [task('MCAT practice', '07', 90, true, { icon: 'glyph:book' }), task('Gym', '17', 45, true)], checkins: [{ date: '2026-12-09', ts: '2026-12-09T09:00', mood: 4 }], activities: ['Dinner out'] })
  eq('what was finished, logged and checked in, and nothing read into it', r.lines, ['You finished MCAT practice and Gym.', 'You logged Dinner out.', 'You checked in once.'])
  eq('a quote to end on, not a made-up line', [r.kind, r.lift, !!r.signals], ['allDone', '', true])
  eq('the coin: the task’s own icon, in silver, called what it is', [r.badge.glyph, r.badge.metal, r.badge.why], ['glyph:book', 'silver', 'Book'])
  eq('other symbols, each named literally', r.choices.map(c => c.why), ['Book', 'Dumbbell', 'Moon', 'Star', 'Heart', 'Sun'])
}
{
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, tasks: [task('A', '07', 30, true), task('B', '08', 30, true), task('C', '09', 30, true), task('D', '10', 30, true), task('Laundry', '19', 30, false)] })
  eq('more than two: two names and how many more', r.lines, ['You finished A, B and 2 more.'])
  eq('no clear symbol: the moon', [r.badge.glyph, r.badge.why, r.badge.metal], ['glyph:moon', 'Moon', 'silver'])
}
{
  const low = [{ date: '2026-12-09', ts: '2026-12-09T15:00', mood: 2 }, { date: '2026-12-09', ts: '2026-12-09T20:00', mood: 1 }, { date: '2026-12-08', ts: '2026-12-08T15:00', mood: 5 }]
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, tasks: [task('MCAT practice', '07', 90, false)], checkins: low })
  eq('a low day: the same plain count of check-ins, the same coin', [r.lines, r.kind, r.lift, r.badge.metal, r.badge.glyph], [['You checked in 2 times.'], 'heavy', '', 'silver', 'glyph:moon'])
}
{
  const r = G.dayRecap({ date: '2026-12-09', glyphOf })
  eq('nothing recorded: no list, just the quote and a coin', [r.lines, !!r.signals, r.badge.glyph], [[], true, 'glyph:moon'])
  eq('a count with no names', [G.dayRecap({ date: '2026-12-09', loggedDone: 1 }).lines, G.dayRecap({ date: '2026-12-09', loggedDone: 4 }).lines], [['You checked off one item.'], ['You checked off 4 items.']])
  const mix = G.dayRecap({ date: '2026-12-09', glyphOf, loggedDone: 3, tasks: [task('A', '07', 30, true), task('B', '08', 30, false)] })
  eq('a log total is never put beside names it might not cover', mix.lines, ['You finished A.'])
}

console.log('\n— not claiming more than happened —')
{
  const now = ms('2026-12-09T22:55')
  const routine = task('Bedtime routine', '23', 30, true, { assumed: true })
  const early = G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [routine] })
  eq('a step the clock will tick at 11 is not finished at 10:55', [early.kind, early.lines], ['quiet', []])
  eq('once its time is over it counts', G.dayRecap({ date: '2026-12-09', glyphOf, now: ms('2026-12-09T23:31'), tasks: [routine] }).kind, 'allDone')
  eq('a real tick counts whenever it was made', G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [task('Bedtime routine', '23', 30, true)] }).kind, 'allDone')
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, now, openUntimed: 1, tasks: [task('Study', '17', 45, true)] })
  eq('an unticked thing with no time means the plan is not all done', [r.kind, r.lines[0]], ['mostDone', 'You finished Study.'])
}

console.log('\n— your own words, by way of ChatGPT —')
{
  const q = G.liftPrompt()
  eq('the question names every kind of day and shows the line in use', [G.LIFT_KINDS.every(([k]) => q.includes(`[${k}]`)), q.includes(PEACE), /tell me honestly what you think/.test(q)], [true, true, true])
  const reply = 'Honestly, these read like a greeting card.\n\nHere you go:\n\n**[someDone]**\n1. "{it} is done. Nice."\n- Good job on {it}.\n\n[quiet]\nSleep.\n[notAKind]\nnot a kind of day, so not kept\n'
  const got = G.parseLiftReply(reply)
  eq('a pasted reply: only what is under a heading, cleaned up', [got.someDone, got.quiet.length, Object.keys(got)], [['{it} is done. Nice.', 'Good job on {it}.'], 1, ['someDone', 'quiet']])
  eq('the layout it is asked for, unfilled, is not taken as lines', G.parseLiftReply(q.slice(q.lastIndexOf('[heavyDone]'))), {})
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, liftLines: got, tasks: [task('Gym', '17', 45, true), task('Laundry', '19', 30, false), task('Dishes', '20', 30, false)] })
  eq('your line is what gets said, with the task named', [r.kind, ['Gym is done. Nice.', 'Good job on Gym.'].includes(r.lift)], ['someDone', true])
  eq('a kind you gave nothing for gets the quote', !!G.dayRecap({ date: '2026-12-09', glyphOf, liftLines: got, tasks: [task('Gym', '17', 45, true)] }).signals, true)
  eq('the question then shows your lines', G.liftPrompt(got).includes('Good job on {it}.'), true)
}

console.log('\n— kept —')
{
  const m = M.normalizeMind({ rules: { wakeTime: '06:45', goodnight: false }, badges: { '2026-12-09': { glyph: 'glyph:book', metal: 'gold' } } })
  eq('your waking time and switch are kept', [m.rules.wakeTime, m.rules.goodnight], ['06:45', false])
  eq('Bloom asks 8½ hours before you wake', [G.sleepClock('07:30'), G.sleepClock('06:45'), G.sleepClock('12:00'), G.sleepClock(''), G.sleepClock('25:00')], ['23:00', '22:15', '03:30', '', ''])
  eq('on the minute, not five minutes ahead of it', [G.goodnightDue({ now: ms('2026-12-09T22:59'), bedtime: G.sleepClock('07:30'), lead: 0 }), G.goodnightDue({ now: ms('2026-12-09T23:00'), bedtime: G.sleepClock('07:30'), lead: 0 })?.date, new Date(G.upcomingGoodnights({ now: ms('2026-12-09T12:00'), bedtime: G.sleepClock('07:30'), lead: 0, days: 1 })[0].at).toTimeString().slice(0, 5)], [null, '2026-12-09', '23:00'])
  {
    const hm2 = (t) => (t == null ? null : new Date(t).toTimeString().slice(0, 5))
    const row = (title, at, more = {}) => ({ title, startMs: ms(at), ...more }), D = '2026-12-09'
    eq('a sleep period tonight: asked when it starts', hm2(G.sleepAskMs({ date: D, tonight: [row('Sleep', '2026-12-09T23:15', { block: true })], morning: [row('Lab', '2026-12-10T07:00')], wake: '06:00' })), '23:15')
    eq('by its category too, and after midnight', hm2(G.sleepAskMs({ date: D, morning: [row('Wind down', '2026-12-10T00:30', { cat: 'sleep' })] })), '00:30')
    eq('a wake-up on the schedule: 8½ hours before it, whatever is typed', hm2(G.sleepAskMs({ date: D, morning: [row('Wake up', '2026-12-10T07:00'), row('Run', '2026-12-10T06:00')], wake: '05:00' })), '22:30')
    eq('no wake-up: the first timed thing of the morning', hm2(G.sleepAskMs({ date: D, morning: [row('Lab', '2026-12-10T07:00')] })), '22:30')
    eq('an empty morning and no time typed: Bloom doesn’t ask', G.sleepAskMs({ date: D }), null)
    eq('an empty morning uses the time typed', hm2(G.sleepAskMs({ date: D, wake: '07:30' })), '23:00')
    eq('a title that only mentions bed or sleep is not a sleep period', hm2(G.sleepAskMs({ date: D, tonight: [row('Buy a bed', '2026-12-09T18:30'), row('Sleep lecture', '2026-12-09T19:00')], morning: [row('Alarm', '2026-12-10T07:00')] })), '22:30')
    eq('the typed time wins when it is earlier than the first thing', [hm2(G.sleepAskMs({ date: D, morning: [row('Lab', '2026-12-10T11:00')], wake: '07:30' })), hm2(G.sleepAskMs({ date: D, morning: [row('Lab', '2026-12-10T06:00')], wake: '07:30' }))], ['23:00', '21:30'])
    const askAt = (d) => (d === '2026-12-09' ? ms('2026-12-09T22:30') : null)
    eq('due from then, for that night only', [G.goodnightDue({ now: ms('2026-12-09T22:29'), askAt }), G.goodnightDue({ now: ms('2026-12-10T00:25'), askAt })?.date, G.upcomingGoodnights({ now: ms('2026-12-09T12:00'), askAt }).map(g => g.date)], [null, '2026-12-09', ['2026-12-09']])
  }
  eq('a Shortcut’s name is kept, trimmed', M.normalizeMind({ rules: { sleepShortcut: '  Bloom Sleep ' } }).rules.sleepShortcut, 'Bloom Sleep')
  eq('no waking time until you pick one, and nothing is due without it', [M.normalizeMind(null).rules.goodnight, M.normalizeMind(null).rules.wakeTime, G.goodnightDue({ now: ms('2026-12-09T22:58'), bedtime: '' }), G.upcomingGoodnights({ now: ms('2026-12-09T12:00'), bedtime: '' })], [true, '', null, []])
  eq('coins are history: never pruned', Object.keys(M.pruneMind(m, ms('2028-01-01T00:00')).badges), ['2026-12-09'])
  eq('a coin with no symbol is no coin', [G.normalizeBadge({ metal: 'gold' }), G.normalizeBadge({ glyph: 'glyph:sun', metal: 'tin' }).metal], [null, 'silver'])
}

console.log('\n— the day strip —')
{
  const ci = (t, extra = {}) => ({ id: t, date: '2026-12-09', ts: new Date(ms(`2026-12-09T${t}`)).toISOString(), ...extra })
  const now = ms('2026-12-09T22:00')
  // Four check-ins within three minutes would sit on top of each other: one cloud, counted.
  const close = G.dayState({ date: '2026-12-09', now, checkins: ['21:00', '21:01', '21:02', '21:03'].map(t => ci(t, { mood: 3 })) })
  eq('check-ins minutes apart share one cloud', close.groups.map(g => g.items.length), [4])
  // Spread across the day, each keeps its own.
  const apart = G.dayState({ date: '2026-12-09', now, checkins: ['08:00', '12:00', '16:00', '20:00'].map(t => ci(t, { mood: 3 })) })
  eq('check-ins hours apart each get a cloud', apart.groups.map(g => g.items.length), [1, 1, 1, 1])
  // More than four, spread out: still at most four places, none closer than the gap.
  const many = G.dayState({ date: '2026-12-09', now, checkins: ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'].map(t => ci(t, { mood: 3 })) })
  const gaps = many.groups.slice(1).map((g, i) => g.ms - many.groups[i].ms)
  eq('at most four clouds, none overlapping', [many.groups.length <= G.STRIP_CLOUDS, gaps.every(g => g >= G.STRIP_CLOUD_GAP * (many.endMs - many.startMs))], [true, true])
  eq('every check-in is in a cloud', many.groups.reduce((n, g) => n + g.items.length, 0), 7)
  // `health` is how healthy the mood felt, not the body: never said back as a body score.
  const h = G.dayState({ date: '2026-12-09', now, checkins: [ci('15:00', { health: 4 })] })
  eq('a check-in with only how-healthy is a check-in, not a body rating', h.lines, ['You checked in at 3:00 PM.'])
}

console.log('\n— statuses and names, from ChatGPT (thread #14) —')
{
  const now = ms('2026-12-09T22:00')
  const fx = [{ id: 'fx-fatigue', name: 'Fatigued', kind: 'physical' }, { id: 'x-tired', name: 'Running on fumes', kind: 'physical' }]
  // An early closed span and a later open one of the same status: the time is the open one's start.
  const st = G.dayState({ date: '2026-12-09', now, effects: fx, episodes: [
    { id: 'a', effectId: 'fx-fatigue', start: new Date(ms('2026-12-09T01:30')).toISOString(), end: new Date(ms('2026-12-09T02:00')).toISOString() },
    { id: 'b', effectId: 'fx-fatigue', start: new Date(ms('2026-12-09T14:00')).toISOString(), end: null } ] })
  eq('active since the start of the span that is open, not the first one', st.lines, ['Fatigue has been marked active since 2:00 PM.'])
  // Begun the day before: no time, because the recap only sees it from the day's edge.
  const clip = G.dayState({ date: '2026-12-09', now, effects: fx, episodes: [{ id: 'c', effectId: 'fx-fatigue', start: new Date(ms('2026-12-08T20:00')).toISOString(), end: null }] })
  eq('begun before the day: still marked active, no time', clip.lines, ['Fatigue is still marked active.'])
  const custom = G.dayState({ date: '2026-12-09', now, effects: fx, episodes: [{ id: 'd', effectId: 'x-tired', start: new Date(ms('2026-12-09T09:00')).toISOString(), end: new Date(ms('2026-12-09T10:30')).toISOString() }] })
  eq('a custom name with no noun form', custom.lines, ['Running on fumes · 1h 30m logged'])
  eq('nothing logged', G.dayState({ date: '2026-12-09', now }).lines, ['No mood or body entries today.'])
  eq('a busy night names one', G.namedDone(['A long study block', 'Bloom dev', 'Gym', 'Lunch']), { names: ['A long study block'], more: 3 })
  eq('a quieter day names two when the second is short', G.namedDone(['Lab meeting', 'Gym']), { names: ['Lab meeting', 'Gym'], more: 0 })
  eq('but one when the second is long', G.namedDone(['Gym', 'IMM 5100: Chapter 14: Allergic Diseases']), { names: ['Gym'], more: 1 })
}
{
  // The clocks go back on 2026-11-01 in Chicago: the labels still sit at 8 AM, 1 PM, 6 PM and 12:30 AM by the wall clock.
  const a = G.stripAnchors(ms('2026-11-01T07:00'), ms('2026-11-02T01:00'))
  eq('time labels on a clock-change day', a.map(([l, t]) => [l, new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })]),
    [['Morning', '8:00 AM'], ['Afternoon', '1:00 PM'], ['Evening', '6:00 PM'], ['After midnight', '12:30 AM']])
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
