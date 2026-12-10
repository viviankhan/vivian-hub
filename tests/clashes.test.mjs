// Tasks that run into each other: which are flagged, and what the fix moves.
const C = await import('../src/lib/clashes.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }

// Vivian's Thursday morning: Rise and Shine 7:00–7:30, Walk Prince 7:15–7:45,
// Breakfast 7:35–7:50, then the shower at 8:30.
const morning = [
  { id: 'rise', mins: 420, dur: 30, title: 'Rise and Shine' },
  { id: 'walk', mins: 435, dur: 30, title: 'Walk Prince' },
  { id: 'bfast', mins: 455, dur: 15, title: 'Breakfast' },
  { id: 'shower', mins: 510, dur: 20, title: 'Shower' },
]
console.log('— finding clashes —')
eq('the walk runs into Rise and Shine, breakfast into the walk', [...C.findClashes(morning)], [
  ['walk', { withId: 'rise', until: 450, overlap: 15 }],
  ['bfast', { withId: 'walk', until: 465, overlap: 10 }],
])
eq('back to back is not a clash', [...C.findClashes([{ id: 'a', mins: 420, dur: 30 }, { id: 'b', mins: 450, dur: 30 }])], [])
eq('a task with no length is a moment, not a clash', [...C.findClashes([{ id: 'a', mins: 420, dur: 30 }, { id: 'b', mins: 430, dur: 0 }])], [])
eq('running into two, the one that ends last is named', [...C.findClashes([
  { id: 'a', mins: 600, dur: 240 }, { id: 'b', mins: 660, dur: 30 }, { id: 'c', mins: 680, dur: 30 },
])].map(([k, v]) => [k, v.withId]), [['b', 'a'], ['c', 'a']])

console.log('— the fix —')
eq('the walk moves to 7:30 and breakfast follows it to 8:00', C.planClashFix(morning, 'walk', 'rise'), { moves: [
  { id: 'walk', from: 435, to: 450 }, { id: 'bfast', from: 455, to: 480 },
] })
eq('the shower at 8:30 is clear and stays', C.planClashFix(morning, 'walk', 'rise').moves.some(m => m.id === 'shower'), false)
eq('fixing breakfast alone moves only breakfast', C.planClashFix(morning, 'bfast', 'walk'), { moves: [{ id: 'bfast', from: 455, to: 465 }] })
eq('a fixed thing in the way stays put', C.planClashFix([
  { id: 'a', mins: 420, dur: 30 }, { id: 'b', mins: 435, dur: 30 }, { id: 'cls', mins: 460, dur: 60, fixed: true },
], 'b', 'a'), { moves: [{ id: 'b', from: 435, to: 450 }] })
eq('a fixed later task: the earlier one ends when it starts', C.planClashFix([
  { id: 'a', mins: 420, dur: 30 }, { id: 'mtg', mins: 435, dur: 30, fixed: true },
], 'mtg', 'a'), { moves: [{ id: 'a', from: 420, to: 405 }] })
eq('both fixed: nothing to offer', C.planClashFix([
  { id: 'a', mins: 420, dur: 30, fixed: true }, { id: 'b', mins: 435, dur: 30, fixed: true },
], 'b', 'a'), null)
eq('nothing is pushed past midnight', C.planClashFix([
  { id: 'a', mins: 1380, dur: 50 }, { id: 'b', mins: 1400, dur: 30 },
], 'b', 'a'), null)

console.log('— in the editor —')
eq('breakfast at 7:35 would run into the walk', C.clashesForTime(morning.filter(t => t.id !== 'bfast'), { mins: 455, dur: 15 }).map(t => t.id), ['walk'])
eq('its own old time does not count', C.clashesForTime(morning, { id: 'bfast', mins: 455, dur: 15 }).map(t => t.id), ['walk'])
eq('wholly inside another is not a clash', C.clashesForTime(morning, { mins: 420, dur: 10 }).map(t => t.id), [])
eq('a clear time is clear', C.clashesForTime(morning, { mins: 540, dur: 30 }), [])

console.log('— keep both —')
eq('keyed by both tasks and their times', C.keepKey({ id: 'rise', mins: 420 }, { id: 'walk', mins: 435 }), 'rise@420>walk@435')

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
