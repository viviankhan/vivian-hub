// From records to sentences: what gets said, on what numbers, and what doesn't.
// Everything here is made up. `node tests/evidence.test.mjs --show` prints it all.
import { month, sparse, key, at, TODAY, GOALS, rng } from './evidenceMonth.mjs'
import { findings, rank } from '../src/lib/evidence/findings.js'
import { episodes } from '../src/lib/evidence/episodes.js'
import { sortOut } from '../src/lib/evidence/purpose.js'
import { matched, shuffled, judge, stepUp, foundOnDays, perDay, CHECK } from '../src/lib/evidence/checks.js'
import { firstDay } from '../src/lib/evidence/patterns.js'
import { isMove } from '../src/lib/evidence/move.js'
import { changes } from '../src/lib/evidence/moments.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)) } }
const one = (r, id) => r.all.find(f => f.id === id), says = (r) => r.all.map(f => f.say).join('\n'), why = (r, id) => r.left.find(l => l.id === id)?.why
const bare = (o = {}) => ({ missing: 'no', today: TODAY, now: at(TODAY, 12), goals: GOALS, ...o, data: { commitments: [], recurring: [], completions: {}, dayNotes: {}, medIds: {}, exceptions: {}, checkins: [], effects: [], ...o.data } })
const c = (id, text, back, done = true, more = {}) => ({ id, text, date: key(back), done, ...more })
const sorted = (o) => sortOut(episodes(o), o), task = (l, id) => l.find(e => e.id === id)

const input = month(), before = JSON.stringify(input), t0 = performance.now(), real = findings(input), took = performance.now() - t0
if (process.argv.includes('--show')) {
  for (const [name, o] of [['thin records, with real effects', sparse()], ['thin records, no real effects', sparse({ plant: false, mood: 'drift' })], ['a full record, with real effects', month()], ['exercise and mood turned round in the last two weeks', month({ turn: true })]]) {
    const r = findings(o)
    console.log(`\n# ${name}: ${r.tried} of ${r.possible} comparisons had enough days`)
    for (const b of ['body', 'mind', 'goals', 'across']) for (const f of r[b]) { const e = f.evidence; console.log(`${b}: ${f.say}\n    ${e.from} to ${e.to}, n=${e.n}${e.den ? `, ${e.num}/${e.den}` : ''}${e.nWithout ? `, ${e.nWith ?? e.n} days against ${e.nWithout}` : ''}${e.p ? `, p=${e.p.toFixed(4)}` : ''}${e.foundOn ? `; first found ${e.foundOn.from} to ${e.foundOn.to}, ${e.foundOn.nWith} against ${e.foundOn.nWithout}, p=${e.foundOn.p.toFixed(4)}` : ''}`) }
    const by = {}; for (const l of r.left) (by[l.why] ||= []).push(l.id + (l.what ? ` (${l.what})` : ''))
    for (const [k, v] of Object.entries(by)) console.log(`not said, ${k}: ${v.length}. ${v.slice(0, 5).join('; ')}`)
  }
}

// ── What it says of a month with real effects in it ───────────
ok('a song before higher ratings', one(real, 'play:the quiet tides — lantern>mood:before')?.say === 'With “Lantern” by The Quiet Tides played in the 2 hours before, your mood was good on average, compared with okay after other music.', says(real))
ok('two parts of life at once, where neither does it alone', /^After nights with under 6h of phone inactivity and days with over 6h 45m at Tern Station, your physical health rating averaged lower: okay, compared with between okay and good\.$/.test(one(real, 'sleep+work>body:0')?.say) && !one(real, 'sleep>body:0'), one(real, 'sleep+work>body:0')?.say)
{
  const f = one(real, 'sleep+work>follow:0'), e = f?.evidence
  ok('a share of plans has its tasks and its days behind it', /you checked off fewer planned tasks: 47% vs 81%/.test(f?.say) && Math.round(e.tasks.with[0] / e.tasks.with[1] * 100) === 47 && /Each day counted once/.test(e.how), f?.say)
  ok('with its days, its counts, and where it was first found, kept apart', e && e.dates.with.length === e.nWith && e.dates.without.length === e.nWithout && e.foundOn.to < e.from && e.to === key(1), e)
  ok('it says it can’t show a cause', /doesn’t show that one caused the other/.test(f?.note))
}
ok('each part of life has something of its own', real.body.length && real.mind.length && real.goals.length && real.across.length)
ok('nothing about the same things twice', new Set(real.all.map(f => f.kind + [...f.about].sort())).size === real.all.length)
ok('a list says what it left out and why', real.left.length > 50 && real.left.every(l => l.id && l.why))
ok('the records aren’t touched', JSON.stringify(input) === before)
ok('the same records give the same answer', JSON.stringify(findings(month()).all) === JSON.stringify(real.all))
ok('17 weeks take well under 2 seconds', took < 2000, `${Math.round(took)} ms`)
ok('no scores, no praise, no advice, no “things”', !/productiv|score|great|proud|should|try |thing/i.test(says(real)))

