// Friday, Dec 11: what broke the day, each as a check that has to pass
// before an update goes out.
//  1. A task saved at midnight and then moved to noon slid the whole day
//     twelve hours later (lib/slideDay.js isJump, pushOutTargets).
//  2. Sleep started at 1:35 pushed the morning, the drive and Work later
//     (isSleepItem).
//  3. The time picker at 1 AM opened on AM, so 12 meant midnight
//     (lib/wheelStart.js).
//  4. The day is put back once (lib/fridayRepair.js).
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const S = await import(resolve(REPO, 'src/lib/slideDay.js'))
const W = await import(resolve(REPO, 'src/lib/wheelStart.js'))
const R = await import(resolve(REPO, 'src/lib/fridayRepair.js'))
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const at = (h, m = 0) => h * 60 + m

// Friday as planned before 1 AM.
const friday = () => [
  { id: 'rise', mins: at(7), dur: 30 },
  { id: 'morning', mins: at(7), dur: 50, isBlock: true },
  { id: 'prince', mins: at(7, 30), dur: 30 },
  { id: 'breakfast', mins: at(8), dur: 15 },
  { id: 'drive', mins: at(8, 15), dur: 5, trip: true },
  { id: 'bus', mins: at(8, 20), dur: 30, trip: true },
  { id: 'work', mins: at(8, 50), dur: 550, isBlock: true },
  { id: 'clockin', mins: at(8, 50), dur: 5 },
  { id: 'comps', mins: at(8, 50), dur: 60 },
  { id: 'flow', mins: at(9, 50), dur: 285, busy: true },
  { id: 'seminar', mins: at(11), dur: 60, keeps: true },
  { id: 'export', mins: at(14, 35), dur: 30 },
  { id: 'lunch', mins: at(15, 5), dur: 20 },
  { id: 'baustin', mins: at(15, 30), dur: 30, keeps: true },
  { id: 'pubwalk', mins: at(16), dur: 10, trip: true },
  { id: 'happy', mins: at(16, 10), dur: 50, keeps: true },
  { id: 'busHome', mins: at(17), dur: 25, trip: true },
  { id: 'driveHome', mins: at(17, 25), dur: 10, trip: true },
  { id: 'afterwork', mins: at(17, 45), dur: 255, isBlock: true },
]

// 1. The Q&A lunch, saved at midnight, is moved to noon.
{
  eq('midnight to noon is a new place, not running late', S.isJump(0, at(12)), true)
  eq('more than three hours later is a new place', S.isJump(at(9), at(13)), true)
  eq('20 minutes late is running late', S.isJump(at(8, 20), at(8, 40)), false)
  eq('three hours late is still running late', S.isJump(at(9), at(12)), false)
  eq('moved earlier is never a jump', S.isJump(at(14), at(9)), false)
  const t = S.pushOutTargets(friday(), { pivotId: 'qa', start: at(12), dur: 90 })
  eq('nothing starts between 12:00 and 1:30, so nothing moves (the morning stays in the morning)', t, {})
}
{
  // Moved onto tasks: only those make room, in order, stepping past pinned things.
  const items = [
    { id: 'a', mins: at(15), dur: 20 },
    { id: 'b', mins: at(15, 20), dur: 10 },
    { id: 'baustin', mins: at(15, 30), dur: 30, keeps: true },
    { id: 'c', mins: at(17), dur: 15 },
    { id: 'early', mins: at(9), dur: 30 },
  ]
  const t = S.pushOutTargets(items, { pivotId: 'x', start: at(15), dur: 15 })
  eq('a would end on Baustin, so it goes after it', t.a, at(16))
  eq('b follows a', t.b, at(16, 20))
  eq('c is well after: stays', t.c, undefined)
  eq('the morning is never touched', t.early, undefined)
  eq('Baustin is pinned: never moves', t.baustin, undefined)
}
{
  // Running 20 minutes late still slides the rest, as before.
  const items = friday()
  const ids = S.followersOf(items, { from: at(8, 15), pivotId: 'drive' })
  const t = S.slideTargets(items, ids, 20)
  eq('20 late: the bus slides 20', t.bus, at(8, 40))
  eq('20 late: Work slides 20', t.work, at(9, 10))
  eq('20 late: the seminar stays', t.seminar, undefined)
}

