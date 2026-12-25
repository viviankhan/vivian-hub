// Bedtimes from awake marks (lib/sleep.js), Bloom's read (lib/phase.js), the
// questions it asks (lib/mind.js) and what kind of place a stop is
// (lib/placeKinds.js).
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

process.env.TZ = 'America/Chicago'
const REPO = fileURLToPath(new URL('..', import.meta.url))
const load = (f) => import(resolve(REPO, 'src/lib', f))
const S = await load('sleep.js'), P = await load('phase.js'), M = await load('mind.js'), K = await load('placeKinds.js')
const { dayPath } = await load('dayPath.js')

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const ms = (s) => Date.parse(s)
const clock = (t) => (t == null ? null : new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }))
const sig = (at, name) => ({ kind: 'signal', task_id: name, at: new Date(ms(at)).toISOString() })
const ping = (at, lat, lng) => ({ kind: 'ping', lat, lng, at: new Date(ms(at)).toISOString() })

console.log('\n— a night, from the phone —')
{
  const marks = S.buildMarks({
    visits: [[ms('2026-12-05T20:00'), ms('2026-12-05T20:40')]],
    events: [sig('2026-12-05T23:10', 'active'), sig('2026-12-06T02:48', 'active'), sig('2026-12-06T07:55', 'awake'), sig('2026-12-06T12:00', 'active')],
  })
  const now = ms('2026-12-06T12:30')
  const n = S.findNight(marks, '2026-12-05', now)
  eq('bed is the last sign of you, wake the first', [clock(n.bedMs), clock(n.wakeMs), n.sleepMins, n.bedSrc, n.wakeSrc], ['2:48 AM', '7:55 AM', 307, 'phone', 'phone'])
  eq('2:48 is 168 min past midnight', S.bedOffsetMins(n), 168)
  eq('late past 1:30', S.isLateNight(n, '01:30'), true)
  eq('not late if the line is 3am', S.isLateNight(n, '03:00'), false)
  eq('a line before midnight works too', S.isLateNight({ ...n, bedMs: ms('2026-12-05T23:40') }, '23:30'), true)
  eq('just woke: no, it is past the first sign', S.justWoke(marks, now)?.wokeMs && clock(S.justWoke(marks, now).wokeMs), '7:55 AM')
}

console.log('\n— a night, from Bloom alone —')
{
  const marks = S.buildMarks({ visits: [[ms('2026-12-05T22:50'), ms('2026-12-05T23:20')], [ms('2026-12-06T08:10'), ms('2026-12-06T08:12')]] })
  const n = S.findNight(marks, '2026-12-05', ms('2026-12-06T08:12'))
  eq('bed 11:20, up 8:10', [clock(n.bedMs), clock(n.wakeMs), n.bedSrc], ['11:20 PM', '8:10 AM', 'bloom'])
  eq('not late', S.isLateNight(n), false)
}

console.log('\n— what is not evidence —')
{
  // The phone reporting from the nightstand all night is not you awake.
  const marks = S.buildMarks({
    visits: [[ms('2026-12-05T22:00'), ms('2026-12-05T22:05')], [ms('2026-12-06T09:00'), ms('2026-12-06T09:01')]],
    events: [ping('2026-12-05T21:00', 45.4217, -87.8744), ping('2026-12-06T01:00', 45.4217, -87.8744), ping('2026-12-06T04:00', 45.42171, -87.87441)],
  })
  const n = S.findNight(marks, '2026-12-05', ms('2026-12-06T09:01'))
  eq('same-spot check-ins are ignored', [clock(n.bedMs), clock(n.wakeMs)], ['10:05 PM', '9:00 AM'])
  // A check-in from somewhere else at 2am is.
  const out = S.buildMarks({
    visits: [[ms('2026-12-05T22:00'), ms('2026-12-05T22:05')], [ms('2026-12-06T09:00'), ms('2026-12-06T09:01')]],
    events: [ping('2026-12-05T21:00', 45.4217, -87.8744), ping('2026-12-06T02:00', 45.3936, -87.8486)],
  })
  eq('a move at 2am is', clock(S.findNight(out, '2026-12-05', ms('2026-12-06T09:01')).bedMs), '2:00 AM')
  // Nothing all evening: no bedtime is claimed.
  const sparse = S.buildMarks({ visits: [[ms('2026-12-05T14:00'), ms('2026-12-05T14:05')], [ms('2026-12-06T08:00'), ms('2026-12-06T08:01')]] })
  const sn = S.findNight(sparse, '2026-12-05', ms('2026-12-06T08:01'))
  eq('no sign of you in the evening → no bedtime, wake kept', [sn.bedMs, clock(sn.wakeMs), sn.sleepMins], [null, '8:00 AM', null])
  eq('and so not late', S.isLateNight(sn), false)
  eq('no marks at all → nothing', S.findNight([], '2026-12-05', ms('2026-12-06T08:01')), null)
}

