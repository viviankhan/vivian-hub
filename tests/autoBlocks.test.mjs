// Unit test for autoBlockIds: an event that holds a shorter event becomes a
// time block, so the one inside nests in it.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const { autoBlockIds } = await import(resolve(REPO, 'src/lib/autoBlocks.js'))

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const ids = (items) => [...autoBlockIds(items)].sort()
const ev = (id, start, dur, block = false) => ({ id, start, dur, block })

eq('lunch inside study makes study a block',
  ids([ev('study', 720, 120), ev('lunch', 750, 45)]), ['study'])
eq('Russian dolls: every container becomes a block, the innermost stays an event',
  ids([ev('work', 540, 480), ev('study', 720, 120), ev('lunch', 750, 45)]), ['study', 'work'])
eq('a task with no duration inside an event still counts',
  ids([ev('class', 600, 90), ev('quiz', 630, 0)]), ['class'])
eq('a point-in-time task right at the end does not',
  ids([ev('class', 600, 90), ev('bell', 690, 0)]), [])
eq('a partial overlap is left alone',
  ids([ev('a', 540, 120), ev('b', 600, 120)]), [])
eq('two events in the same window, same length, stay events',
  ids([ev('a', 540, 60), ev('b', 540, 60)]), [])
eq('sharing a start, the longer one holds the shorter',
  ids([ev('long', 540, 120), ev('short', 540, 30)]), ['long'])
eq('something already a block is not reported again',
  ids([ev('work', 540, 480, true), ev('meeting', 600, 30)]), [])
eq('an event inside a real block does not change',
  ids([ev('work', 540, 480, true), ev('study', 720, 120)]), [])
eq('an event with no duration never becomes a block',
  ids([ev('a', 540, 0), ev('b', 540, 0)]), [])
eq('a routine step inside an event does not make it a block',
  ids([ev('dance', 1310, 80), { ...ev('sleep', 1350, 0), inRoutine:true }]), [])
eq('a routine step never becomes a block itself',
  ids([{ ...ev('walk', 1110, 30), inRoutine:true }, ev('call', 1115, 5)]), [])
eq('a 15-minute task never holds one (check email + clock in at 9:30)',
  ids([ev('email', 570, 15), ev('clock', 570, 5)]), [])
eq('a 30-minute one can',
  ids([ev('call', 570, 30), ev('note', 580, 5)]), ['call'])
eq('untimed items are ignored',
  ids([ev('a', 540, 60), { id:'b', start:null, dur:0 }]), [])
eq('staining still going when After Work starts swallows it',
  ids([ev('stain', 1000, 225), { ...ev('after', 1065, 255), block:true }]), ['stain'])
eq('…but not a block that starts after it ends',
  ids([ev('stain', 1000, 60), { ...ev('after', 1065, 255), block:true }]), [])

// Two events that only partly overlap, with something inside both (Vivian's
// Wednesday: a reception 11–3, a lab run 12–5, check email at 12).
eq('what sits inside two overlapping events goes to the one that started last',
  ids([ev('reception', 660, 240), ev('flow', 720, 300), ev('email', 720, 15)]), ['flow'])
eq('a container holding a container still counts (lab inside a seminar day)',
  ids([ev('day', 540, 300), ev('lab', 600, 60), ev('note', 615, 10)]), ['day', 'lab'])
// Vivian's evening: Drive Home 6–8 runs into After Work (6:15–10:30), and
// Put things away at 7 sits in both. It belongs to After Work, so the drive
// stays a task whose pill is drawn behind the block.
eq('a task inside a later time block does not turn an earlier drive into a container',
  ids([ev('drive', 1080, 120), { ...ev('after', 1095, 255), block:true }, ev('unpack', 1140, 25)]), [])
eq('…but something only inside the drive still does',
  ids([ev('drive', 1080, 120), { ...ev('after', 1260, 90), block:true }, ev('podcast', 1100, 30)]), ['drive'])

// Dec 25, "why is take shower on here": a routine with steps of its own holds
// only its steps.
const { hasOwnSteps } = await import(resolve(REPO, 'src/lib/autoBlocks.js'))
eq('a shower at 8:10 is not put inside a routine that has its own steps',
  ids([{ ...ev('rise', 480, 30), ownSteps:true }, ev('shower', 490, 10)]), [])
eq('something longer around them both still holds the shower',
  ids([ev('morning', 420, 180), { ...ev('rise', 480, 30), ownSteps:true }, ev('shower', 490, 10)]), ['morning'])
eq('a repeating task with steps, or its one-day copy, is one; a one-off isn’t, nor is one with no steps',
  [hasOwnSteps('r-1', [{ text:'Drink water' }], true), hasOwnSteps('occ-r-1-2026-12-16', [{ text:'Drink water' }]), hasOwnSteps('c-1', [{ text:'Slides' }]), hasOwnSteps('r-1', [], true)], [true, true, false, false])

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
