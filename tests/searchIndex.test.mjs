// Search covers everything written or logged, not just task titles.
const S = await import('../src/lib/searchIndex.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }
const rows = S.buildIndex({
  commitments: [{ id: 'c1', text: 'IMM 5100: Chapter 14', date: '2026-12-08', description: 'Allergic diseases; Dr. Harlan', subtasks: [{ text: 'read section on mast cells' }], person: 'Felix Lane', location: { name: 'Harborview Building' }, cat: 'class' }],
  recurring: [{ id: 'r1', label: '7:15 AM — Walk Prince', note: 'bring treats' }],
  events: [{ label: 'Holiday trip', startDate: '2026-12-20' }],
  log: [{ label: 'Laundry', date: '2026-12-01' }],
  journal: [{ at: '2026-12-08T20:44:00Z', text: 'T cell subsets figure: Tfh Bcl-6 → IL-21; Th17 RORγt → IL-17a. O\'Shea and Paul, Science 2010', place: 'Harborview Building' }],
  dayNotes: { '2026-12-05': 'flare started, took ibuprofen' },
  thoughts: [{ text: 'idea: move sticky notes on the board', createdAt: '2026-12-05T10:00:00Z' }],
  notes: 'grocery list\n\nask HR about benefits',
  checkins: [{ ts: '2026-12-08T15:53:00Z', date: '2026-12-08', note: 'overslept and felt behind', emotions: ['anxiety'] }],
  episodes: [{ effectId: 'fx-migraine', start: '2026-12-06T12:00:00Z', note: 'left side, aura' }],
  effects: [{ id: 'fx-migraine', name: 'Migraine' }],
  timeLogs: [{ title: 'Climbing at Summit', date: '2026-12-07' }],
  papers: [{ title: 'Dendritic cell subsets in CLL', authors: 'Smith J', notes: 'spectral panel idea' }],
  places: [{ name: 'Summit Climbing & Fitness', kind: 'exercise' }],
  emotionName: (id) => ({ anxiety: 'Anxiety' }[id]),
})
const find = (q) => S.searchIndex(rows, q).map(r => r.kind)
eq('a figure described in the thought journal is found by what is in it', [find('Bcl-6'), find('rorγt il-17'), find('oshea')[0] ?? null, find("o'shea science")], [['Thought journal'], ['Thought journal'], null, ['Thought journal']])
eq('a task is found by its description, a subtask, who it was with, where, its label', [find('harlan'), find('mast cells'), find('felix'), find('harborview').sort(), find('class')], [['Task'], ['Task'], ['Task'], ['Task', 'Thought journal'], ['Task']])
eq('and so is everything else', [find('treats'), find('holiday'), find('laundry'), find('ibuprofen'), find('sticky'), find('benefits'), find('overslept'), find('anxiety'), find('aura'), find('migraine'), find('summit').sort(), find('spectral')],
  [['Repeating'], ['Event'], ['Done'], ['Day note'], ['Thought'], ['Note'], ['Check-in'], ['Check-in'], ['Condition'], ['Condition'], ['Place', 'Time logged'], ['Paper']])
eq('every word has to be there, in any order', [find('science tfh').length, find('tfh laundry').length], [1, 0])
eq('the snippet shows the words around the match', /…?T cell subsets figure: Tfh Bcl-6/.test(S.searchIndex(rows, 'bcl-6')[0].snippet), true)

// The app itself is searchable: every page and setting, by words you would type.
{
  const { APP_MAP } = await import('../src/lib/appMap.js')
  const fs = await import('node:fs')
  const all = S.buildIndex({ app: APP_MAP, commitments: [{ text: 'Email IT about dns at work', date: '2026-12-08' }] })
  const top = (q) => { const r = S.searchIndex(all, q)[0]; return r ? [r.title, r.go] : null }
  eq('"dns" finds where the NextDNS key goes, ahead of a task that mentions it', [top('dns'), S.searchIndex(all, 'dns').map(r => r.kind)],
    [['Websites (NextDNS)', { settings: 'connections', focus: 'web' }], ['Setting', 'Task']])
  eq('it says where the place is', S.searchIndex(all, 'api key')[0].snippet, 'Settings → Connections → Websites')
  eq('words that are not on screen still find the place',
    [top('spotify')[0], top('owntracks')[0], top('font')[0], top('sign out')[0], top('mantra')[0], top('backup')[0], top('notifications')[0], top('screen time')?.[0] != null],
    ['Music (ListenBrainz)', 'Location & phone signals', 'Look', 'Account', 'Morning & night', 'Saved versions', 'Reminders', true])
  eq('a group inside the card opens the card at that group', top('sleep hours'), ['Sleep & evenings', { mind: 'night' }])
  eq('Saved tasks is found by its name and by the old one, and is not mixed up with the editor rows', [top('saved tasks'), top('task menu'), top('templates'), top('editor rows')],
    [['Saved tasks', { tab: 'taskmenu' }], ['Saved tasks', { tab: 'taskmenu' }], ['Saved tasks', { tab: 'taskmenu' }], ['Task editor rows', { settings: 'taskmenu' }]])
  // Nothing in the app is left out of the map: every Settings section, every
  // page and every Insights view named in the code has a row that opens it.
  const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  const sections = [...app.matchAll(/settingsTab==='([a-z]+)'/g)].map(m => m[1]).filter(id => id !== 'more' && id !== 'artstudio')
  const tabs = [...app.matchAll(/\{ id:'([a-z]+)',\s+label:'/g)].map(m => m[1])
  const views = [...fs.readFileSync(new URL('../src/components/Informatics.jsx', import.meta.url), 'utf8').matchAll(/\{ id: '([a-z]+)',\s+title: /g)].map(m => m[1])
  const has = (f) => APP_MAP.some(f)
  eq('every Settings section is in the map', [sections.length > 8, sections.filter(id => !has(a => a.go.settings === id))], [true, []])
  eq('every page is in the map', [tabs.length >= 10, tabs.filter(id => !has(a => a.go.tab === id && !a.go.view))], [true, []])
  eq('every Insights view is in the map', [views.length >= 11, views.filter(id => !has(a => a.go.view === id))], [true, []])
  const groups = [...fs.readFileSync(new URL('../src/components/Mind.jsx', import.meta.url), 'utf8').matchAll(/<Section id="([a-z]+)"/g)].map(m => m[1])
  eq('every group of the card’s settings is in the map', groups.filter(id => !has(a => a.go.mind === id || a.go.focus === id)), [])
}
{
  const Wb = await import('../src/lib/web.js').catch(() => null)
  if (Wb) {
    eq('a failed read is said in plain words', [/isn’t a key/.test(Wb.webErrorWords("Failed to construct 'Request': 'headers' of 'RequestInit' (Argument 2) is not a valid ByteString")), /refused the API key/.test(Wb.webErrorWords('NextDNS answered 403: {}')), Wb.webErrorWords('something new')], [true, true, 'something new'])
    eq('and the connection has one word for how it is', [Wb.webStatus(null).word, Wb.webStatus({ last_error: 'x' }).word, Wb.webStatus({}).word, Wb.webStatus({ last_ok: '2026-12-09T05:00:00Z' }).word], ['Not connected', 'Needs a look', 'Saved, waiting for first read', 'Connected'])
  } else { fail++; console.log('  FAIL web.js could not be loaded') }
}
// Steps inside a step are kept apart from the task. Each is found as its own
// record, on the days it was ticked, without adding to the task around it.
{
  const A = await import('../src/lib/ask.js')
  const data = {
    recurring: [{ id: 'r9', label: '8:00 AM — Open the lab', durationMins: 30, subtasks: [{ id: 's1', text: 'Check freezers' }] }],
    commitments: [{ id: 'c9', text: 'Pack the kit', date: '2026-12-07', durationMins: 60, subtasks: [{ id: 'p1', text: 'Labels' }] }],
    stepTimes: { subs: {
      r9: { s1: [{ id: 'n1', text: 'Read the gauge', note: 'second shelf sticks', day: '2026-12-01', reuse: 'future' }, { id: 'n4', text: 'Old valve', gone: '2026-12-03' }, { id: 'n5', text: 'Never did this', gone: '2026-12-03' }],
        n1: [{ id: 'n2', text: 'Write it down' }], n2: [{ id: 'n3', text: 'Initial the sheet' }, { id: 'n1', text: 'Loop back' }] },
      'occ-r9-2026-12-05': { s1: [{ id: 'n1b', text: 'read the  gauge' }] },
      c9: { p1: [{ id: 'q1', text: 'Print spares' }] },
      deleted: { z: [{ id: 'z1', text: 'Orphan step' }] },
    } },
    completions: { '2026-12-02_r9~s1/n1': true, '2026-12-04_r9~s1/n1': false, '2026-12-05_occ-r9-2026-12-05~s1/n1b': true, '2026-12-05_r9~s1/n1': true, '2026-12-05_r9~n2/n3': true, '2026-12-02_r9~s1/n4': true, '2026-12-05_r9': true },
  }
  const all = S.buildIndex(data), before = JSON.stringify(data)
  const got = (q) => S.searchIndex(all, q).map(r => [r.kind, r.date, r.title])
  eq('a step inside a step is a row on each day it was ticked, once per day across copies', got('gauge'), [['Done', '2026-12-05', 'Read the gauge'], ['Done', '2026-12-02', 'Read the gauge']])
  eq('its note is found', got('shelf sticks').length, 2)
  eq('three steps deep, with what it sits inside and its own ids', (({ date, done, within, taskId, stepId, id }) => ({ date, done, within, taskId, stepId, id }))(S.searchIndex(all, 'initial sheet')[0]),
    { date: '2026-12-05', done: true, within: ['8:00 AM — Open the lab', 'Check freezers', 'Read the gauge', 'Write it down'], taskId: 'r9', stepId: 'n2', id: 'n3' })
  eq('its own tick, not its parent\'s or the task\'s', got('write down'), [['Step', '', 'Write it down']])
  eq('one never ticked on a one-off is on that day, not done', got('spares'), [['Step', '2026-12-07', 'Print spares']])
  eq('one taken off keeps the day it was ticked; never ticked, or its task deleted, is left out', [got('valve'), got('never'), got('orphan')], [[['Done', '2026-12-02', 'Old valve']], [], []])
  eq('steps that loop still end', got('loop back').length, 1)
  eq('the task and its own step are each found once, steps inside are not added to them', [got('open lab').length, got('freezers').length, got('pack kit').length], [1, 1, 1])
  const now = new Date('2026-12-08T15:00:00').getTime()
  eq('no time is added for steps', [all.reduce((n, r) => n + (r.mins || 0), 0), A.answer('how long did I pack the kit', { rows: all, now }).text], [60, '1h 0m across 1 recorded time matching “pack kit”.'])
  eq('the question box finds the last time', /Dec 5: Read the gauge/.test(A.answer('when did I last read the gauge', { rows: all, now }).text), true)
  eq('nothing saved is changed', JSON.stringify(data), before)
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