console.log('\n— up briefly in the night; no sleep at all —')
{
  const marks = S.buildMarks({ events: [sig('2026-12-05T23:00', 'asleep'), sig('2026-12-06T04:30', 'active'), sig('2026-12-06T08:00', 'awake')] })
  const n = S.findNight(marks, '2026-12-05', ms('2026-12-06T08:30'))
  eq('the long gap is the night', [clock(n.bedMs), clock(n.wakeMs)], ['11:00 PM', '4:30 AM'])
  const all = []
  for (let h = 21; h <= 36; h += 2) all.push(sig(new Date(S.atHour('2026-12-05', h)).toISOString(), 'active'))
  const none = S.findNight(S.buildMarks({ events: all }), '2026-12-05', ms('2026-12-06T12:30'))
  eq('marks every two hours → no sleep', [none.noSleep, S.isLateNight(none)], [true, true])
}

console.log('\n— streaks and usual —')
{
  const night = (date, off) => ({ date, bedMs: S.atHour(date, 24) + off * 60000, wakeMs: null, noSleep: false })
  const nights = [night('2026-12-01', -30), night('2026-12-02', 20), night('2026-12-03', 130), night('2026-12-04', 150), night('2026-12-05', 200)]
  eq('three late in a row', S.lateStreak(nights, '01:30'), 3)
  eq('usual bedtime is the median', [S.usualBedOffset(nights), S.fmtOffset(S.usualBedOffset(nights))], [130, '2:10 AM'])
  eq('a missing night breaks the run', S.lateStreak([night('2026-12-02', 200), night('2026-12-05', 200)], '01:30'), 1)
}

console.log('\n— the read —')
{
  const day = (f) => P.scoreDay({ date: '2026-12-01', moods: [], feelings: [], conditions: [], ...f })
  const up = day({ night: { late: true, sleepMins: 250, bedText: '3:10 AM' }, nightAnswer: { reasons: ['energy'], rested: 'fine' }, moods: [5], feelings: ['Excitement'] })
  eq('up late, wired, fine on no sleep, mood high → manic', [up.state, up.up >= 3, up.down], ['manic', true, 0])
  const down = day({ moods: [1, 2], feelings: ['Sadness', 'Loneliness'], missedStudy: ['MCAT practice'], seen: true })
  eq('low mood, low feelings, skipped study → depressive', [down.state, down.why.down.includes('Skipped MCAT practice')], ['depressive', true])
  const mixed = day({ night: { late: true, sleepMins: 200, bedText: '4 AM' }, nightAnswer: { reasons: ['racing', 'worry'], rested: 'wiped' }, moods: [1, 5], feelings: ['Sadness', 'Excitement'] })
  eq('both sides at once → mixed', mixed.state, 'mixed')
  eq('an ordinary day → stable', day({ moods: [3, 4], seen: true, tasksDone: 5, tasksUsual: 5 }).state, 'stable')
  eq('nothing known → unknown', day({ seen: null }).state, 'unknown')
  eq('one late night alone is not a state', day({ night: { late: true, sleepMins: 420, bedText: '2 AM' } }).state, 'stable')
  eq('your word wins', [day({ moods: [5], self: 'depressive' }).state, day({ moods: [5], self: 'depressive' }).confirmed], ['depressive', true])
  eq('a condition you logged counts', day({ conditions: ['Manic'] }).state, 'manic')

  const mk = (state, i) => ({ date: `2026-12-0${i + 1}`, state, confirmed: false, why: { up: [`up ${i}`], down: [`down ${i}`] } })
  eq('one manic day is not a stretch', P.currentRead(['stable', 'stable', 'stable', 'stable', 'manic'].map(mk)).state, 'stable')
  const r = P.currentRead(['stable', 'stable', 'manic', 'manic', 'manic'].map(mk))
  eq('three is', [r.state, r.days, r.since, P.readLine(r)], ['manic', 3, '2026-12-03', 'Signs of a manic stretch · 3 days'])
  eq('days that alternate are not called mixed; days that were mixed are', [P.currentRead(['manic', 'depressive', 'manic', 'depressive', 'unknown'].map(mk)).state === 'mixed', P.currentRead(['stable', 'mixed', 'manic', 'mixed', 'unknown'].map(mk)).state], [false, 'mixed'])
  eq('a late night plus a low check-in is low, not mixed', day({ night: { late: true, noSleep: true }, nightAnswer: { reasons: [], rested: 'fine' }, moods: [1.5] }).state === 'mixed', false)
  eq('too little → no read', P.currentRead(['unknown', 'unknown', 'unknown', 'unknown', 'stable'].map(mk)).state, 'unknown')
  const said = ['stable', 'stable', 'stable', 'stable', 'stable'].map(mk); said[4] = { ...said[4], state: 'depressive', confirmed: true }
  eq('what you said today is the read', [P.currentRead(said).state, P.readLine(P.currentRead(said))], ['depressive', 'Depressive, by your own word'])
}

