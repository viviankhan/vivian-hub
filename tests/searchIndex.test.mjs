// Search covers everything written or logged, not just task titles.
const S = await import('../src/lib/searchIndex.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }
const rows = S.buildIndex({
  commitments: [{ id: 'c1', text: 'IMM 5100: Chapter 14', date: '2026-12-08', description: 'Allergic diseases; Dr. Knoop', subtasks: [{ text: 'read section on mast cells' }], person: 'Jacob Ray', location: { name: 'Guggenheim Building' }, cat: 'class' }],
  recurring: [{ id: 'r1', label: '7:15 AM — Walk Prince', note: 'bring treats' }],
  events: [{ label: 'Holiday trip', startDate: '2026-12-20' }],
  log: [{ label: 'Laundry', date: '2026-12-01' }],
  journal: [{ at: '2026-12-08T20:44:00Z', text: 'T cell subsets figure: Tfh Bcl-6 → IL-21; Th17 RORγt → IL-17a. O\'Shea and Paul, Science 2010', place: 'Guggenheim Building' }],
  dayNotes: { '2026-12-05': 'flare started, took prednisone' },
  thoughts: [{ text: 'idea: move sticky notes on the board', createdAt: '2026-12-05T10:00:00Z' }],
  notes: 'grocery list\n\nask HR about benefits',
  checkins: [{ ts: '2026-12-08T15:53:00Z', date: '2026-12-08', note: 'overslept and felt behind', emotions: ['anxiety'] }],
  episodes: [{ effectId: 'fx-migraine', start: '2026-12-06T12:00:00Z', note: 'left side, aura' }],
  effects: [{ id: 'fx-migraine', name: 'Migraine' }],
  timeLogs: [{ title: 'Climbing at Roca', date: '2026-12-07' }],
  papers: [{ title: 'Dendritic cell subsets in CLL', authors: 'Smith J', notes: 'spectral panel idea' }],
  places: [{ name: 'Roca Climbing & Fitness', kind: 'exercise' }],
  emotionName: (id) => ({ anxiety: 'Anxiety' }[id]),
})
const find = (q) => S.searchIndex(rows, q).map(r => r.kind)
eq('a figure described in the thought journal is found by what is in it', [find('Bcl-6'), find('rorγt il-17'), find('oshea')[0] ?? null, find("o'shea science")], [['Thought journal'], ['Thought journal'], null, ['Thought journal']])
eq('a task is found by its description, a subtask, who it was with, where, its label', [find('knoop'), find('mast cells'), find('jacob'), find('guggenheim').sort(), find('class')], [['Task'], ['Task'], ['Task'], ['Task', 'Thought journal'], ['Task']])
eq('and so is everything else', [find('treats'), find('holiday'), find('laundry'), find('prednisone'), find('sticky'), find('benefits'), find('overslept'), find('anxiety'), find('aura'), find('migraine'), find('roca').sort(), find('spectral')],
  [['Repeating'], ['Event'], ['Done'], ['Day note'], ['Thought'], ['Note'], ['Check-in'], ['Check-in'], ['Condition'], ['Condition'], ['Place', 'Time logged'], ['Paper']])
eq('every word has to be there, in any order', [find('science tfh').length, find('tfh laundry').length], [1, 0])
eq('the snippet shows the words around the match', /…?T cell subsets figure: Tfh Bcl-6/.test(S.searchIndex(rows, 'bcl-6')[0].snippet), true)
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