// 2. Sleep started later moves nothing after it.
{
  eq('Sleep is sleep', S.isSleepItem({ title: 'Sleep' }), true)
  eq('Sleep with its time in front is sleep', S.isSleepItem({ label: '12:10 AM — Sleep' }), true)
  eq('Wind down is not sleep', S.isSleepItem({ title: 'Wind down', cat: 'sleep' }), false)
  eq('Rise and Shine is not sleep', S.isSleepItem({ title: 'Rise and Shine' }), false)
}

// 3. The time picker at night.
{
  const night = new Date(2026, 11, 11, 1, 24)
  const day = new Date(2026, 11, 11, 14, 2)
  eq('at 1:24 AM the wheel opens on 9:00 AM', W.wheelStart(night), '09:00')
  eq('at 2:02 PM the wheel opens on now', W.wheelStart(day), '14:00')
  eq('at 6:00 AM the wheel opens on now', W.wheelStart(new Date(2026, 11, 11, 6, 0)), '06:00')
}

// 4. Putting Friday back.
const broken = () => [
  { id: 'occ-r-1796883060000-2026-12-11', text: 'Sleep', date: '2026-12-11', time: '01:35', durationMins: 410 },
  { id: 'c-1796941800002-buf1', text: 'Bus to work', date: '2026-12-11', time: '08:20', durationMins: 30 },
  { id: 'c-1796763422469-y9bs', text: 'Lunch & Special Q&A session', date: '2026-12-11', time: '12:00', durationMins: 90 },
  { id: 'c-1796941800001-drf1', text: 'Drive to the lot', date: '2026-12-11', time: '21:40', durationMins: 5 },
  { id: 'c-1796941800003-lnf1', text: 'Lunch', date: '2026-12-12', time: null, durationMins: 20 },
  { id: 'c-1796935500002-wpub', text: 'Walk to the Irish pub', date: '2026-12-12', time: null, durationMins: 10 },
  { id: 'c-1796941800004-bhf1', text: 'Bus to the lot', date: '2026-12-12', time: null, durationMins: 25 },
  { id: 'c-1796941800005-dhf1', text: 'Drive home', date: '2026-12-12', time: null, durationMins: 10 },
  { id: 'shifted-r-1791211678466-1796973855106', text: 'Check email', date: '2026-12-12', time: null },
  { id: 'shifted-r-labwk-fri-export-1796973855106', text: 'Export', date: '2026-12-12', time: null },
]
const brokenMoves = () => ({
  removed: ['r-labwk-fri-export', 'r-1791211678466', 'r-1796782629181'],
  shifts: { 'r-1785200352117': 1255, 'r-1785202300408': 1285, 'r-1788493242318': 1385, 'r-1791211678466': 915, 'r-1796277592646': 1225, 'r-1796750889381': 1390, 'r-1796782629181': 1300, 'r-afterwork': 1160, 'r-blk-morning': 1225, 'r-clockin-tuefri': 525, 'r-labwk-fri-export': 885, 'r-work-tuefri': 1340 },
})
{
  const p = R.fridayRepairPlan(broken(), brokenMoves(), '2026-12-11')
  const u = Object.fromEntries(p.updates.map(x => [x.id, x.changes]))
  eq('drive to the lot back at 8:15', u['c-1796941800001-drf1'], { date: '2026-12-11', time: '08:15' })
  eq('lunch back on Friday at 3:05', u['c-1796941800003-lnf1'], { date: '2026-12-11', time: '15:05' })
  eq('walk to the pub back at 4:00', u['c-1796935500002-wpub'], { date: '2026-12-11', time: '16:00' })
  eq('bus to the lot back at 5:00', u['c-1796941800004-bhf1'], { date: '2026-12-11', time: '17:00' })
  eq('drive home back at 5:25', u['c-1796941800005-dhf1'], { date: '2026-12-11', time: '17:25' })
  eq('sleep ends at 7:00', u['occ-r-1796883060000-2026-12-11'], { durationMins: 325 })
  eq('her own edits stay: bus to work and the Q&A lunch are not touched', [u['c-1796941800002-buf1'], u['c-1796763422469-y9bs']], [undefined, undefined])
  eq('the two copies on Saturday go', p.deletes, ['shifted-r-1791211678466-1796973855106', 'shifted-r-labwk-fri-export-1796973855106'])
  eq('Rise and Shine back at 7:00', p.moves.shifts['r-1796277592646'], 420)
  eq('Work back at 8:50, when the bus gets in', p.moves.shifts['r-work-tuefri'], 530)
  eq('export, check email and meds are back on Friday', p.moves.removed, [])
  // The repaired day has no clashes left between unpinned things.
  const s = p.moves.shifts
  const day = [
    ['Rise', s['r-1796277592646'], 30], ['Walk Prince', s['r-1785200352117'], 30], ['Breakfast', s['r-1785202300408'], 15],
    ['Drive to the lot', 495, 5], ['Bus to work', 500, 30], ['Export', s['r-labwk-fri-export'], 30],
    ['Lunch', 905, 20], ['Baustin', 930, 30], ['Walk to pub', 960, 10], ['Happy hour', 970, 50],
    ['Bus to the lot', 1020, 25], ['Drive home', 1045, 10], ['Check email', s['r-1791211678466'], 15],
  ].sort((a, b) => a[1] - b[1])
  const clashes = []
  for (let i = 1; i < day.length; i++) if (day[i][1] < day[i - 1][1] + day[i - 1][2]) clashes.push(day[i - 1][0] + ' / ' + day[i][0])
  eq('no two of these overlap', clashes, [])
}
{
  eq('nothing to do once Friday is over', R.fridayRepairPlan(broken(), brokenMoves(), '2026-12-12'), null)
  const fixed = broken().map(c => c.id === 'c-1796941800003-lnf1' ? { ...c, date: '2026-12-11', time: '13:00' } : c)
  const p = R.fridayRepairPlan(fixed, brokenMoves(), '2026-12-11')
  eq('lunch she moved herself is left alone', p.updates.some(x => x.id === 'c-1796941800003-lnf1'), false)
  const okMoves = { removed: [], shifts: { 'r-1796277592646': 420, 'r-work-tuefri': 530 } }
  eq('a day already put right is not reset', R.fridayRepairPlan([], okMoves, '2026-12-11'), null)
}

if (fail) process.exit(1)

{
  const rows = [...broken(), { id: 'seminar', date: R.FRIDAY, text: 'From Academia to Industry — A Seminar', time: null },
    { id: 'another-day', date: '2026-12-12', text: 'From Academia to Industry', time: null }]
  eq('the seminar gets its missing time and the Q&A lunch keeps noon', R.fridayEventPins(rows, {}), [
    { id: 'seminar', changes: { time: '11:00', fixed: true } },
    { id: 'c-1796763422469-y9bs', changes: { fixed: true } },
  ])
  rows.find(row => row.id === 'seminar').time = '11:15'
  eq('an explicitly chosen time is kept and already fixed events are left alone', R.fridayEventPins(rows, {
    'c-1796763422469-y9bs': { fixed: true },
  }), [{ id: 'seminar', changes: { fixed: true } }, { id: 'c-1796763422469-y9bs', changes: {} }])
}
console.log(`\n${pass} passed, ${fail} failed`)