console.log('\n— what Bloom asks —')
{
  const now = ms('2026-12-07T15:00')
  const t = (key, title, start, extra = {}) => ({ key, title, startMs: ms(start), endMs: ms(start) + 60 * 60000, done: false, ...extra })
  const tasks = [
    t('a', 'MCAT practice', '2026-12-07T09:00', { catName: 'Study' }),
    t('b', 'Laundry', '2026-12-07T10:00', { done: true }),
    t('c', 'Work', '2026-12-07T08:00', { block: true }),
    t('d', 'Call Mom', '2026-12-07T14:20'),          // ended 15:20: not over yet
    t('e', 'Gym', '2026-12-07T13:00'),               // ended 14:00, grace 30 → missed
  ]
  eq('one marked as not done isn’t asked about again', M.missedTasks(tasks.map(t => ({ ...t, notDone: true })), { now, graceMins: 30, studyWords: ['mcat'] }).length, 0)
  eq('one-tap app names: short, used twice, not taken off', M.appAskLabels({ 'Bloom dev': 7, 'Depressing horrible talking with a misogynist': 2, 'work': 2, 'Ethan Chat': 1, 'Scrolling': 2 }, ['Scrolling']), ['Bloom dev', 'work'])
  const misses = M.missedTasks(tasks, { now, graceMins: 30, studyWords: ['mcat'] })
  eq('over, not done, not a block', misses.map(m => [m.title, m.study]), [['MCAT practice', true], ['Gym', false]])

  const place = { name: 'Lab', lat: 45.3936, lng: -87.8486, radius: 100 }
  const near = (pt, p) => Math.abs(pt.lat - p.lat) < 0.001 && Math.abs(pt.lng - p.lng) < 0.001
  const work = { key: 'w', title: 'Work', startMs: ms('2026-12-07T09:00'), endMs: ms('2026-12-07T17:00'), place }
  const stop = (start, end, here = true) => ({ lat: here ? 45.3936 : 45.4229, lng: -87.8486, start: ms(start), end: end ? ms(end) : null })
  eq('arrived 9:25 → 25 min late', M.lateArrivals([work], [stop('2026-12-07T07:00', '2026-12-07T09:25', false), stop('2026-12-07T09:25', null)], { now, graceMins: 10, near }).map(l => l.lateMins), [25])
  eq('there since 8:50 → on time', M.lateArrivals([work], [stop('2026-12-07T08:50', null)], { now, graceMins: 10, near }), [])
  eq('7 minutes is inside the grace', M.lateArrivals([work], [stop('2026-12-07T09:07', null)], { now, graceMins: 10, near }), [])
  eq('never seen there → not "late"', M.lateArrivals([work], [stop('2026-12-07T07:00', null, false)], { now, graceMins: 10, near }), [])

  const rules = M.normalizeMind(null).rules
  const night = { date: '2026-12-06', bedMs: ms('2026-12-07T03:00'), wakeMs: ms('2026-12-07T08:00') }
  const lates = M.lateArrivals([work], [stop('2026-12-07T09:25', null)], { now, graceMins: 10, near })
  const p1 = M.nextPrompt({ night, lates, misses, answered: {}, now, rules })
  eq('the night first', [p1.kind, p1.key], ['night', 'night:2026-12-06'])
  const p2 = M.nextPrompt({ night, lates, misses, answered: { 'night:2026-12-06': 1 }, now, rules })
  eq('then the late arrival', [p2.kind, M.promptAbout(p2)], ['late', '25 min late to Work'])
  const p3 = M.nextPrompt({ night, lates, misses, answered: { 'night:2026-12-06': 1, 'late:w': 1 }, now, rules })
  eq('then everything missed, in one question', [p3.kind, p3.keys, p3.items.map(i => i.title)], ['miss', ['miss:a', 'miss:e'], ['MCAT practice', 'Gym']])
  const gym = misses[1], moodAt = (iso, more = {}) => [{ ts: new Date(iso).toISOString(), mood: 4, ...more }]
  eq('a mood already there for the event: during it, given for it, or on its note', [
    M.moodLogged(gym, moodAt('2026-12-07T13:20')), M.moodLogged(gym, moodAt('2026-12-07T18:00', { eventKey: gym.key })), M.moodLogged({ ...gym, noteMood: 4 }, [])], [true, true, true])
  eq('a mood from another time, or for something else at the same time, isn’t one', [
    M.moodLogged(gym, moodAt('2026-12-07T14:10')), M.moodLogged(gym, moodAt('2026-12-07T13:00', { eventKey: 'other' })), M.moodLogged(gym, [])], [false, false, false])
  eq('all answered → nothing', M.nextPrompt({ night, lates, misses, answered: { 'night:2026-12-06': 1, 'late:w': 1, 'miss:a': 1, 'miss:e': 1 }, now, rules }), null)
  eq('snoozed → nothing', M.nextPrompt({ night, lates, misses, answered: {}, snoozedUntil: now + 1, now, rules }), null)
  eq('switched off → skipped', M.nextPrompt({ night, lates: [], misses, answered: {}, now, rules: { ...rules, askLateNights: false, askMissed: false } }), null)

  eq('the mantra, a phrase at a time', M.mantraPhrases(M.DEFAULT_MANTRA),
    ['I am grateful to pursue knowledge,', 'to discipline my body,', 'to be relied upon,', 'and to be kind.'])
  const pr = M.pruneMind({ answered: { old: now - 40 * 86400000, fresh: now - 1000 }, phases: { '2026-01-01': 'manic' }, rules: { lateAfter: 'nonsense', studyWords: ['  MCAT ', ''] } }, now)
  eq('old answers go, your word for a day stays, rules are cleaned', [Object.keys(pr.answered), pr.phases, pr.rules.lateAfter, pr.rules.studyWords], [['fresh'], { '2026-01-01': 'manic' }, '01:30', ['mcat']])
}

