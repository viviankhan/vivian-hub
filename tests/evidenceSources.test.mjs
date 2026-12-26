// Nothing recorded gets dropped: one invented record of each kind, all the way
// to the episodes. A kind listed in sources.js with no check here fails too.
import { READ, NOT_READ } from '../src/lib/evidence/sources.js'
import { episodes } from '../src/lib/evidence/episodes.js'
import { sortOut } from '../src/lib/evidence/purpose.js'
import { findings } from '../src/lib/evidence/findings.js'
import { effort, covered } from '../src/lib/evidence/tree.js'
import { TODAY, key, at, GOALS, sparse, rng } from './evidenceMonth.mjs'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) pass++; else { fail++; console.log('  FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)) } }
const D = key(1), DAY = new Date(D + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase(), NOT = new Date(key(2) + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
const base = (o = {}) => ({ missing: 'no', today: TODAY, now: at(TODAY, 12), goals: GOALS, ...o, data: { commitments: [], recurring: [], completions: {}, dayNotes: {}, medIds: {}, exceptions: {}, checkins: [], effects: [], ...o.data } })
const run = (o) => { const i = base(o); return sortOut(episodes(i), i) }
const c = (more = {}) => ({ id: 'a', text: 'Mend the net', date: D, done: true, ...more }), T = (more, o = {}) => run({ ...o, data: { ...o.data, commitments: [c(more)] } })
const by = (l, id) => l.find(e => e.id === id), of = (l, kind) => l.find(e => e.kind === kind)
const daily = { id: 'r', label: '8:00 AM — Morning pills', freq: 'daily', startDate: key(9) }
// A step in a step in a step, saved the way the app saves them.
const chain = (n) => ({ subs: { a: Object.fromEntries(Array.from({ length: n - 1 }, (_, i) => [`s${i + 1}`, [{ id: `s${i + 2}`, text: `Level ${i + 2}` }]])) }, runs: [] }), path = (n) => 'a~' + Array.from({ length: n }, (_, i) => `s${i + 1}`).join('/')
const deep = (n) => { const l = run({ stepTimes: chain(n), data: { completions: { [path(n)]: true }, commitments: [c({ done: false, subtasks: [{ id: 's1', text: 'Level 1' }] })] } }); const e = by(l, path(n)); return e?.what === `Level ${n}` && e.depth === n && e.status === 'done' && by(l, 'a').status === 'open' }
const note = (text, more = {}) => T(more, { data: { dayNotes: { [`${D}_a`]: { text } } } })
const ci = (more) => of(run({ data: { checkins: [{ id: 'c', ts: at(D, 9), mood: 4, ...more }] } }), 'rating').value
const sym = (more) => of(run({ data: { effects: [{ id: 'f', name: 'Tide sickness' }], episodes: [{ id: 'e', effectId: 'f', start: at(D, 9), end: at(D, 11), intensity: 6, ...more }] } }), 'symptom')

const CHECKS = {
  'task': () => { const e = by(T({ time: '09:00', durationMins: 30, extraSlots: [{ time: '15:00', durationMins: 20 }] }), 'a'); return e.what === 'Mend the net' && e.planned.mins === 50 && e.planned.at === at(D, 9) },
  'task.tick': () => by(T({ done: false }, { data: { completions: { a: true } } }), 'a').status === 'done' && by(T({ done: false }), 'a').status === 'open',
  'task.note': () => { const e = by(T({ description: 'for the survey, count 14 plates' }), 'a'); return e.purpose.id === 'survey' && !e.qty.length },
  'task.values': () => by(T({ recordValues: { n: 7 } }, { labelMeta: { x: { fields: [{ id: 'n', type: 'number', name: 'Nets' }] } } }), 'a').qty[0].n === 7,
  'task.arrived': () => by(T({ startedAt: at(D, 9), endedAt: at(D, 10) }), 'a').actual.mins === 60,
  'task.with': () => by(T({ person: 'Ann Lee' }), 'a').who[0].name === 'Ann Lee', 'task.label': () => by(T({ cats: ['field'] }), 'a').purpose.id === 'survey', 'task.place': () => by(T({ location: { name: 'The pier' } }), 'a').place === 'The pier', 'task.goal': () => by(T({ goal: 'choir' }), 'a').purpose.id === 'choir',
  'repeat': () => run({ data: { recurring: [{ id: 'r', label: 'Scales', freq: 'daily', startDate: key(9) }], completions: { [`${D}_r`]: true } } }).filter(e => e.what === 'Scales' && e.status === 'done').length === 1,
  'repeat.copy': () => { const l = run({ data: { recurring: [{ id: 'r', label: 'Scales', freq: 'daily', startDate: key(9) }], commitments: [c({ id: `occ-r-${D}`, text: 'Scales' })] } }).filter(e => e.what === 'Scales' && e.date === D); return l.length === 1 && l[0].series === 'r' },
  'block': () => { const l = T({ block: true, text: 'Net time' }); return of(l, 'block').role.is === 'container' && !of(l, 'task') },
  'block.part': () => { const l = run({ layouts: { [D]: { b: { start: 540, parts: [{ id: 'a', start: 540, dur: 30 }] } } }, data: { commitments: [c({ id: 'b', text: 'Choir time', block: true }), c()] } }); return by(l, 'a').within === 'b' && by(l, 'a').purpose.id === 'choir' },
  'step.1': () => by(T({ subtasks: [{ id: 's1', text: 'Level 1', done: true }] }), 'a~s1').status === 'done', 'step.2': () => deep(2), 'step.3': () => deep(3), 'step.6': () => deep(6),
  'step.days': () => { const l = T({ subtasks: [{ id: 's1', text: 'Mine', days: [DAY] }, { id: 's2', text: 'Not mine', days: [NOT] }] }); return !!by(l, 'a~s1') && !by(l, 'a~s2') },
  'step.time': () => { const l = T({ subtasks: [{ id: 's1', text: 'Level 1', done: true }] }, { stepTimes: { ...chain(2), runs: [{ task: 'a', step: 's1', ms: 1200000, day: D }, { task: 'a', step: 's2', parent: 's1', ms: 600000, day: D }] } }); return by(l, 'a~s1').actual.mins === 20 && by(l, 'a~s1/s2').actual.mins === 10 && by(l, 'a').actual.mins === 20 },
  'step.note': () => by(T({ subtasks: [{ id: 's1', text: 'Level 1', done: true }] }, { data: { dayNotes: { [`${D}_a~s1`]: { text: 'counted 14 plates' } } } }), 'a~s1').qty[0].n === 14,
  'daynote': () => { const l = note('mended 4 nets. headache 7/10'); return by(l, 'a').qty[0].n === 4 && of(l, 'symptom').value === 7 && of(l, 'symptom').from === 'your note on it' }, 'daynote.skipped': () => by(T({ done: false }, { data: { dayNotes: { [`${D}_a`]: { skipped: true } } } }), 'a').status === 'skipped',
  'dose': () => run({ data: { recurring: [daily], medIds: { r: true }, completions: { [`${D}_r`]: true } } }).filter(e => e.kind === 'dose' && e.status === 'done').length === 1,
  'dose.step': () => { const l = run({ data: { recurring: [{ ...daily, subtasks: [{ id: 'w', text: 'Zentrol 25 mg', days: [DAY] }, { id: 'v', text: 'Fish oil' }] }], medIds: { r: true }, completions: { [`${key(12)}_x`]: true, [`${D}_r`]: true }, dayNotes: { [`${key(8)}_r~w`]: { skipped: true } } } }), z = l.filter(e => e.what === 'Zentrol' && e.kind === 'dose' && e.date <= D); return z.length === 2 && z[0].status === 'skipped' && z[1].status === 'unknown' && z.every(e => e.every === 7 && e.qty[0].n === 25) && z.at(-1).taskTicked && l.some(e => e.what === 'Fish oil' && e.kind === 'step' && e.status === 'unknown') },
  'dose.reason': () => run({ data: { recurring: [daily], medIds: { r: true }, dayNotes: { [`${D}_r`]: { unavailable: true, unavailableReason: 'notWithMe' } } } }).some(e => e.status === 'unavailable' && e.reason === 'notWithMe'),
  'dose.late': () => { const e = run({ data: { recurring: [daily], medIds: { r: true }, completions: { [`${D}_r`]: true }, dayNotes: { [`${D}_r`]: { takenAt: new Date(at(D, 10)).toISOString() } } } }).find(e => e.kind === 'dose' && e.status === 'done'); return e.late === 7200000 && e.date === D },
  'log': () => run({ log: [{ id: 'l', date: D, label: 'Old thing', storageKey: 'gone' }] }).some(e => e.what === 'Old thing' && e.status === 'done'), 'timelog': () => of(run({ timeLogs: [{ id: 't', date: D, mins: 25, title: 'Scales' }] }), 'time').actual.mins === 25,
  'studytime': () => of(run({ studyTimes: { [D]: [{ name: 'Scales', start: '23:50', end: '00:20', mins: 30 }] } }), 'time').actual.end === at(D, 24, 20),
  'checkin.mood': () => ci({ moodFine: 3.6 }).mood === 3.6, 'checkin.energy': () => ci({ energy: 2, energyPicked: true }).energy === 2, 'checkin.health': () => ci({ health: 2 }).body === 2, 'checkin.feelings': () => ci({ emotions: ['calm'] }).feelings[0] === 'calm',
  'checkin.note': () => of(run({ data: { checkins: [{ id: 'c', ts: at(D, 9), mood: 4, note: 'my knee hurts 4/10' }] } }), 'symptom').region === 'knee',
  'journal': () => of(run({ data: { journal: [{ id: 'j', at: at(D, 9), text: 'Choir was loud' }] } }), 'note').purpose.id === 'choir', 'journal.mood': () => of(run({ data: { journal: [{ id: 'j', at: at(D, 9), text: 'x', mood: 2 }] } }), 'rating').value.mood === 2,
  'journal.facts': () => { const e = of(run({ data: { journal: [{ id: 'j', at: at(D, 9), text: 'Counted 14 plates for the survey.' }] } }), 'amount'); return e.qty[0].n === 14 && e.purpose.id === 'survey' && e.said.text === '14 plates' },
  'symptom': () => sym().what === 'Tide sickness' && sym().actual.mins === 120, 'symptom.intensity': () => sym().value === 6 && sym({ intensity: null }).value === null, 'symptom.note': () => sym({ note: 'pain in my left shoulder' }) && run({ data: { effects: [{ id: 'f', name: 'Pain' }], episodes: [{ id: 'e', effectId: 'f', start: at(D, 9), intensity: 6, note: 'my shoulder hurts' }] } }).filter(e => e.kind === 'symptom').map(e => e.region).join() === 'shoulder',
  'night': () => of(run({ nights: [{ date: key(2), sleepMins: 400, bedMs: at(D, 0), wakeMs: at(D, 7) }] }), 'night').date === D, 'food': () => of(run({ data: { foodLog: [{ id: 'f', food: 'Oatmeal', eatenAt: at(D, 8) }] } }), 'food').what === 'Oatmeal', 'food.amount': () => of(run({ data: { foodLog: [{ id: 'f', food: 'Oatmeal', eatenAt: at(D, 8), amount: 'half' }] } }), 'food').amount === 'half',
  'app': () => of(run({ sessions: [{ app: 'Birdle', s: at(D, 9), e: at(D, 9, 10) }] }), 'app').actual.mins === 10, 'play': () => of(run({ plays: [{ at: at(D, 9), artist: 'The Quiet Tides', track: 'Rope' }] }), 'play').actual === null, 'play.genre': () => of(run({ plays: [{ at: at(D, 9), artist: 'A', track: 'B', song: 'm1' }], genres: { m1: { g: ['folk'] } } }), 'play').genre[0] === 'folk', 'play.length': () => of(run({ plays: [{ at: at(D, 9), artist: 'A', track: 'B', ms: 180000 }] }), 'play').actual.mins === 3,
  'place': () => of(run({ placeStops: [{ name: 'The pier', start: at(D, 9), end: at(D, 10) }] }), 'place').actual.mins === 60, 'event': () => of(run({ events: [{ id: 'v', title: 'Choir concert', date: D, start: at(D, 19), end: at(D, 21) }] }), 'event').status === null,
}
for (const k of Object.keys(READ)) { let r; try { r = CHECKS[k] ? CHECKS[k]() : 'no check for it' } catch (e) { r = e.message } ok(`${k} comes through`, r === true, r) }
ok('every check is for something listed', Object.keys(CHECKS).every(k => READ[k])); ok('what isn’t read is listed with why', Object.values(NOT_READ).every(v => v.length > 4))

// ── Headings and things done ──
{
  const kids = [{ id: 'x', text: 'Draft the grant budget', done: true }, { id: 'y', text: 'Rehearsal notes', done: true }, { id: 'z', text: 'Sort receipts', done: false }]
  const h = T({ text: 'Evening tasks', subtasks: kids }), a = T({ text: 'Mend the net', subtasks: kids })
  ok('a heading isn’t for what one thing under it is for', by(h, 'a').role.is === 'container' && by(h, 'a').purpose === null && by(h, 'a~x').purpose.id === 'grant' && by(h, 'a~y').purpose.id === 'choir' && by(h, 'a~z').purpose === null)
  ok('under a heading each is something done; under a task it’s part of it', by(h, 'a~x').act === true && by(a, 'a').role.is === 'action' && by(a, 'a~x').act === false)
  ok('and it says how it could tell', by(h, 'a').role.from === 'its name only says when' && T({ text: 'Choir', subtasks: kids }).find(e => e.id === 'a').role.from === 'named only after a goal or a label')
  const five = (text) => findings(base({ data: { commitments: [1, 2, 3].map(i => ({ id: 'g' + i, text, date: key(i), done: true, subtasks: [{ id: 'x', text: 'Grant budget: boats', done: true }, { id: 'y', text: 'Aims page', done: true }] })) } })).all.find(f => f.id === 'goal:grant')?.say
  ok('counted once either way: 6 under a heading, 3 as a task with steps', /all 6 tasks/.test(five('Afternoon')) && /all 3 tasks/.test(five('Work on the grant budget')), [five('Afternoon'), five('Work on the grant budget')])
  ok('a tick on the task is no tick on what’s inside', by(T({ subtasks: [{ id: 's', text: 'Rinse' }] }), 'a~s').status === 'unknown')
}
// ── Lists that go wrong ──
{
  const loop = { subs: { a: { s1: [{ id: 's2', text: 'Two' }], s2: [{ id: 's1', text: 'One again' }] } }, runs: [] }, i = base({ stepTimes: loop, data: { commitments: [c({ subtasks: [{ id: 's1', text: 'One' }, { id: 's1', text: 'One, twice' }] })] } }), l = episodes(i)
  ok('a list that loops stops, the same id twice is read once, and both are counted', l.filter(e => e.kind === 'step').length === 2 && l.problems.odd === 2, [l.filter(e => e.kind === 'step').map(e => e.id), l.problems.odd])
  ok('ids are the same every time', JSON.stringify(episodes(i)) === JSON.stringify(l) && new Set(l.map(e => e.id)).size === l.length)
}
// ── The same fact twice, and facts that disagree ──
{
  const f = { labelMeta: { x: { fields: [{ id: 'n', type: 'number', name: 'Plates' }] } } }, two = (n) => { const i = base({ ...f, data: { commitments: [c({ recordValues: { n: 14 } })], dayNotes: { [`${D}_a`]: { text: `counted ${n} plates` } }, journal: [{ id: 'j', at: at(D, 20), text: `Counted ${n} plates today` }] } }); return episodes(i) }
  const same = two(14), not = two(15); ok('in the field, the note and the journal: one amount, with where else it’s said', by(same, 'a').qty.length === 1 && by(same, 'a').qty[0].also && !of(same, 'amount'))
  ok('when they disagree the field stands and both are kept aside', by(not, 'a').qty[0].n === 14 && not.problems.conflicts[0].saved === 14 && not.problems.conflicts[0].note.text === '15 plates')
  const s = (text, more = {}) => run({ data: { effects: [{ id: 'f', name: 'Headache' }], episodes: [{ id: 'e', effectId: 'f', start: at(D, 9), intensity: 6 }], journal: [{ id: 'j', at: at(D, 10), text }] }, ...more }).filter(e => e.kind === 'symptom')
  ok('a symptom logged and written about is one', s('Bad headache today').length === 1 && s('Dizzy today').length === 2)
  const id = s('Dizzy today')[1].id; ok('you can say a reading is wrong, and it’s gone', s('Dizzy today', { corrections: { [id]: null } }).length === 1)
  ok('an amount on something not ticked isn’t output', !by(run({ data: { commitments: [c({ done: false })], dayNotes: { [`${D}_a`]: { text: 'counted 14 plates' } } } }), 'a').qty.length)
  ok('minutes in a note are its time only when nothing else timed it', by(note('Practiced 45 minutes'), 'a').actual.mins === 45 && by(note('Practiced 45 minutes', { startedAt: at(D, 9), endedAt: at(D, 10) }), 'a').actual.mins === 60)
}
// ── Time ──
{
  ok('two at once count once', covered([[0, 3600000], [1800000, 5400000]]) === 90)
  const e = (id, a, b, more = {}) => ({ id, actual: { at: at(D, a), end: at(D, b), mins: (b - a) * 60 }, ...more })
  ok('for a goal: laid over each other, with what has no clock time added, and nothing inside another twice', effort([e('a', 9, 11), e('b', 10, 12), { id: 'c', actual: { at: null, end: null, mins: 30 } }, { id: 'c~s', parent: 'c', actual: { at: null, end: null, mins: 20 } }]) === 210)
  ok('a step counts when its task has no time of its own', effort([{ id: 'c' }, { id: 'c~s', parent: 'c', actual: { mins: 20 } }]) === 20)
  const long = by(T({ startedAt: at(key(3), 9), endedAt: at(D, 9) }), 'a'); ok('something over several days keeps its real length, and isn’t a day’s work', long.actual.mins === 2880 && long.actual.multi && effort([long]) === 0)
  ok('unknown times stay unknown', by(T(), 'a').actual === null)
}
// ── Rated high once, and music ──
{
  const s = (intensity, old) => findings(base({ data: { effects: [{ id: 'f', name: 'Tide sickness' }], episodes: [{ id: 'e', effectId: 'f', start: at(D, 9), intensity }, ...Array.from({ length: old }, (_, i) => ({ id: 'o' + i, effectId: 'f', start: at(key(10 + i * 3), 9), intensity: 3 }))] } })).body[0]?.say
  ok('one severe rating is said, on its own scale, and only that', s(9, 0) === 'You rated tide sickness 9 of 10 yesterday.' && /^You rated tide sickness 7 of 10 yesterday, the highest of 7 ratings since [A-Z][a-z]+ \d+\.$/.test(s(7, 6)) && s(5, 6) === undefined && s(6, 0) === undefined, [s(9, 0), s(7, 6), s(5, 6)])
  const r = rng(3), plays = []; for (let i = 0; i < 35; i++) for (let n = 0; n < 6; n++) plays.push({ at: at(key(i), 9 + n), artist: r() < (i < 7 ? 0.7 : 0.1) ? 'The Quiet Tides' : 'Salt ' + Math.floor(r() * 9), track: 'x' + n })
  const m = findings(base({ plays })).mind[0]; ok('music is counted in plays, with no minutes made up', /^The Quiet Tides was \d+ of \d+ plays this week, up from \d+ of \d+ in the preceding four weeks\.$/.test(m?.say) && /no minutes/.test(m.evidence.measures), m?.say)
}
// ── How long it takes, with deep lists ──
{
  const o = sparse({ seed: 3 }), subs = {}
  for (const x of o.data.commitments) { x.subtasks = Array.from({ length: 4 }, (_, i) => ({ id: `${x.id}s${i}`, text: `Part ${i}`, done: i % 2 === 0 })); subs[x.id] = Object.fromEntries([0, 1].flatMap(i => [[`${x.id}s${i}`, [{ id: `${x.id}d${i}`, text: `Inner ${i}` }]], [`${x.id}d${i}`, [{ id: `${x.id}e${i}`, text: `Deeper ${i}` }]]])) }
  o.stepTimes = { subs, runs: [] }; o.data.journal = Array.from({ length: 80 }, (_, i) => ({ id: 'j' + i, at: at(key(i), 21), text: 'Counted 14 plates for the survey. Ann came by. No headache today, but my knee hurts 3/10. Need to buy rope.' }))
  const t = performance.now(), f = findings(o), ms = performance.now() - t; console.log(`  ${f.episodes.length} episodes from ${o.data.commitments.length} tasks with lists 3 deep and 80 notes: ${Math.round(ms)} ms`)
  ok('it stays under 3 seconds even on a busy machine', ms < 3000, `${ms}`)
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
