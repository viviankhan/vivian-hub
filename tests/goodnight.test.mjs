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
  eq('the synopsis: where the most time went, and nothing read into it; no list of names, and what Bloom logged from a place is not said as yours', r.lines, ['The most time went to MCAT practice, 1.5h.'])
  eq('no usual yet (fewer than 8 earlier days with ticks): the count is not held up against one', G.dayRecap({ date: '2026-12-09', glyphOf, tasks: [task('MCAT practice', '07', 90, true)], before: [3, 4, 0, 0, 5] }).lines, ['The most time went to MCAT practice, 1.5h.'])
  eq('a quote to end on, not a made-up line', [r.kind, r.lift, !!r.signals], ['allDone', '', true])
  eq('the coin: the task’s own icon, in silver, called what it is', [r.badge.glyph, r.badge.metal, r.badge.why], ['glyph:book', 'silver', 'Book'])
  eq('other symbols, each named literally', r.choices.map(c => c.why), ['Book', 'Dumbbell', 'Moon', 'Star', 'Heart', 'Sun'])
}
{
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, tasks: [task('A', '07', 30, true), task('B', '08', 30, true), task('C', '09', 30, true), task('D', '10', 30, true), task('Laundry', '19', 30, false)] })
  eq('nothing long enough to name, no usual: nothing said', r.lines, [])
  const many = (n) => G.dayRecap({ date: '2026-12-09', glyphOf, before: [2, 3, 2, 0, 2, 3, 2, 2, 2, 0], tasks: Array.from({ length: n }, (_, i) => task(String(i), '07', 30, true)) })
  eq('beside your usual, from the earlier days with ticks (days with none are unknown, not 0)', [many(4).lines, many(2).lines, many(1).lines, many(3).lines], [['4 done, more than your usual 2.'], ['2 done, about your usual.'], ['1 done, about your usual.'], ['3 done, about your usual.']])
  eq('fewer: at least two under, and under three quarters', G.dayRecap({ date: '2026-12-09', glyphOf, before: Array(8).fill(9), tasks: [task('A', '07', 30, true), task('B', '08', 30, true)] }).lines, ['2 done, fewer than your usual 9.'])
  eq('on a low day the count is not held up against the usual', G.dayRecap({ date: '2026-12-09', glyphOf, before: Array(8).fill(9), tasks: [task('A', '07', 60, true)], checkins: [{ date: '2026-12-09', ts: '2026-12-09T15:00', mood: 1 }] }).lines, ['The most time went to A, 1h.'])
  eq('sleep, and a title that is hard on you, are never where the time went', G.dayRecap({ date: '2026-12-09', glyphOf, tasks: [task('Sleep', '00', 480, true), task('Wasted morning', '09', 120, true), task('Reading', '13', 50, true)] }).lines, ['The most time went to Reading, 50m.'])
  eq('the streak: this day and the days in a row before it with everything done', [G.dayRecap({ date: '2026-12-09', glyphOf, runBefore: 2, tasks: [task('A', '07', 30, true)] }).streak, G.dayRecap({ date: '2026-12-09', glyphOf, runBefore: 2, tasks: [task('A', '07', 30, true), task('B', '08', 30, false)] }).streak], [3, 0])
  eq('no clear symbol: the moon', [r.badge.glyph, r.badge.why, r.badge.metal], ['glyph:moon', 'Moon', 'silver'])
}
{
  const low = [{ date: '2026-12-09', ts: '2026-12-09T15:00', mood: 2 }, { date: '2026-12-09', ts: '2026-12-09T20:00', mood: 1 }, { date: '2026-12-08', ts: '2026-12-08T15:00', mood: 5 }]
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, tasks: [task('MCAT practice', '07', 90, false)], checkins: low })
  eq('a low day: nothing said about it, the same coin', [r.lines, r.kind, r.lift, r.badge.metal, r.badge.glyph], [[], 'heavy', '', 'silver', 'glyph:moon'])
}
{
  const r = G.dayRecap({ date: '2026-12-09', glyphOf })
  eq('nothing recorded: no list, just the quote and a coin', [r.lines, !!r.signals, r.badge.glyph], [[], true, 'glyph:moon'])
  eq('a count with no names', [G.dayRecap({ date: '2026-12-09', loggedDone: 1 }).lines, G.dayRecap({ date: '2026-12-09', loggedDone: 4 }).lines], [['You checked off one item.'], ['You checked off 4 items.']])
  const mix = G.dayRecap({ date: '2026-12-09', glyphOf, loggedDone: 3, tasks: [task('A', '07', 30, true), task('B', '08', 30, false)] })
  eq('a log total is never used once a finished task can be named', mix.lines, [])
}