console.log('\n— what kind of place —')
{
  eq('a restaurant, from the map', K.kindFromOsm({ category: 'amenity', type: 'restaurant' }), 'food')
  eq('a climbing gym, from the map', K.kindFromOsm({ category: 'leisure', type: 'sports_centre', tags: { sport: 'climbing' } }), 'exercise')
  eq('a campus is not "studying"', K.kindFromOsm({ category: 'amenity', type: 'university' }), '')
  eq('from the name', ['Roca Climbing Gym', 'Five Guys', "Mom's place", 'Home', 'Home Depot', 'Maple Court Apartments'].map(K.kindFromName), ['exercise', 'food', 'people', 'home', '', ''])
  eq('what you chose wins', K.placeKind({ name: 'Five Guys', chosen: 'work', osm: 'food' }), 'work')
  eq('written down', [
    K.describeStay({ label: 'Roca Climbing Gym, Rochester', kind: 'exercise', sport: 'climbing' }).text,
    K.describeStay({ label: 'Roca Climbing Gym', kind: 'exercise' }).title,
    K.describeStay({ label: 'Five Guys', kind: 'food' }).text,
    K.describeStay({ label: "Mom's place", kind: 'people' }).text,
    K.describeStay({ label: 'Home', kind: 'home' }).text,
  ], ['Climbed at Roca Climbing Gym', 'Climbing at Roca Climbing Gym', 'Ate at Five Guys', "At Mom's place", 'At home'])

  const from = ms('2026-12-06T00:00'), to = ms('2026-12-07T00:00'), now = ms('2026-12-06T23:00')
  const stops = [
    { key: 'home', name: 'Home', kind: 'home', lat: 45.4217, lng: -87.8744, start: ms('2026-12-05T22:00'), end: ms('2026-12-06T17:00') },
    { key: null, name: '', lat: 45.4329, lng: -87.8817, start: ms('2026-12-06T17:00'), end: ms('2026-12-06T18:40') },
    { key: null, name: '', lat: 45.4429, lng: -87.8917, start: ms('2026-12-06T18:40'), end: ms('2026-12-06T18:48') },
    { key: 'mom', name: "Mom's place", kind: 'people', lat: 45.4529, lng: -87.9017, start: ms('2026-12-06T18:48'), end: null },
  ]
  const names = { '45.4329': 'Roca Climbing Gym', '45.4429': 'Five Guys' }
  const rows = dayPath(stops, { from, to, now, nameOf: (lat) => names[String(lat)] || '',
    kindOf: ({ stop, label }) => ({ kind: K.placeKind({ name: label, chosen: stop.kind || '' }), sport: '' }) })
  eq('rows carry their kind', rows.map(r => [r.label, r.placeKind]), [['Home', 'home'], ['Roca Climbing Gym', 'exercise'], ['On the way', 'food'], ["Mom's place", 'people']])
  const logs = K.activityLogs(rows, { dateKey: '2026-12-06' })
  eq('the gym is logged; home, the drive-by and where you still are are not', logs.map(l => [l.title, l.mins, l.date]), [['Climbing at Roca Climbing Gym', 100, '2026-12-06']])
  eq('and only once', K.activityLogs(rows, { dateKey: '2026-12-06', logged: { [logs[0].id]: 1 } }), [])
}

console.log('\n— your own times for a night —')
{
  const seen = { date: '2026-12-05', bedMs: ms('2026-12-05T23:10'), wakeMs: ms('2026-12-06T10:40'), sleepMins: 690, bedSrc: 'app', wakeSrc: 'app', open: false, noSleep: false }
  const n = S.fixedNight('2026-12-05', { bed: '05:00', wake: '' }, seen)
  eq('5:00 is the small hours after that evening', [n.bedMs, n.wakeMs, n.sleepMins, n.bedSrc, n.wakeSrc], [ms('2026-12-06T05:00'), ms('2026-12-06T10:40'), 340, 'you', 'app'])
  eq('and now it is a late night', [S.isLateNight(seen), S.isLateNight(n)], [false, true])
  eq('an evening time stays on the evening', S.fixedNight('2026-12-05', { bed: '22:30', wake: '06:45' }).sleepMins, 495)
  eq('a night Bloom saw nothing of can still be told', S.withNightFixes([], { '2026-12-05': { bed: '01:00', wake: '08:00' } }).map(x => [x.date, x.sleepMins]), [['2026-12-05', 420]])
  eq('no fix, no change', S.fixedNight('2026-12-05', null, seen), seen)
  eq('nonsense is ignored', S.fixedNight('2026-12-05', { bed: '25:99' }, seen), seen)
}

