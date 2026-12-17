// Parts inside a time block (src/lib/blockPartsPure.js): the ordered list a
// block like Morning routine holds, laid back to back from the block's start.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const P = await import(resolve(REPO, 'src/lib/blockPartsPure.js'))
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const at = (h, m = 0) => h * 60 + m
const part = (id, text, durationMins) => ({ id, text, durationMins, icon: null, color: null, cat: null, subtasks: [], from: null })
const brush = part('p1', 'Brush teeth', 5)
const walk = part('p2', 'Walk Prince', 30)
const meds = part('p3', 'Take meds', 5)

console.log('— ids —')
eq('a part on the day is named by its block and itself', P.partOccId('r-morning', 'p1'), 'part~r-morning~p1')
eq('and read back', P.parsePartOccId('part~r-morning~p1'), { blockId: 'r-morning', partId: 'p1' })
eq('another id is not a part', P.parsePartOccId('r-morning'), null)
eq('a part is not a step', P.isStepTickId('part~r-morning~p1'), false)
eq('a step of a part is', P.isStepTickId('part~r-morning~p1~s1'), true)
eq('a step of a task is', P.isStepTickId('r-brush~s1'), true)
eq('a task is not', P.isStepTickId('r-brush'), false)

console.log('— which list a block uses —')
const state = { blocks: { 'r-morning': [brush, walk], 'c-lab': [meds] } }
eq('its own', P.partsFor(state, 'r-morning').map(p => p.id), ['p1', 'p2'])
eq('a one-day copy of a repeating block uses the series’ list', P.partsFor(state, 'occ-r-morning-2026-12-17').map(p => p.id), ['p1', 'p2'])
eq('unless it has its own', P.partsFor({ blocks: { ...state.blocks, 'occ-r-morning-2026-12-17': [meds] } }, 'occ-r-morning-2026-12-17').map(p => p.id), ['p3'])
eq('an empty own list falls back to the series', P.partsFor({ blocks: { ...state.blocks, 'occ-r-morning-2026-12-17': [] } }, 'occ-r-morning-2026-12-17').map(p => p.id), ['p1', 'p2'])
eq('a block with none', P.partsFor(state, 'r-evening'), [])
eq('no store yet', P.partsFor(null, 'r-morning'), [])
eq('the series of a one-day copy', P.seriesOfBlock('occ-r-morning-2026-12-17'), 'r-morning')
eq('a block that is no copy', P.seriesOfBlock('r-morning'), null)
eq('the part a day id points at', P.partForOccId(state, 'part~r-morning~p2')?.text, 'Walk Prince')

console.log('— layout —')
const lay = (l) => l.map(x => [x.part.id, x.start, x.dur])
eq('back to back from the block’s start', lay(P.layoutParts([brush, walk, meds], at(7, 50))), [['p1', at(7, 50), 5], ['p2', at(7, 55), 30], ['p3', at(8, 25), 5]])
eq('a part taken off the day leaves no gap', lay(P.layoutParts([brush, walk, meds], at(7, 50), p => p.id === 'p2')), [['p1', at(7, 50), 5], ['p3', at(7, 55), 5]])
eq('a part with no length takes 15 minutes', lay(P.layoutParts([part('x', 'Stretch', null)], at(8))), [['x', at(8), 15]])
eq('the block is as long as its parts', P.partsLength([brush, walk, meds]), 40)
eq('no parts, no length', P.partsLength([]), null)

console.log('— edits on the list —')
const list = [brush, walk, meds]
eq('add goes on the end', P.addPartTo([brush], walk).map(p => p.id), ['p1', 'p2'])
eq('move down swaps with the next', P.movePartIn(list, 'p1', 1).map(p => p.id), ['p2', 'p1', 'p3'])
eq('move up swaps with the one before', P.movePartIn(list, 'p3', -1).map(p => p.id), ['p1', 'p3', 'p2'])
eq('the first can’t go up', P.movePartIn(list, 'p1', -1).map(p => p.id), ['p1', 'p2', 'p3'])
eq('the last can’t go down', P.movePartIn(list, 'p3', 1).map(p => p.id), ['p1', 'p2', 'p3'])
eq('moving leaves the old list as it was', list.map(p => p.id), ['p1', 'p2', 'p3'])
eq('after a move the times follow the order', lay(P.layoutParts(P.movePartIn([brush, walk], 'p1', 1), at(7, 50))), [['p2', at(7, 50), 30], ['p1', at(8, 20), 5]])
eq('take one out', P.removePartFrom(list, 'p2').map(p => p.id), ['p1', 'p3'])
eq('set a part’s minutes', P.setPartMins(list, 'p2', '20').map(p => p.durationMins), [5, 20, 5])
eq('minutes are at least 1', P.setPartMins(list, 'p2', 0).find(p => p.id === 'p2').durationMins, 1)
eq('and at most 600', P.setPartMins(list, 'p2', 9000).find(p => p.id === 'p2').durationMins, 600)

console.log('— a part made from a task —')
const fromDay = P.partFromTask({ text: '7:00 AM — Brush teeth', _dur: 5, cat: 'health', subtasks: [{ id: 's1', text: 'Floss' }, { text: '  ' }], fromId: 'r-brush' }, { id: 'pz' })
eq('the time in front of the name is dropped', fromDay.text, 'Brush teeth')
eq('it keeps the task’s length, label and steps', [fromDay.durationMins, fromDay.cat, fromDay.subtasks], [5, 'health', [{ id: 's1', text: 'Floss' }]])
eq('and remembers the task it stands in for', [fromDay.id, fromDay.from], ['pz', 'r-brush'])
eq('a 12-hour prefix with an en dash too', P.partFromTask({ title: '10:15 PM – Read' }).text, 'Read')
const saved = P.partFromTask({ text: 'Walk Prince', durationMins: 30, subtasks: [{ text: 'Leash' }] })
eq('a Saved task stands in for nothing', saved.from, null)
eq('its steps get ids', saved.subtasks.length === 1 && !!saved.subtasks[0].id && saved.subtasks[0].text === 'Leash', true)
eq('a task with no length gets 15 minutes', P.partFromTask({ text: 'Stretch' }).durationMins, 15)
eq('a task with no name', P.partFromTask({}).text, 'Part')

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
