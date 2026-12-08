// Unit test for lib/during.js: "happens during this". The task you name it on
// hosts; what's named sits inside it and takes its length.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const { cleanDuring, matchesDuring, duringPairs, duringOpen, applyDuring } = await import(resolve(REPO, 'src/lib/during.js'))

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const pairs = (items) => [...duringPairs(items)].sort()
const t = (id, title, mins, dur, during) => ({ id, title, mins, dur, ...(during ? { during } : {}) })

eq('names are trimmed and not repeated', cleanDuring([' MCAT ', 'mcat', '', null, 'Podcast']), ['MCAT', 'Podcast'])
eq('a title that starts with the name matches', matchesDuring('MCAT morning walk: Dot structures', 'mcat morning walk'), true)
eq('only whole words count', matchesDuring('MCATS review', 'MCAT'), false)
eq('a different start does not match', matchesDuring('MCAT lunch reading', 'MCAT morning walk'), false)

const am = t('walk-am', 'Walk Prince', 435, 30, ['MCAT morning walk'])
const pm = t('walk-pm', 'Walk Prince', 1110, 30, ['MCAT night walk'])
eq('the longer session still sits inside the walk it was named on',
  pairs([am, t('m', 'MCAT morning walk: Dot structures', 514, 52)]), [['m', 'walk-am']])
eq('morning and night sessions go to their own walks; lunch reading stays out',
  pairs([am, pm, t('m', 'MCAT morning walk: A', 437, 30), t('l', 'MCAT lunch reading: A', 690, 24), t('n', 'MCAT night walk: A', 1180, 29)]),
  [['m', 'walk-am'], ['n', 'walk-pm']])
eq('two walks carrying the same name: the nearer one takes it',
  pairs([{ ...am, during: ['MCAT'] }, { ...pm, during: ['MCAT'] }, t('n', 'MCAT night walk', 1150, 30)]), [['n', 'walk-pm']])
eq('nothing further than the reach is taken',
  pairs([{ ...am, during: ['MCAT'] }, t('q', 'MCAT dinner quiz', 1333, 37)]), [])
eq('a time block never hosts or rides',
  pairs([{ ...am, isBlock: true }, t('m', 'MCAT morning walk', 437, 30)]), [])
eq('no names, no pairs', pairs([t('a', 'Walk Prince', 435, 30), t('m', 'MCAT morning walk', 437, 30)]), [])

eq('a name nothing has filled yet is still open',
  duringOpen([am, pm, t('m', 'MCAT morning walk: A', 437, 30)], duringPairs([am, pm, t('m', 'MCAT morning walk: A', 437, 30)])),
  [{ hostId: 'walk-pm', name: 'MCAT night walk' }])

// Insights: the shared minutes are counted once, on the session, at the walk's length.
const rec = [{ id: 'walk-am', label: '7:15 AM — Walk Prince', days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'], durationMins: 30, during: ['MCAT morning walk'] }]
const com = [{ id: 'c-mcat-1', text: 'MCAT morning walk: Dot structures', date: '2026-12-08', time: '08:34:00', durationMins: 35, cat: 'study', done: true }]
const slim = (es) => es.map(e => [e.date, e.title, e.mins, e.cat])
eq('a session that never went through the log is added at the walk\'s length, and the walk is not counted twice',
  slim(applyDuring([{ date: '2026-12-08', mins: 30, cat: 'personal', title: 'Walk Prince' }], { commitments: com, recurringTasks: rec })),
  [['2026-12-08', 'Walk Prince', 0, 'personal'], ['2026-12-08', 'MCAT morning walk: Dot structures', 30, 'study']])
eq('a session already in the list takes the walk\'s length, and logs the walk that was never ticked',
  slim(applyDuring([{ date: '2026-12-08', mins: 35, cat: 'study', title: 'MCAT morning walk: Dot structures' }], { commitments: com, recurringTasks: [{ ...rec[0], cat: 'personal' }] })),
  [['2026-12-08', 'MCAT morning walk: Dot structures', 30, 'study'], ['2026-12-08', 'Walk Prince', 0, 'personal']])
eq('a weekend session has no weekday walk to sit in, so nothing changes',
  slim(applyDuring([], { commitments: [{ ...com[0], date: '2026-12-12' }], recurringTasks: rec })), [])
eq('with nothing declared the entries come back as they were',
  slim(applyDuring([{ date: '2026-12-08', mins: 35, cat: 'study', title: 'X' }], { commitments: com, recurringTasks: [{ ...rec[0], during: [] }] })),
  [['2026-12-08', 'X', 35, 'study']])

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