console.log('\n— phone use, recorded by the phone —')
{
  const U = await load('usage.js')
  const sig = (t, id) => ({ kind: 'signal', task_id: id, at: new Date(t).toISOString() })
  const ev = [
    sig('2026-12-05T22:00', 'open:Instagram'), sig('2026-12-05T22:25', 'close:Instagram'),   // 25m, exact
    sig('2026-12-06T01:10', 'open:TikTok'), sig('2026-12-06T01:40', 'open:Messages'),        // 30m to the next open
    sig('2026-12-06T04:50', 'open:TikTok'),                                                   // nothing after: a guess
    sig('2026-12-06T13:00', 'active'),                                                        // the older nameless signal
    { kind: 'ping', lat: 44, lng: -92, at: new Date('2026-12-06T02:00').toISOString() },
  ]
  const ses = U.appSessions(ev)
  eq('one session per open', ses.map(x => [x.app, Math.round((x.e - x.s) / 60000), x.exact]),
    [['Instagram', 25, true], ['TikTok', 30, false], ['Messages', 3, false], ['TikTok', 3, false], ['', 3, false]])
  const by = U.usageByDay(ses)
  eq('a day adds up, by app', [by['2026-12-06'].opens, by['2026-12-06'].mins, by['2026-12-06'].nightMins, by['2026-12-06'].apps[0]], [4, 39, 36, { app: 'TikTok', opens: 2, mins: 33 }])
  eq('exact only when every stretch had its close', [by['2026-12-05'].exact, by['2026-12-06'].exact], [true, false])
  // The point of it: the night is read from the phone, with nothing logged.
  const night = S.findNight(S.buildMarks({ events: [...ev, sig('2026-12-06T11:30', 'open:Instagram')], sessions: U.appSessions([...ev, sig('2026-12-06T11:30', 'open:Instagram')]) }), '2026-12-05', ms('2026-12-06T14:00'))
  eq('up until 4:53 AM, seen from the phone alone', [night.bedMs, night.bedSrc, night.wakeMs, S.isLateNight(night)], [ms('2026-12-06T04:53'), 'phone', ms('2026-12-06T11:30'), true])
  eq('a phone left on is not hours of use', Math.round((U.appSessions([sig('2026-12-06T09:00', 'open:Maps'), sig('2026-12-06T12:00', 'open:Mail')])[0].e - ms('2026-12-06T09:00')) / 60000), 3)
  // A show playing picture-in-picture while other apps are opened over it.
  const pip = U.appSessions([sig('2026-12-07T23:00', 'open:Crunchyroll'), sig('2026-12-07T23:05', 'open:Messages'), sig('2026-12-07T23:07', 'close:Messages'), sig('2026-12-07T23:48', 'close:Crunchyroll')])
  eq('an app runs until its own close, even with others opened over it', pip.map(x => [x.app, Math.round((x.e - x.s) / 60000), x.exact]), [['Crunchyroll', 48, true], ['Messages', 2, true]])
  // A day summed for showing: overlap counted once, video and small hours on their own.
  const dsum = U.daySummary([
    { app: 'Crunchyroll', s: ms('2026-12-07T23:00'), e: ms('2026-12-08T00:40'), exact: true },
    { app: 'Messages', s: ms('2026-12-07T23:10'), e: ms('2026-12-07T23:15'), exact: true },
    { app: 'Claude', s: ms('2026-12-07T09:00'), e: ms('2026-12-07T09:30'), exact: true },
  ], '2026-12-07')
  eq('a show under another app counts once toward the day', [dsum.mins, dsum.videoMins, dsum.opens, dsum.apps.map(a => [a.app, a.mins])], [90, 60, 3, [['Crunchyroll', 60], ['Claude', 30], ['Messages', 5]]])
  eq('the part after midnight belongs to the next day, as night use', (d => [d.mins, d.nightMins])(U.daySummary([{ app: 'Crunchyroll', s: ms('2026-12-07T23:00'), e: ms('2026-12-08T00:40'), exact: true }], '2026-12-08')), [40, 40])
  eq('no data, no line', U.daySummary([], '2026-12-07'), null)
  const phoneDay = (phone) => P.scoreDay({ date: '2026-12-07', moods: [], seen: true, phone })
  eq('far more app-hopping than usual leans up, with the numbers', phoneDay({ opens: 140, videoMins: 0, usualOpens: 60, usualVideo: 0, baseDays: 6 }).why.up, ['Jumping between apps: 140 opens (you usually have about 60)'])
  eq('hours of video lean down', phoneDay({ opens: 20, videoMins: 240, usualOpens: 60, usualVideo: 60, baseDays: 6 }).why.down, ['4h of video'])
  eq('not until there are a few days to compare with', phoneDay({ opens: 140, videoMins: 300, usualOpens: 60, usualVideo: 0, baseDays: 2 }).why, { up: [], down: [] })
  eq('other signals are not app use', U.appSessions([sig('2026-12-06T07:00', 'awake'), sig('2026-12-06T23:00', 'plug')]), [])
}