// ── What it doesn't ───────────────────────────────────────────
{
  let any = 0; for (let i = 1; i <= 20; i++) any += findings(month({ plant: false, seed: 900 + i * 61 })).all.some(f => f.kind === 'pattern')
  ok('20 histories with nothing real in them: no more than 1 has a pattern', any <= 1, `${any}`)
}
// ── Thin records: the main case ───────────────────────────────
{
  const n = (o, from = 1, count = 20) => { let any = 0; const ids = {}; for (let i = from; i < from + count; i++) { const p = findings(sparse({ seed: i, ...o })).all.filter(f => f.kind === 'pattern'); any += !!p.length; for (const f of p) ids[f.id] = (ids[f.id] || 0) + 1 } return { any, ids } }
  const s = sparse(), rated = new Set(s.data.checkins.map(c => key(0) && new Date(c.ts).toDateString())).size, ticked = new Set(Object.keys(s.data.completions).filter(k => k.endsWith('_z')).map(k => k.slice(0, 10))).size
  ok('they really are thin: 54 rated days, about 3 ratings on each, and gaps', rated >= 45 && rated <= 54 && s.data.checkins.length / rated > 2.2 && ticked < 95, [rated, s.data.checkins.length, ticked])
  const p = n({}), d = n({ mood: 'drift' }); ok('real effects are still found: exercise before a better rating in 4 of 10 or more, early against late in 8 of 10', p.ids['moved>mood:change'] >= 8 && p.ids['clock>follow'] >= 16 && d.ids['moved>mood:change'] >= 8, [p, d])
  for (const [name, o] of [['nothing real', {}], ['moods that wander', { mood: 'drift' }], ['and what you do in runs of a week', { mood: 'drift', streaks: true }], ['climbing because the mood was low', { mood: 'drift', low: true }], ['ratings missing on work days and bad days', { mood: 'drift', streaks: true, away: true }], ['work days that move to other weekdays', { mood: 'drift', streaks: true, mixed: true }]]) {
    const r = n({ plant: false, ...o }); ok(`20 thin histories, ${name}: no more than 1 has a pattern`, r.any <= 1, r)
  }
  const f = Array.from({ length: 10 }, (_, i) => findings(sparse({ seed: i + 1 }))).map(r => one(r, 'moved>mood:change')).find(Boolean)
  ok('a change within the day is said with its days on both sides', /^Your mood rating rose( a little)? on average when you’d ticked exercise since the one before it that day \(\d+ days\), and (stayed about the same|(rose|fell)( a little)?) when you hadn’t \(\d+ days\)\.$/.test(f?.say) && f.evidence.times.with >= f.evidence.nWith && /A low rating mostly rises by itself/.test(f.evidence.compared), f?.say)
  const all = findings(sparse()); ok('no week’s average rating is called a change', !all.all.some(x => /^week:(mood|body|energy)$/.test(x.id)))
}
{
  const r = findings(month({ turn: true }))
  ok('turned round lately: not said as so', !one(r, 'moved>mood:0') && one(real, 'moved>mood:0') && /didn’t hold|other way|luck/.test(why(r, 'moved>mood:0')), why(r, 'moved>mood:0'))
  const e = findings(bare()); ok('no records: nothing, and no error', e.all.length === 0)
  const s = findings(bare({ data: { checkins: [1, 4, 9].map(i => ({ ts: new Date(at(key(i), 20)).toISOString(), mood: 2 })) } })); ok('a few records: nothing', s.all.length === 0, says(s))
}
{
  // Exercise only on days off, moods better on days off, and more days off lately.
  const r = rng(9), checkins = [], timeLogs = [], placeStops = []
  for (let i = 118; i > 0; i--) { const k = key(i), dow = new Date(k + 'T12:00:00').getDay(), work = dow > 0 && dow < 6 && r() < (i > 45 ? 0.95 : 0.5), gym = r() < (work ? 0.12 : 0.85)
    placeStops.push({ name: work ? 'Tern Station' : 'Home', start: at(k, 9), end: at(k, 18) }); timeLogs.push({ id: 't' + i, date: k, mins: 30, title: gym ? 'Climbing' : 'Tidy up' }); checkins.push({ ts: new Date(at(k, 21)).toISOString(), mood: 3, moodFine: (work ? 2.6 : 4) + (r() - .5) }) }
  const f = findings(bare({ timeLogs, placeStops, workPlace: 'Tern Station', data: { checkins } }))
  ok('what days off explain isn’t put down to exercise', !f.all.some(x => x.id.includes('moved')), says(f))
}
// ── The checks, alone ─────────────────────────────────────────
{
  const ps = [['a', 1, 5], ['a', 0, 4], ['b', 1, 2], ['b', 0, 1], ['c', 1, 5]].map(([kind, x, y], i) => ({ kind, x, y, date: `d${i}` })), m = matched(ps)
  ok('a day with nothing like it to compare with isn’t used', m.nWith === 2 && m.nWithout === 2 && m.gap === 1)
  ok('no comparable days, no result', shuffled(matched(ps.slice(4))) === 1)
  ok('the bar rises with the number tried', stepUp([{ p: .02 }], .1).size === 1 && stepUp([{ p: .02 }, ...Array(20).fill(0).map(() => ({ p: .9 }))], .1).size === 0)
  const pairs = (gap) => (from, to) => Array.from({ length: 80 }, (_, i) => ({ date: key(80 - i), x: i % 2, y: 3 + (i % 2) * gap(80 - i) + ((i * 7) % 5) / 10, kind: String(i >> 4) })).filter(p => p.date >= from && p.date <= to)
  const w = { from: key(80), to: key(1), recentFrom: key(14) }, j = (gap) => { const r = judge([{ id: 'q', min: .4, pairs: pairs(gap) }], w); return r.kept.length ? 'kept' : r.dropped[0].why }
  ok('found, and still so later', j(() => 1) === 'kept'); ok('found, but gone later', j(i => (i > 30 ? 1 : 0)) === 'didn’t hold on later days')
  ok('found and held, but the other way in the last two weeks', j(i => (i > 30 ? 1 : i > 14 ? 3 : -0.4)) === 'the last two weeks went the other way', j(i => (i > 30 ? 1 : i > 14 ? 3 : -0.4)))
  ok('and that one is kept as history', judge([{ id: 'q', min: .4, pairs: pairs(i => (i > 30 ? 1 : i > 14 ? 3 : -0.4)) }], w).past.length === 1)
  const some = (f) => judge([{ id: 'q', min: .4, pairs: (a, b) => pairs(() => 1)(a, b).filter(f) }], w); ok('nothing recorded lately is not a contradiction', some(p => p.date < key(14)).kept.length === 1)
  ok('ten ratings on one day are one day', perDay(Array.from({ length: 10 }, (_, i) => ({ date: 'd', x: 1, kind: 'a', y: i }))).length === 1 && perDay([{ date: 'd', x: 1, kind: 'a', y: 1 }, { date: 'd', x: 1, kind: 'a', y: 2 }])[0].y === 1.5)
  ok('the days for finding go up by a quarter at a time, and never pass two thirds', new Set(Array.from({ length: 96 }, (_, i) => foundOnDays(i + 25))).size <= 9 && Array.from({ length: 96 }, (_, i) => i + 25).every(i => foundOnDays(i) <= i * CHECK.first) && foundOnDays(24) === 0)
  ok('the first day looked at moves every 4 weeks', new Set(Array.from({ length: 84 }, (_, i) => firstDay(key(i)))).size <= 4)
  const l = findings(sparse({ low: true, plant: false, mood: 'drift' })); ok('“felt low, then climbed” isn’t said as climbing going with low moods', !l.all.some(f => f.id.startsWith('moved>mood')))
  ok('exercise is exercise', isMove('Run 5k') && isMove('Morning run') && isMove('Run with Ann') && !isMove('Run plate 3') && !isMove('Rerun samples') && isMove('Climbing'))
}
// ── Episodes: one of each thing, and nothing made up ──────────
{
  const o = bare({ log: [{ id: 'l1', date: key(1), label: '2:00 PM — Count plates', storageKey: 'a', ts: new Date(at(key(1), 15)).toISOString() }, { id: 'l2', date: key(1), label: 'Gone since', storageKey: 'zz', ts: new Date(at(key(1), 15)).toISOString() }],
    timeLogs: [{ id: 'tl', date: key(1), mins: 40, title: 'count plates' }], stepTimes: { runs: [{ task: 'b', step: 's1', ms: 600000, day: key(1) }, { task: 'b', step: 's1a', parent: 's1', ms: 300000, day: key(1) }] },
    sessions: [{ app: 'Birdle', s: at(key(1), 9), e: at(key(1), 9, 10) }, { app: 'Birdle', s: at(key(1), 9, 11), e: at(key(1), 9, 20) }],
    data: { commitments: [c('a', 'Count plates', 1, true, { subtasks: [{ id: 'x', text: 'Label', done: true }, { id: 'y', text: 'Rinse', done: true }] }), c('b', 'Aims page', 1, true), c('blk', 'Work', 1, true, { block: true }), c('n', 'Skipped one', 1, false)], recurring: [{ id: 'r', label: '8:00 AM — Stretch', freq: 'daily', startDate: key(2), routine: 'morning' }], dayNotes: { [`${key(1)}_n`]: { notDone: true } },
      checkins: [], foodLog: [{ id: 'f', food: 'Coffee', eatenAt: at(key(1), 8) }] } })
  const e = episodes(o), tasks = e.filter(x => x.kind === 'task' && x.date === key(1))
  ok('a tick, its log line and logged time are one task', tasks.filter(x => /count plates/i.test(x.what)).length === 1 && task(e, 'a').actual.mins === 40 && task(e, 'a').src.join() === 'a,l1,tl')
  ok('steps sit under their task and aren’t tasks', e.filter(x => x.kind === 'step' && x.parent === 'a').length === 2 && !tasks.some(x => x.what === 'Label'))
  ok('time on a step inside a step isn’t added twice', task(e, 'b').actual.mins === 10)
  ok('a task deleted since still counts, a block never does', tasks.some(x => x.what === 'Gone since') && e.find(x => x.what === 'Work').kind === 'block' && !tasks.some(x => x.what === 'Work'))
  ok('ticked by the clock isn’t done', task(e, `${key(1)}_r`).status === 'assumed' && task(e, 'n').status === 'skipped')
  ok('an app back within two minutes is one use', e.filter(x => x.kind === 'app').length === 1 && e.find(x => x.kind === 'app').actual.mins === 20)
  ok('coffee has no amount of caffeine unless one was recorded', e.find(x => x.kind === 'food').qty.length === 0 && !/caffeine|mg/.test(says(findings(o))))
  const w = episodes(bare({ data: { commitments: [c('a', 'Climb', 1, true, { startedAt: at(key(1), 10), endedAt: at(key(1), 11) })], checkins: [[9, 2], [12, 4], [20, 1]].map(([h, m]) => ({ id: 'c' + h, ts: new Date(at(key(1), h)).toISOString(), mood: m })) } }))
  ok('how you rated your mood before and after, only when both are near', JSON.stringify(task(w, 'a').effect.mood) === '{"before":2,"after":4,"src":["c9","c12"]}')
}
// ── What for, and who for ─────────────────────────────────────
{
  const people = [{ name: 'Priya Nair', role: 'survey lead' }, { name: 'Ann Lee' }, { name: 'Ann Bell' }], T = (text, more = {}, o = {}) => task(sorted(bare({ people, ...o, data: { commitments: [c('a', text, 1, true, more)] } })), 'a')
  ok('overlapping names: the one it says', T('Harbor grant letters').purpose.id === 'grant' && T('Harbor survey day').purpose.id === 'survey')
  ok('only the word they share: no purpose', T('Harbor').purpose === null)
  const both = T('Survey costs for the grant budget'); ok('words of two goals: unsorted, and both named', both.purpose === null && both.unsure?.join() === 'Harbor grant,Harbor survey', both)
  ok('your correction wins over its words, also for “none”', T('Harbor grant letters', {}, { corrections: { 'title:harbor grant letters': 'choir' } }).purpose.name === 'Choir' && T('Harbor grant letters', {}, { corrections: { a: null } }).purpose === null)
  ok('a goal’s words inside another word don’t count', T('Budgeting for plateshine').purpose === null)
  ok('its label counts only with nothing better', T('Net mending', { cats: ['field'] }).purpose.why === 'its label')
  const s = sorted(bare({ data: { commitments: [c('a', 'Long call', 1, true, { subtasks: [{ id: 'x', text: 'Rehearsal notes', done: true }] })] } })); ok('a task takes its purpose from its steps, and they from it', task(s, 'a').purpose.id === 'choir' && task(s, 'a').purpose.why === 'what’s inside it' && task(s, 'a~x').purpose.why === 'its words')
  const who = (text, more) => T(text, more).who.map(p => `${p.rel} ${p.name}${p.role ? ` (${p.role})` : ''}`).join()
  ok('“for” needs the words', who('Send Priya the map') === 'for Priya Nair (survey lead)' && who('Map', { person: 'Priya Nair' }) === 'with Priya Nair (survey lead)' && who('Walk with Ann Lee') === 'with Ann Lee', [who('Send Priya the map'), who('Map', { person: 'Priya Nair' }), who('Walk with Ann Lee')])
  ok('a first name two people share is left out', who('Lunch with Ann') === '')
  ok('no role unless a record gives one', T('Walk with Ann Lee').who[0].role === null)
  ok('a role is said only then', /linked to Priya Nair \(survey lead\)/.test(says(real)) && one(real, 'who:Priya Nair').say === 'You’ve checked off 2 of 3 tasks linked to Priya Nair (survey lead). “Send Priya Nair the plate list” is planned for tomorrow.', one(real, 'who:Priya Nair')?.say)
}
// ── Totals ────────────────────────────────────────────────────
{
  ok('amounts are the numbers typed, and an empty one is said', one(real, 'amount:survey:Samples')?.say === 'Harbor survey: 26 samples recorded this week, up from about 10 a week in the preceding four weeks.' && one(real, 'amount:survey:Samples').note === '1 finished task had no recorded quantity.', one(real, 'amount:survey:Samples')?.say)
  const d = one(real, 'dose:Zentrol'); ok('a dose with no answer isn’t a missed one, and each medicine is alone', d?.say === 'Zentrol: recorded 3 of 6 scheduled doses as taken this week; didn’t get to it Tuesday; no answer recorded Wednesday, Friday.' && !/Quillate/.test(says(real)), d?.say)
  ok('a total is never put as a pattern', real.all.filter(f => f.kind === 'total').every(f => !f.evidence.foundOn))
  const sleep = (n, mins, said, need) => findings(bare({ sleepNeedHours: need, nights: Array.from({ length: n }, (_, i) => ({ date: key(i + 1), sleepMins: i < 7 ? mins : 450, bedMs: at(key(i), 0), wakeMs: at(key(i), 6), said })) }))
  ok('3 recorded nights are too few for a week', !one(sleep(3, 300, false, 9), 'sleep') && why(sleep(3, 300, false, 9), 'sleep') === 'too few recorded nights')
  ok('against the hours you set, with the missing nights said', one(sleep(5, 360, false, 7.5), 'sleep')?.say === 'Your phone was quiet overnight for 6h on average this week. That’s 80% of the 7h 30m set in Bloom. 5 of 7 nights were recorded.', says(sleep(5, 360, false, 7.5)))
  ok('the 8 hours Bloom starts with aren’t taken for yours', !one(sleep(5, 360, false, 8), 'sleep') && !one(sleep(5, 360), 'sleep'))
  ok('against your own usual, whatever is set', one(sleep(30, 360, false, 8), 'sleep')?.say === 'Your phone was quiet overnight for 6h on average this week, down from 7h 30m in the preceding four weeks. 7 of 7 nights were recorded.', says(sleep(30, 360, false, 8)))
  ok('called sleep only when you gave the times', /^The sleep times you gave average 6h this week/.test(one(sleep(5, 360, true, 7.5), 'sleep')?.say)); ok('a usual week of nights isn’t said', !one(sleep(30, 450), 'sleep'))
  const near = findings(bare({ data: { commitments: [2, 9, 16, 23, 30].map(i => c('g' + i, 'Grant budget', i)) } })); ok('a goal at its usual pace isn’t said', !near.all.length && why(near, 'goal:grant') === 'near your usual week')
  const put = findings({ ...month(), putAway: (id) => id === 'goal:grant' }); ok('one you put away stays away', !one(put, 'goal:grant') && why(put, 'goal:grant') === 'you put it away')
  const r = rank([{ id: 'dull', kind: 'total', blobs: ['goals'], about: ['a'], size: .1, sure: 1 }, { id: 'due', kind: 'total', blobs: ['goals'], about: ['b'], size: .5, sure: 1, action: 1, goal: 0 }, { id: 'big', kind: 'pattern', blobs: ['body', 'mind'], about: ['c'], size: .9, sure: .8 }]); ok('what’s due for your first goal comes before a small count', r.map(x => x.id).join() === 'due,big,dull', r)
}
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
