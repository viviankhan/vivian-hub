// "Start after last" and "End before next": which task is before this one, and which is after.
const { besideTask, minsOn } = await import('../src/lib/nextTo.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }
const pick = (rows, o) => { const b = besideTask(rows, o); return [b.last?.end ?? null, b.next?.start ?? null] }

// Lunch 12:15–1:00, the movie 1:33–3:03, a walk at 4:00.
const day = [
  { id: 'lunch', start: 735, end: 780 },
  { id: 'movie', start: 813, end: 903 },
  { id: 'walk', start: 960, end: 990 },
]
const movie = { id: 'movie', at: 813, until: 903 }
eq('after lunch, before the walk', pick(day, movie), [780, 960])
eq('tapping again changes nothing', pick(day, { id: 'movie', at: 780, until: 960 }), [780, 960])
eq('one that runs into it: after it ends', pick([{ id: 'a', start: 780, end: 825 }], movie), [825, null])
eq('one that starts during it: before it starts', pick([{ id: 'a', start: 850, end: 870 }], movie), [null, 850])
eq('a task it sits inside is not before it', pick([...day, { id: 'trip', start: 700, end: 1000 }], movie), [780, 960])
eq('nor a block it starts in', pick([...day, { id: 'work', start: 540, end: 860, block: true }], movie), [780, 960])
eq('a block that is over is', pick([{ id: 'work', start: 540, end: 800, block: true }], movie), [800, null])
eq('its own components are not beside it', pick([{ id: 'p', start: 820, end: 840, host: 'movie' }], movie), [null, null])
// As App.jsx gives them: `host` is null on everything outside a block, and a new task's id is null.
const real = day.map(r => ({ ...r, host: null }))
eq('a new task, not saved yet, has both', pick(real, { id: null, at: 920 }), [903, 960])
eq('one being edited has both too', pick(real, movie), [780, 960])
eq('last night’s sleep, until 7', pick([{ id: 'sleep', start: -60, end: 420, block: true }], { at: 480 }), [420, null])
eq('over before midnight: not this day', pick([{ id: 'x', start: -120, end: -30 }], { at: 30 }), [null, null])
eq('bed after midnight counts, tomorrow morning doesn’t', [pick([{ id: 'bed', start: 1470, end: 1900 }], { at: 1380 }), pick([{ id: 'gym', start: 1860, end: 1900 }], { at: 1380 })], [[null, 1470], [null, null]])
eq('still running, with no end', pick([{ id: 'a', start: 700, end: null }], movie), [null, null])
eq('no length is a moment', pick([{ id: 'a', start: 800, end: 800 }], movie), [800, null])
eq('minutes from the day’s midnight', [minsOn('2026-12-27', new Date(2026, 11, 26, 23, 0).getTime()), minsOn('2026-12-27', new Date(2026, 11, 28, 0, 30).getTime())], [-60, 1470])
console.log(`${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