console.log('\n— what you were listening to —')
{
  const Mu = await load('music.js')
  const uts = (t) => String(Math.floor(ms(t) / 1000))
  const tr = (artist, name, t) => ({ artist: { '#text': artist }, name, date: { uts: uts(t) } })
  const got = Mu.parseRecent({ recenttracks: { '@attr': { totalPages: '3' }, track: [
    { artist: { '#text': 'A' }, name: 'Now', '@attr': { nowplaying: 'true' } },
    tr('Charli', 'Speed Drive', '2026-12-06T02:10'), tr('Charli', 'Speed Drive', '2026-12-06T02:06'), tr('Mitski', 'Nobody', '2026-12-06T14:00'),
    { artist: { '#text': '' }, name: 'No artist', date: { uts: uts('2026-12-06T15:00') } },
  ] } })
  eq('Last.fm’s answer is read: plays, the one playing now, the page count', [got.plays.length, got.now, got.pages], [3, { artist: 'A', track: 'Now' }, 3])
  eq('an error is passed on', Mu.parseRecent({ error: 10, message: 'Invalid API key' }).error, 'Invalid API key')
  eq('one song alone still parses', Mu.parseRecent({ recenttracks: { track: tr('X', 'Y', '2026-12-06T10:00') } }).plays.length, 1)
  const merged = Mu.mergePlays(got.plays, [...got.plays, { at: ms('2026-11-01T10:00'), artist: 'Old', track: 'Song' }], { since: ms('2026-11-20T00:00') })
  eq('merged without repeats, oldest first, old ones dropped', merged.map(p => p.track), ['Speed Drive', 'Speed Drive', 'Nobody'])
  const by = Mu.musicByDay(merged)
  eq('a day’s songs, most played first', [by['2026-12-06'].count, by['2026-12-06'].night, by['2026-12-06'].tracks.map(t => [t.track, t.n])], [3, 2, [['Speed Drive', 2], ['Nobody', 1]]])
  const tags = { 'charli — speed drive': 'manic', 'mitski — nobody': 'depressive' }
  const signs = Mu.songSigns(by['2026-12-06'], tags)
  eq('plays of the songs you tied to a state', [signs.manic, signs.depressive, signs.examples.manic], [2, 1, 'Charli — Speed Drive'])
  const day = (songs, extra = {}) => P.scoreDay({ date: '2026-12-06', moods: [], seen: true, songs, ...extra })
  eq('songs alone lean a day, with the reason shown', [day({ manic: 2, depressive: 0, mixed: 0, apathetic: 0, examples: { manic: 'Charli — Speed Drive' } }).why.up], [['Played 2 manic songs (Charli — Speed Drive)']])
  eq('three plays and a late night make it a manic day', day({ manic: 3, depressive: 0, mixed: 0, apathetic: 0, examples: {} }, { night: { late: true, sleepMins: 300, bedText: '4:00 AM' } }).state, 'manic')
  eq('apathetic songs make an apathetic day', day({ manic: 0, depressive: 0, mixed: 0, apathetic: 4, examples: {} }).state, 'apathetic')
  eq('your own word can be apathetic too', P.scoreDay({ date: '2026-12-06', moods: [4], self: 'apathetic' }).state, 'apathetic')
  const sug = Mu.suggestTags({ '2026-12-01': by['2026-12-06'], '2026-12-02': by['2026-12-06'], '2026-12-03': by['2026-12-06'] }, { '2026-12-01': 'manic', '2026-12-02': 'manic', '2026-12-03': 'stable' }, { 'mitski — nobody': 'depressive' })
  eq('a song that keeps turning up on days you named is offered', sug.map(x => [x.track, x.state, x.days]), [['Speed Drive', 'manic', 2]])
  const pages = []
  const fake = async (url) => { pages.push(new URL(url).searchParams.get('page')); return { json: async () => ({ recenttracks: { '@attr': { totalPages: '2' }, track: [tr('A', 'B' + pages.length, '2026-12-06T10:0' + pages.length)] } }) } }
  const all = await Mu.fetchRecent({ user: 'u', key: 'k', from: ms('2026-12-01T00:00'), fetchImpl: fake })
  eq('every page is fetched', [pages, all.plays.length], [['1', '2'], 2])
  eq('no key, no call', (await Mu.fetchRecent({ user: 'u', key: '' })).error, 'Add your Last.fm username and API key first.')
}

console.log('\n— websites and services —')
{
  const W = await load('web.js')
  const b = (t, root, n = 1) => ({ bucket: new Date(ms(t)).toISOString(), root, n })
  const by = W.webByDay([
    b('2026-12-07T23:00', 'crunchyroll.com', 4), b('2026-12-07T23:05', 'crunchyroll.com', 2), b('2026-12-07T23:10', 'vrv.co', 1),
    b('2026-12-07T23:05', 'googlevideo.com', 9), b('2026-12-07T23:05', 'youtube.com', 2),
    b('2026-12-07T23:00', 'icloud.com', 30), b('2026-12-07T23:20', 'app-measurement.com', 5), b('2026-12-07T23:25', 'doubleclick.net', 5),
    b('2026-12-08T01:30', 'reddit.com', 3), b('2026-12-07T09:00', 'pubmed.ncbi.nlm.nih.gov', 1),
  ])
  const d = by['2026-12-07']
  eq('a service under several names is one line, in five-minute stretches', d.sites.map(s => [s.name, s.mins]), [['Crunchyroll', 15], ['YouTube', 5], ['pubmed.ncbi.nlm.nih.gov', 5]])
  eq('the phone’s own plumbing is left out', [d.mins, W.isNoise('icloud.com'), W.isNoise('crunchyroll.com')], [20, true, false])
  eq('after midnight is counted on its own day, as night use', [by['2026-12-08'].sites[0].name, by['2026-12-08'].nightMins], ['Reddit', 5])
  eq('an unknown site keeps its own name', W.siteName('nytimes.com'), 'nytimes.com')
  eq('rows with no device are one unnamed device', d.devices, [{ name: '', mins: 20 }])
  const dv = (t, root, device) => ({ ...b(t, root), device })
  const two = W.webByDay([
    dv('2026-12-09T10:00', 'reddit.com', 'iPhone'), dv('2026-12-09T10:00', 'reddit.com', 'Laptop'), dv('2026-12-09T10:05', 'nytimes.com', 'Laptop'),
    dv('2026-12-09T10:10', 'icloud.com', 'iPhone'),
  ])['2026-12-09']
  eq('both devices online at once count once toward the day, once toward each device', [two.mins, two.devices], [10, [{ name: 'Laptop', mins: 10 }, { name: 'iPhone', mins: 5 }]])
  eq('a site says which devices it was on', two.sites.map(s => [s.name, s.mins, s.devices]), [['Reddit', 5, ['Laptop', 'iPhone']], ['nytimes.com', 5, ['Laptop']]])
  eq('a device with no name still has something to be called', [W.deviceLabel(''), W.deviceLabel('Laptop')], ['Unnamed device', 'Laptop'])
}