console.log('\n— not claiming more than happened —')
{
  const now = ms('2026-12-09T22:55')
  const routine = task('Bedtime routine', '23', 30, true, { assumed: true })
  const early = G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [routine] })
  eq('a step the clock will tick at 11 is not finished at 10:55', [early.kind, early.lines], ['quiet', []])
  const over = G.dayRecap({ date: '2026-12-09', glyphOf, now: ms('2026-12-09T23:31'), tasks: [routine] })
  eq('nor once its time is over: only your own ticks count', [over.kind, over.finished, over.lines], ['quiet', false, []])
  eq('a real tick counts whenever it was made', G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [task('Bedtime routine', '23', 30, true)] }).kind, 'allDone')
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, now, openUntimed: 1, tasks: [task('Study', '17', 45, true)] })
  eq('an unticked thing with no time means the plan is not all done', [r.kind, r.lines[0]], ['mostDone', 'The most time went to Study, 45m.'])
}

console.log('\n— the finished-day coin —')
{
  const now = ms('2026-12-09T22:15')
  const day = [task('Lab', '09', 240, true), task('Gym', '17', 60, true)]
  const sleep = task('Sleep', '23', 480, false), wind = task('Wind down', '22', 45, true, { assumed: true })
  const r = G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [...day, sleep] })
  eq('tonight’s sleep still ahead doesn’t stop the day being finished', [r.kind, r.finished, r.badge.full], ['allDone', true, true])
  const bed = G.dayRecap({ date: '2026-12-09', glyphOf, now, bedMs: ms('2026-12-09T23:00'), tasks: [...day, sleep, task('Read in bed', '23', 20, false)] })
  eq('nor does what starts at goodnight or after', bed.finished, true)
  const winding = G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [...day, wind, sleep] })
  eq('winding down the clock would tick, under way and not ticked by you: not finished', [winding.finished, winding.badge.full, winding.lines[0]], [false, false, 'The most time went to Lab, 4h.'])
  const miss = G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [...day, task('Laundry', '19', 30, false), sleep] })
  eq('something whose time is over and unticked: not finished', [miss.finished, miss.badge.full], [false, false])
  eq('nothing done at all is never a finished day', G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [sleep] }).finished, false)
  eq('a low mood doesn’t take the finished coin away', G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: day, checkins: [{ date: '2026-12-09', ts: '2026-12-09T15:00', mood: 1 }] }).badge.full, true)
  // The review of 2026-12-14: a full coin only when everything planned was ticked by you.
  const block = (title, h, mins, done = false) => task(title, h, mins, done, { block: true })
  const study = G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [...day, block('Study block', '21', 90)] })
  eq('a time block still under way and not ticked: not finished', [study.finished, study.badge.full], [false, false])
  eq('the same block ticked by you: finished', G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [...day, block('Study block', '21', 90, true)] }).finished, true)
  eq('a block whose time is over leaves it to the tasks inside it', G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [...day, block('Lab block', '08', 300)] }).finished, true)
  const inside = task('Pipette practice', '10', 30, true, { assumed: true })
  const guessed = G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [...day, block('Lab block', '08', 300), inside] })
  eq('a task inside a block the clock ticked is not counted as done', [guessed.finished, guessed.badge.full, guessed.lines], [false, false, ['The most time went to Lab, 4h.']])
  const later = G.dayRecap({ date: '2026-12-09', glyphOf, now, bedMs: ms('2026-12-09T23:00'), tasks: [...day, task('Laundry', '22', 30, false), sleep] })
  eq('an unticked task later this evening, before goodnight: not finished', [later.finished, later.badge.full, later.kind], [false, false, 'mostDone'])
  const running = G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [...day, task('Dishes', '22', 30, false)] })
  eq('an unticked task still running: not finished', running.finished, false)
  const allTicked = G.dayRecap({ date: '2026-12-09', glyphOf, now, bedMs: ms('2026-12-09T23:00'), tasks: [...day, task('Laundry', '22', 30, true), block('Study block', '21', 90, true), sleep] })
  eq('a day where everything planned is ticked is still finished', [allTicked.kind, allTicked.finished, allTicked.badge.full], ['allDone', true, true])

  // Opening the coin again after something was unticked (components/Mind.jsx GoodnightSheet).
  const saved = G.normalizeBadge({ glyph: 'glyph:book', metal: 'silver', full: true, why: 'Book' })
  const unticked = G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: [task('Lab', '09', 240, true), task('Gym', '17', 60, false)] })
  const reopened = G.goodnightCoin(saved, unticked)
  eq('reopened after an untick: the gold coin stays, the sentence goes', [reopened.badge.full, reopened.badge.glyph, reopened.saysDone], [true, 'glyph:book', false])
  const still = G.goodnightCoin(saved, G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: day }))
  eq('reopened with everything still ticked: both', [still.badge.full, still.saysDone], [true, true])
  const first = G.goodnightCoin(null, G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: day }))
  eq('the first time, the fresh recap decides both', [first.badge.full, first.saysDone], [true, true])
  const earned = G.goodnightCoin(G.normalizeBadge({ glyph: 'glyph:moon' }), G.dayRecap({ date: '2026-12-09', glyphOf, now, tasks: day }))
  eq('a plain coin becomes the finished-day coin once everything is ticked', [earned.badge.full, earned.saysDone], [true, true])
  eq('kept with the coin', [G.normalizeBadge({ glyph: 'glyph:sun', full: true }).full, G.normalizeBadge({ glyph: 'glyph:sun', full: 'yes' }).full, G.normalizeBadge({ glyph: 'glyph:sun' }).full], [true, false, false])
}
{
  const week = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map(d => G.coinLook(d))
  const gap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d) }
  eq('every day of a week has its own color, far from the day before', week.slice(1).every((l, i) => gap(l.hue, week[i].hue) >= 30), true)
  eq('and no two days of the week share one', new Set(week.map(l => l.hue)).size, 7)
  eq('the same day always looks the same', JSON.stringify(G.coinLook('2026-12-09')) === JSON.stringify(G.coinLook('2026-12-09')), true)
  eq('a pattern from the set', week.every(l => G.COIN_PATTERNS.includes(l.pattern)), true)
  eq('more than one pattern across a week', new Set(week.map(l => l.pattern)).size > 1, true)
  const plain = G.coinLook('2026-12-09'), full = G.coinLook('2026-12-09', { full: true })
  eq('the finished-day coin is the same day’s color, deeper', [full.hue === plain.hue, full.full, plain.full, full.vars['--m-1'] !== plain.vars['--m-1']], [true, true, false, true])
  eq('no date, no look', [G.coinLook(''), G.coinLook('Dec 9')], [null, null])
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
    eq('the typed time wins when it is earlier than the first thing', [hm2(G.sleepAskMs({ date: D, morning: [row('Lab', '2026-12-10T11:00')], wake: '07:30' })), hm2(G.sleepAskMs({ date: D, morning: [row('Lab', '2026-12-10T06:00')], wake: '07:30' }))], ['23:00', '21:30'])
    // The wake time an alarm Shortcut is handed (wakeFor / nextWake).
    const E = '2026-12-10', wk = (o) => { const w = G.wakeFor({ date: E, ...o }); return w ? [hm2(w.at), w.from] : null }
    eq('Rise and Shine on the schedule is the wake-up', wk({ morning: [row('Rise and Shine', '2026-12-10T07:30', { block: true }), row('Coffee', '2026-12-10T09:00')], readyMins: 60 }), ['07:30', 'schedule'])
    eq('no wake-up: the first thing less the minutes to get ready', wk({ morning: [row('Coffee', '2026-12-10T09:00')], readyMins: 60 }), ['08:00', 'first'])
    eq('the up-by time when it is earlier, the first thing when that is', [wk({ morning: [row('Lab', '2026-12-10T11:00')], wake: '07:30', readyMins: 60 }), wk({ morning: [row('Lab', '2026-12-10T08:00')], wake: '07:30', readyMins: 60 })], [['07:30', 'typed'], ['07:00', 'first']])
    eq('an empty morning: the up-by time, or nothing', [wk({ wake: '06:45' }), wk({})], [['06:45', 'typed'], null])
    eq('the afternoon and the night before don’t count', wk({ morning: [row('Seminar', '2026-12-10T16:00'), row('Wake up', '2026-12-10T02:00')] }), null)
    eq('goodnight follows the same wake time', hm2(G.sleepAskMs({ date: D, morning: [row('Coffee', '2026-12-10T09:00')], readyMins: 60 })), '23:30')
    const rowsOn = (d) => (d === '2026-12-10' ? [row('Rise and Shine', '2026-12-10T07:30')] : d === '2026-12-11' ? [row('Lab', '2026-12-11T09:00')] : [])
    eq('next: this morning’s while it is ahead, then tomorrow’s', [G.nextWake({ now: ms('2026-12-10T01:41'), rowsOn, readyMins: 60 })?.date, G.nextWake({ now: ms('2026-12-10T07:31'), rowsOn, readyMins: 60 })?.date, hm2(G.nextWake({ now: ms('2026-12-10T07:31'), rowsOn, readyMins: 60 })?.at)], ['2026-12-10', '2026-12-11', '08:00'])
    eq('nothing ahead: none', G.nextWake({ now: ms('2026-12-10T12:00'), rowsOn: () => [] }), null)
    eq('said the way a Shortcut reads a time', [G.alarmLabel(ms('2026-12-10T07:30')), G.alarmLabel(ms('2026-12-10T00:05')), G.alarmLabel(ms('2026-12-10T12:00'))], ['7:30 AM', '12:05 AM', '12:00 PM'])
    eq('the run link hands the time over as text', [G.shortcutRunLink('Bloom Alarm', '7:30 AM'), G.shortcutRunLink('Bloom Sleep')], ['shortcuts://run-shortcut?name=Bloom%20Alarm&input=text&text=7%3A30%20AM', 'shortcuts://run-shortcut?name=Bloom%20Sleep'])
    eq('alarm settings: kept, and the minutes kept in range', [M.normalizeMind({ rules: { alarmShortcut: ' Bloom Alarm ', readyMins: 500 } }).rules.alarmShortcut, M.normalizeMind({ rules: { readyMins: 500 } }).rules.readyMins, M.normalizeMind(null).rules.readyMins], ['Bloom Alarm', 180, 60])
    // A Sleep block at 12:10 AM held the Zzz back until 12:10 on a night before a 7:00 wake-up (Vivian, 2026-12-26).
    const late = { tonight: [row('Night routine', '2026-12-09T21:30', { block: true })], morning: [row('Sleep', '2026-12-10T00:10', { block: true }), row('Rise and Shine', '2026-12-10T07:00')] }
    const bedOf = (d) => (d === D ? G.sleepAskMs({ date: d, ...late }) : null), zzzOf = (d) => (d === D ? G.zzzFromMs({ date: d, ...late }) : null)
    const zzz = (t) => G.goodnightDue({ now: ms(t), askAt: bedOf, fromAt: zzzOf })?.date ?? null
    eq('the Zzz comes 8½ hours before you wake, and bedtime stays put', [hm2(zzzOf(D)), hm2(bedOf(D))], ['22:30', '00:10'])
    eq('it stays until three hours after bedtime', ['2026-12-09T22:29', '2026-12-09T22:30', '2026-12-09T23:05', '2026-12-10T03:09', '2026-12-10T03:10'].map(zzz), [null, D, D, D, null])
    eq('a sooner bedtime still wins, and no plan is no Zzz', [hm2(G.zzzFromMs({ date: D, tonight: [row('Sleep', '2026-12-09T21:30')], morning: late.morning.slice(1) })), G.zzzFromMs({ date: D })], ['21:30', null])
    const R = (items, more = {}) => ({ title: 'Night routine', block: true, startMs: 10, endMs: 90, items, ...more }), yes = { done: true }, no = { missed: true }, open = {}
    eq('night routine done: all ticked, or answered with one done, or ticked itself', [[R([yes, yes])], [R([yes, no])], [R([], yes)], [R([yes, open])], [R([no, no])], [R([])], [R([yes], no)], []].map(G.eveningDone), [true, true, true, false, false, false, false, false])
    const T = (title, at, more = {}) => ({ title, startMs: at, endMs: at + 5, ...more })
    eq('the last task of the day done, though one before it is open', [G.eveningDone([T('Laundry', 1), T('Read', 100, yes)]), G.eveningDone([T('Laundry', 1, yes), T('Read', 100)])], [true, false])
    eq('one you didn’t get to is passed over, and Sleep isn’t the last task', [G.eveningDone([T('Laundry', 1, yes), T('Read', 100, no), T('Sleep', 200, { block: true })]), G.eveningDone([T('Laundry', 1), T('Read', 100, no)])], [true, false])
    eq('the routine is enough with something still after it', G.eveningDone([R([yes]), T('Read', 100)]), true)
    const did = (t, seen) => G.goodnightDue({ now: ms(t), askAt: bedOf, fromAt: zzzOf, ready: (d) => d === D, wakeOn: () => ms('2026-12-10T07:00'), seen })?.date ?? null
    eq('then the Zzz is there from two hours sooner, and until you wake', ['2026-12-09T20:29', '2026-12-09T20:30', '2026-12-10T04:30', '2026-12-10T07:00'].map(t => did(t)), [null, D, D, null])
    eq('not once goodnight is said', did('2026-12-09T23:00', () => true), null)
    eq('with no bedtime at all, from 8 PM', ['2026-12-09T19:59', '2026-12-09T21:00'].map(t => G.goodnightDue({ now: ms(t), askAt: () => null, ready: (d) => d === D })?.date ?? null), [null, D])
    const askAt = (d) => (d === '2026-12-09' ? ms('2026-12-09T22:30') : null)
    eq('due from then, for that night only', [G.goodnightDue({ now: ms('2026-12-09T22:29'), askAt }), G.goodnightDue({ now: ms('2026-12-10T00:25'), askAt })?.date, G.upcomingGoodnights({ now: ms('2026-12-09T12:00'), askAt }).map(g => g.date)], [null, '2026-12-09', ['2026-12-09']])
  }
  eq('a Shortcut’s name is kept, trimmed', M.normalizeMind({ rules: { sleepShortcut: '  Bloom Sleep ' } }).rules.sleepShortcut, 'Bloom Sleep')
  eq('no waking time until you pick one, and nothing is due without it', [M.normalizeMind(null).rules.goodnight, M.normalizeMind(null).rules.wakeTime, G.goodnightDue({ now: ms('2026-12-09T22:58'), bedtime: '' }), G.upcomingGoodnights({ now: ms('2026-12-09T12:00'), bedtime: '' })], [true, '', null, []])
  eq('coins are history: never pruned', Object.keys(M.pruneMind(m, ms('2028-01-01T00:00')).badges), ['2026-12-09'])
  eq('a coin with no symbol is no coin', [G.normalizeBadge({ metal: 'gold' }), G.normalizeBadge({ glyph: 'glyph:sun', metal: 'tin' }).metal], [null, 'silver'])
}

