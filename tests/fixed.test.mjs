// The Fixed tag from context clues, and what a new fixed thing replaces.
const F = await import('../src/lib/fixed.js'); const S = await import('../src/lib/sameEvent.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }
console.log('— is it fixed? —')
eq('the switch wins over the label', [F.isFixed({ fixed: false, tag: 'meeting' }), F.isFixed({ fixed: true, tag: 'personal' })], [false, true])
eq('untouched: classes and meetings are, chores are not', [F.isFixed({ tag: 'class' }), F.isFixed({ tag: 'personal' })], [true, false])
console.log('— context clues —')
eq('by label', F.guessFixed({ title: 'Anything', cats: ['meeting'] }), true)
eq('by name', ['Weyand Lab Meeting', 'Immunology WIP Seminar Series', 'Mayo Clinic Rochester Holiday Reception', 'Dentist appointment', 'CTI'].map(t => F.guessFixed({ title: t })), [true, true, true, true, true])
eq('ordinary things stay movable', ['Walk Prince', 'Laundry', 'Stain (part 1)', 'Check email', 'Meet up prep'].map(t => F.guessFixed({ title: t })), [undefined, undefined, undefined, undefined, undefined])
eq('what the assistant said wins', [F.fixedFor({ title: 'Lab meeting', fixed: false }), F.fixedFor({ title: 'Laundry', fixed: true }), F.fixedFor({ title: 'Lab meeting' })], [false, true, true])
console.log('— a new fixed thing replaces its old copies —')
const day = [
  { id: 'a', text: 'IMM 5100: Chapter 14', date: '2026-12-08', time: '14:00', durationMins: 120 },
  { id: 'b', text: 'imm 5100 — chapter 14', date: '2026-12-08', time: '15:00:00', durationMins: 60 },
  { id: 'c', text: 'IMM 5100: Chapter 14', date: '2026-12-08', time: '09:00', durationMins: 60 },
  { id: 'd', text: 'Jacob: continue the stain', date: '2026-12-08', time: '14:00', durationMins: 120 },
  { id: 'e', text: 'IMM 5100: Chapter 14', date: '2026-12-09', time: '14:00', durationMins: 120 },
  { id: 'f', text: 'IMM 5100: Chapter 14', date: '2026-12-08', time: null },
]
eq('same name, same day, overlapping (or no) time', S.findReplaced({ title: 'IMM 5100: Chapter 14', date: '2026-12-08', time: '14:00', durationMins: 120 }, day).map(c => c.id), ['a', 'b', 'f'])
eq('nothing without a name or a date', [S.findReplaced({ title: '', date: '2026-12-08' }, day).length, S.findReplaced({ title: 'x' }, day).length], [0, 0])
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