console.log('\n— a check-in Bloom asks for —')
{
  const base = { today: '2026-12-08', now: ms('2026-12-08T10:00'), hour: 10, checkins: [], answered: {}, rules: M.DEFAULT_MIND_RULES }
  eq('up on the phone after midnight: asked the next morning, with the reason', M.nudgeFor({ ...base, phone: { nightMins: 45, videoMins: 0 } }),
    { kind: 'nudge', key: 'nudge:2026-12-08:late', keys: ['nudge:2026-12-08:late'], reason: 'You were on your phone for 45 minutes after midnight.' })
  eq('a long sit of video', M.nudgeFor({ ...base, phone: { nightMins: 0, videoMins: 130 } })?.reason, '2h 10m of video today.')
  eq('back from the gym', M.nudgeFor({ ...base, activity: { title: 'Climbing at Roca', endMs: ms('2026-12-08T09:20') } })?.reason, 'Climbing at Roca.')
  eq('nothing logged by mid-afternoon', M.nudgeFor({ ...base, now: ms('2026-12-08T15:30'), hour: 15 })?.reason, 'Nothing logged yet today.')
  eq('a quiet morning with nothing to go on: no ask', M.nudgeFor(base), null)
  eq('not right after you checked in', M.nudgeFor({ ...base, phone: { nightMins: 45, videoMins: 0 }, checkins: [{ date: '2026-12-08', ts: new Date(ms('2026-12-08T09:00')).toISOString() }] }), null)
  eq('each reason is asked once', M.nudgeFor({ ...base, phone: { nightMins: 45, videoMins: 130 }, answered: { 'nudge:2026-12-08:late': 1 } })?.key, 'nudge:2026-12-08:video')
  eq('"not today" stops them for the day', M.nudgeFor({ ...base, phone: { nightMins: 45, videoMins: 130 }, answered: { 'nudge:2026-12-08:off': 1 } }), null)
  eq('and it can be switched off', M.nudgeFor({ ...base, phone: { nightMins: 45, videoMins: 0 }, rules: { ...M.DEFAULT_MIND_RULES, askCheckins: false } }), null)
  eq('the check-in says what it was about', M.promptAbout({ kind: 'nudge', reason: '2h 10m of video today.' }), '2h 10m of video today.')
}

console.log('\n— up too late for tomorrow, and how healthy it feels —')
{
  const tasks = [{ title: 'Late show', startMs: ms('2026-12-08T01:00') }, { title: 'Rise and Shine', startMs: ms('2026-12-08T07:00') }, { title: 'Work', startMs: ms('2026-12-08T09:10') }]
  const plan = M.sleepPlan({ tasks, date: '2026-12-08', needHours: 8, fmt: () => '7:00 AM' })
  eq('asleep by eight hours before the first thing of the morning', [plan.title, plan.firstStart, plan.bedBy], ['Rise and Shine', ms('2026-12-08T07:00'), ms('2026-12-07T23:00')])
  eq('no morning plans, no deadline', M.sleepPlan({ tasks: [{ title: 'Dinner', startMs: ms('2026-12-08T18:00') }], date: '2026-12-08' }), null)
  const late = M.nudgeFor({ today: '2026-12-08', now: ms('2026-12-08T01:30'), hour: 1, checkins: [{ date: '2026-12-08', ts: new Date(ms('2026-12-08T01:00')).toISOString() }], plan, answered: { 'nudge:2026-12-08:off': 1 }, rules: M.DEFAULT_MIND_RULES })
  eq('still up past it: Bloom asks to talk, whatever else it asked today', [late.key, late.talk, late.reason], ['nudge:2026-12-08:bed', true, 'Rise and Shine is at 7:00 AM. If you slept right now you’d get 5h 30m.'])
  eq('once a night', M.nudgeFor({ today: '2026-12-08', now: ms('2026-12-08T01:30'), hour: 1, plan, answered: { 'nudge:2026-12-08:bed': 1 }, rules: M.DEFAULT_MIND_RULES }), null)
  eq('before the deadline: nothing', M.nudgeFor({ today: '2026-12-07', now: ms('2026-12-07T22:00'), hour: 22, checkins: [{ date: '2026-12-07', ts: new Date(ms('2026-12-07T21:00')).toISOString() }], plan, rules: M.DEFAULT_MIND_RULES }), null)
  const felt = (feels) => P.scoreDay({ date: '2026-12-07', moods: feels.map(x => x.mood), feels })
  eq('high but unhealthy leans high', felt([{ mood: 4.6, health: 1.5 }]).why.up.includes('Felt high but unhealthy'), true)
  eq('low and unhealthy leans low', felt([{ mood: 1.8, health: 2 }]).why.down.includes('Felt low and unhealthy'), true)
  eq('high and healthy is just a good day', felt([{ mood: 4.6, health: 4.5 }]).why.up.includes('Felt high but unhealthy'), false)
  eq('both in one day is mixed', felt([{ mood: 4.8, health: 1 }, { mood: 1.5, health: 1.5 }]).state, 'mixed')
}