console.log('\n— sleep mode —')
{
  const said = { 'asleep:2026-12-09': ms('2026-12-09T23:00') }, wakeOn = (d) => (d === '2026-12-10' ? ms('2026-12-10T07:26') : null)
  const at = (t, x = {}) => G.asleepNow({ now: ms(t), answered: said, wakeOn, ...x })?.date ?? null
  eq('from goodnight, past midnight, until you wake', [at('2026-12-09T23:01'), at('2026-12-10T03:00'), at('2026-12-10T07:25'), at('2026-12-10T07:26')], ['2026-12-09', '2026-12-09', '2026-12-09', null])
  eq('not on a night that was only waved off', at('2026-12-10T01:00', { answered: { 'goodnight:2026-12-09': ms('2026-12-09T23:00') } }), null)
  eq('leaving it ends it for the night; goodnight again starts it again', [at('2026-12-10T03:00', { answered: { ...said, 'awake:2026-12-09': ms('2026-12-10T02:00') } }), at('2026-12-10T03:00', { answered: { 'asleep:2026-12-09': ms('2026-12-10T02:30'), 'awake:2026-12-09': ms('2026-12-10T02:00') } })], [null, '2026-12-09'])
  eq('good morning opened early: up', at('2026-12-10T06:30', { mornings: { '2026-12-10': { at: ms('2026-12-10T06:20') } } }), null)
  eq('no waking time: 8½ hours', [at('2026-12-10T07:29', { wakeOn: () => null }), at('2026-12-10T07:30', { wakeOn: () => null })], ['2026-12-09', null])
  const morn = (t, x = {}) => G.morningReady({ now: ms(t), answered: said, wakeOn, ...x })
  eq('the campfire turns into good morning from the waking time until 3 PM', [morn('2026-12-10T03:00'), morn('2026-12-10T07:25'), morn('2026-12-10T07:26'), morn('2026-12-10T12:40'), morn('2026-12-10T15:01')], [null, null, '2026-12-10', '2026-12-10', null])
  eq('also when the fire was left in the night, but only once, and not without a night there', [morn('2026-12-10T08:00', { answered: { ...said, 'awake:2026-12-09': ms('2026-12-10T02:00') } }), morn('2026-12-10T08:00', { mornings: { '2026-12-10': { at: 1 } } }), morn('2026-12-10T08:00', { answered: {} })], ['2026-12-10', null, null])
  eq('up at two: morning until four', [morn('2026-12-10T15:30', { answered: { 'asleep:2026-12-09': ms('2026-12-10T04:00') }, wakeOn: () => ms('2026-12-10T14:00') }), morn('2026-12-10T16:01', { answered: { 'asleep:2026-12-09': ms('2026-12-10T04:00') }, wakeOn: () => ms('2026-12-10T14:00') })], ['2026-12-10', null])
  const fire = (t, x = {}) => G.campOpen({ now: ms(t), askAt: (d) => ms(`${d}T22:56`), wakeOn: () => null, ...x, ...(x.wakeOn ? {} : { wakeOn }) })?.date ?? null
  eq('the campfire: from bedtime until you wake, said goodnight or not, and never by day', [fire('2026-12-09T22:55'), fire('2026-12-09T22:56'), fire('2026-12-10T03:00'), fire('2026-12-10T07:25'), fire('2026-12-10T07:26'), fire('2026-12-10T14:00')], [null, '2026-12-09', '2026-12-09', '2026-12-09', null, null])
  eq('still there after leaving sleep mode; gone once good morning is opened', [fire('2026-12-10T03:00', { answered: { ...said, 'awake:2026-12-09': ms('2026-12-10T02:00') } }), fire('2026-12-10T06:30', { mornings: { '2026-12-10': { at: ms('2026-12-10T06:20') } } })], ['2026-12-09', null])
  eq('no bedtime known and no goodnight: not there', fire('2026-12-10T01:00', { askAt: () => null }), null)
  eq('a late first thing doesn’t hold it past 12 hours', at('2026-12-10T11:00', { wakeOn: () => ms('2026-12-10T13:00') }), null)
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