console.log('\n— the layers under a task —')
{
  const L = await load('dayLayers.js')
  const ci = (t, mood, health) => ({ ts: new Date(ms(t)).toISOString(), mood: Math.round(mood), moodFine: mood, ...(health != null ? { health } : {}) })
  const day = [ci('2026-12-07T09:00', 4.6, 1.5), ci('2026-12-07T13:00', 3), ci('2026-12-07T21:00', 1.4, 2)]
  eq('between two check-ins you were between them', Math.round(L.moodAt(day, ms('2026-12-07T11:00')).mood * 10) / 10, 3.8)
  eq('a check-in speaks for the hours around it, not the whole day', [Math.round(L.moodAt(day, ms('2026-12-07T17:30')).mood * 10) / 10, L.moodAt(day, ms('2026-12-08T09:00'))], [2.1, null])
  const look = L.taskLook({ startMs: ms('2026-12-07T09:00'), endMs: ms('2026-12-07T13:00') }, day)
  eq('a task is light where you were high and settles as you came down', [look.from, look.to], ['rgba(255,255,255,0.400)', 'rgba(255,255,255,0.000)'])
  eq('a high that felt unhealthy is spiky', L.taskLook({ startMs: ms('2026-12-07T08:30'), endMs: ms('2026-12-07T09:30') }, day).shape, 'spiky')
  const low = L.taskLook({ startMs: ms('2026-12-07T20:30'), endMs: ms('2026-12-07T21:30') }, day)
  eq('a low that felt unhealthy is dark and drippy', [low.shape, low.to.startsWith('rgba(22,26,48')], ['drippy', true])
  eq('healthy or unsaid: the plain pill', L.taskLook({ startMs: ms('2026-12-07T12:45'), endMs: ms('2026-12-07T13:15') }, day).shape, null)
  // One check-in is not a flat film: deepest at the moment, thinning away from it.
  const lone = [{ ts: new Date(ms('2026-12-07T21:00')).toISOString(), mood: 1 }]
  const at = (h) => L.toneAt(lone, ms('2026-12-07T' + h))
  eq('a lone low check-in is darkest at its own moment', at('21:00') === -1 && at('19:00') > -1 && at('19:00') < 0 && at('17:00') > at('19:00'), true)
  eq('and gone five hours away', at('15:30'), 0)
  const lk = L.taskLook({ startMs: ms('2026-12-07T19:00'), endMs: ms('2026-12-07T21:00') }, lone)
  eq('so a task near it carries a real gradient', lk.tones[0] > lk.tones[lk.tones.length - 1] && new Set(lk.tones).size >= 5, true)
  eq('drawn as one', /^linear-gradient\(to bottom, rgba\(.+ 0%, .+ 100%\)$/.test(L.veilCss(lk, 1)), true)
  eq('nothing logged near it: untouched', L.taskLook({ startMs: ms('2026-12-09T10:00'), endMs: ms('2026-12-09T11:00') }, day), null)
  const lay = L.layersFor({ startMs: ms('2026-12-07T21:00'), endMs: ms('2026-12-07T23:00') }, {
    sessions: [{ app: 'Crunchyroll', s: ms('2026-12-07T21:30'), e: ms('2026-12-07T23:55') }, { app: 'Messages', s: ms('2026-12-07T22:10'), e: ms('2026-12-07T22:14') }, { app: 'Claude', s: ms('2026-12-07T09:00'), e: ms('2026-12-07T09:30') }],
    plays: [{ at: ms('2026-12-07T21:05'), track: 'Nobody', artist: 'Mitski' }, { at: ms('2026-12-07T21:09'), track: 'Speed Drive', artist: 'Charli' }, { at: ms('2026-12-07T08:00'), track: 'x', artist: 'y' }],
  })
  eq('what was on through it', [lay.apps, lay.songs, lay.song.track], [[{ app: 'Crunchyroll', mins: 90 }, { app: 'Messages', mins: 4 }], 2, 'Nobody'])
  eq('a container block gets the same outlines, in percentages', [L.bandClip('spiky').startsWith('polygon(0px 0.0%, 7px 8.3%'), /calc\(100% - 20px\)/.test(L.bandClip("drippy")) && /calc\(100% - 0.0px\)/.test(L.bandClip("drippy")), L.bandClip(null)], [true, true, ''])
  eq('the outlines are real paths', [L.pillPath('spiky', 52, 90).startsWith('M0.0 0.0 L5.0'), L.pillPath('drippy', 52, 90).startsWith('M0 26 A26 26'), L.pillPath(null, 52, 90)], [true, true, ''])
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
