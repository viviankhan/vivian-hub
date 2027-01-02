// Saving a task from the day, folders and search (src/lib/savedTasks.js).
import assert from 'node:assert/strict'
import { taskName, templateFromTask, savedMatch, savedFolders, savedGroups } from '../src/lib/savedTasks.js'

const now = new Date('2026-12-09T12:00:00')

// A one-off task keeps its details and loses its day, time and ticks.
const t = templateFromTask({ id: 'c-1', text: 'Run flow', date: '2026-12-09', time: '12:15', durationMins: 90, cats: ['lab'], color: '#123', icon: 'mdi:flask',
  description: ' Aurora ', person: 'Felix', done: true, subtasks: [{ id: 's1', text: 'Thaw', done: true }, { id: 's2', text: '  ', done: false }, 'Stain'] }, now)
assert.equal(t.text, 'Run flow')
assert.equal(t.durationMins, 90)
assert.deepEqual(t.cats, ['lab']); assert.equal(t.cat, 'lab')
assert.equal(t.color, '#123'); assert.equal(t.icon, 'mdi:flask')
assert.equal(t.description, 'Aurora'); assert.equal(t.person, 'Felix')
assert.deepEqual(t.subtasks, [{ text: 'Thaw' }, { text: 'Stain' }])
assert.ok(!('date' in t) && !('time' in t) && !('done' in t))
assert.match(t.id, /^tpl-/)

// A repeating task's label carries its start time; the saved name doesn't.
assert.equal(taskName({ label: '9:50 AM — Lunch' }), 'Lunch')
const r = templateFromTask({ label: '9:50 AM — Lunch', tag: 'food', _dur: 30 }, now)
assert.equal(r.text, 'Lunch'); assert.equal(r.durationMins, 30); assert.deepEqual(r.cats, ['food'])
assert.equal(templateFromTask({}, now).text, 'Task')

// Already saved, by name, ignoring case and the time prefix.
const tpls = [
  { id: 'a', text: 'Bus Ride' }, { id: 'b', text: 'Eat Dinner', folder: 'Meals' },
  { id: 'c', text: 'Drive Home', folder: 'travel' }, { id: 'd', text: 'Lunch', folder: 'Meals', description: 'cafeteria' },
  { id: 'e', text: 'Stain panel', folder: 'Lab', subtasks: [{ text: 'Thaw cells' }] },
]
assert.equal(savedMatch(tpls, { text: 'bus ride ' }).id, 'a')
assert.equal(savedMatch(tpls, { label: '12:00 PM — Lunch' }).id, 'd')
assert.equal(savedMatch(tpls, { text: 'Gym' }), null)

// Folders A to Z, one per name whatever its case.
assert.deepEqual(savedFolders([...tpls, { text: 'x', folder: 'meals' }]), ['Lab', 'Meals', 'travel'])

// Everything: unfiled first, then folders A to Z, saved order inside each.
const all = savedGroups(tpls)
assert.deepEqual(all.map(g => g.folder), ['', 'Lab', 'Meals', 'travel'])
assert.deepEqual(all[2].items.map(x => x.id), ['b', 'd'])
// One folder.
assert.deepEqual(savedGroups(tpls, { folder: 'meals' }).flatMap(g => g.items.map(x => x.id)), ['b', 'd'])
// Search looks in every folder, at names, folders, notes and steps.
assert.deepEqual(savedGroups(tpls, { query: 'dinner', folder: 'Lab' }), [], 'a search stays in the open folder')
assert.deepEqual(savedGroups(tpls, { query: 'dinner', folder: 'Meals' }).flatMap(g => g.items.map(x => x.id)), ['b'])
assert.deepEqual(savedGroups(tpls, { query: 'meals' }).flatMap(g => g.items.map(x => x.id)), ['b', 'd'])
assert.deepEqual(savedGroups(tpls, { query: 'cafeteria' }).flatMap(g => g.items.map(x => x.id)), ['d'])
assert.deepEqual(savedGroups(tpls, { query: 'thaw' }).flatMap(g => g.items.map(x => x.id)), ['e'])
assert.deepEqual(savedGroups(tpls, { query: 'home drive' }).flatMap(g => g.items.map(x => x.id)), ['c'])
assert.deepEqual(savedGroups(tpls, { query: 'zzz' }), [])
console.log('savedTasks: ok')

// The Inbox folder on the sheet: all of it, or what a search matches.
import { inboxShown } from '../src/lib/savedTasks.js'
const inbox = [{ id: 'i1', text: 'Refill LN2', durationMins: 20 }, { id: 'i2', text: 'Flush eyewashes', description: 'For Thu, Dec 10.' }]
assert.deepEqual(inboxShown(inbox).map(t => t.id), ['i1', 'i2'])
assert.deepEqual(inboxShown(inbox, 'ln2').map(t => t.id), ['i1'])
assert.deepEqual(inboxShown(inbox, 'dec 10').map(t => t.id), ['i2'], 'search looks at the notes')
assert.deepEqual(inboxShown(inbox, 'zzz'), [])
console.log('savedTasks inbox: ok')

// A saved task takes the length the task was planned for. A run with no end
// time holds how long that one run went on (End now tapped hours later), so it
// gives the saved task no length rather than a wrong one.
import { plannedLength, alsoMatching } from '../src/lib/savedTasks.js'
assert.equal(plannedLength({ durationMins: 5 }), 5)
assert.equal(plannedLength({ _dur: 30 }), 30)
assert.equal(plannedLength({ durationMins: 0 }), null)
assert.equal(plannedLength({ durationMins: 150, openEndedTimer: { date: '2026-12-11', time: '15:00', startAt: 1, endAt: 9000001 } }), null)
const timed = templateFromTask({ text: 'Drive Home', date: '2026-12-11', time: '15:00', durationMins: 150, openEndedTimer: { date: '2026-12-11', time: '15:00', startAt: 1, endAt: 9000001 } }, now)
assert.equal(timed.durationMins, null, 'a timed run is not saved as the usual length')
// The edit sheet passes what it shows now: the length fixed there wins over the stale one.
assert.equal(templateFromTask({ text: 'Drive Home', durationMins: 5, _dur: null }, now).durationMins, 5)
console.log('savedTasks length: ok')

// A search also finds the After work group and today's tasks with no time.
const afterWork = [{ id: 'c-dh', text: 'Drive Home', durationMins: 5, parked: { date: '2026-12-14', time: '17:25' } }, { id: 'c-ld', text: 'Laundry' }]
const loose = [{ id: 'c-x', title: 'Call pharmacy', label: 'Call pharmacy' }, { id: 'c-y', title: 'Groceries', label: '5:00 PM — Groceries' }]
assert.deepEqual(alsoMatching(afterWork, ''), [], 'nothing extra without a search')
assert.deepEqual(alsoMatching(afterWork, 'drive').map(t => t.id), ['c-dh'])
assert.deepEqual(alsoMatching(loose, 'pharm').map(t => t.id), ['c-x'], 'tasks on the day are matched by title')
assert.deepEqual(alsoMatching(loose, 'groceries').map(t => t.id), ['c-y'])
assert.deepEqual(alsoMatching(loose, '5:00'), [], 'the time on a label is not part of the name')
assert.deepEqual(inboxShown([{ id: 'r', label: '9:50 AM — Lunch' }], 'lunch').map(t => t.id), ['r'])
console.log('savedTasks search extras: ok')

import { repeatSaveSuggestions, templateFromRepeat, savedTaskLook } from '../src/lib/savedTasks.js'
const repeat = { id:'r-journal', label:'7:15 PM — Journal', cat:'writing', note:'Three lines', durationMins:10, freq:'daily', startDate:'2026-11-01', subtasks:[{ text:'Open notebook', done:true }] }
const checked = { '2026-12-01_r-journal':true, '2026-12-03_r-journal':true, '2026-12-05_r-journal':true,
  '2026-12-06_r-journal':false, '2026-12-07_r-journal~sub':true, '2026-12-20_r-journal':true, '2026-10-01_r-journal':true }
const baseline = new Date(2026, 11, 9, 16)
assert.deepEqual(repeatSaveSuggestions([repeat], checked, {}, [], baseline), [{ task:repeat, count:3, days:['2026-12-01','2026-12-03','2026-12-05'] }])
assert.deepEqual(repeatSaveSuggestions([repeat], checked, { 'r-journal@2026-12-05':true }, [], baseline), [])
assert.deepEqual(repeatSaveSuggestions([repeat], checked, {}, [{ text:'  jOuRnAl ' }], baseline), [])
assert.deepEqual(repeatSaveSuggestions([repeat], checked, {}, [{ text:'Renamed', sourceRecurringId:'r-journal' }], baseline), [])
assert.deepEqual(repeatSaveSuggestions([{...repeat, block:true}, {...repeat, endDate:'2026-12-07'}], checked, {}, [], baseline), [])
assert.deepEqual(repeatSaveSuggestions([{...repeat, freq:'weekly', days:['tuesday']}], checked, {}, [], baseline), [])
const suggestion = templateFromRepeat(repeat)
assert.equal(suggestion.id, templateFromRepeat(repeat).id)
assert.equal(suggestion.text, 'Journal')
assert.equal(suggestion.description, 'Three lines')
assert.equal(suggestion.durationMins, 10)
assert.deepEqual(suggestion.subtasks, [{ text:'Open notebook' }])
// A step added for one day only isn't part of the routine.
assert.deepEqual(templateFromRepeat({ ...repeat, subtasks:[{ text:'Open notebook' }, { text:'Shower' }, { text:'Shower', only:'2026-12-05' }] }).subtasks, [{ text:'Open notebook' }, { text:'Shower' }])
assert.equal('date' in suggestion || 'time' in suggestion || 'freq' in suggestion, false)
assert.deepEqual(savedTaskLook(suggestion, [{ id:'writing', color:'#52AB78', icon:'book' }]), { color:'#52AB78', icon:'book' })
assert.deepEqual(savedTaskLook({ ...suggestion, color:'#123456', icon:'pen' }, [{ id:'writing', color:'#52AB78', icon:'book' }]), { color:'#123456', icon:'pen' })
// A search ignores capitals and accents, and knows a few everyday words for the same thing.
const plain = [{ id: 'k', text: 'Café with Zoë' }, { id: 'g', text: 'Gym' }, { id: 'm', text: 'Refill medication' }, { id: 'n', text: 'Gymnastics video' }]
const finds = (q) => savedGroups(plain, { query: q }).flatMap(g => g.items.map(x => x.id))
assert.deepEqual([finds('cafe zoe'), finds('CAFÉ'), finds('workout'), finds('meds'), finds('gym')], [['k'], ['k'], ['g'], ['m'], ['g', 'n']])
assert.deepEqual(finds('work'), [], 'part of a word brings in nothing else')

console.log('savedTasks explicit repeat suggestions and category colors: ok')

// Dec 17 audit: one copy per name, sleep and blocks left out, names already
// saved remembered (so deleting the saved one brings no copy back), and the
// color found on any of a task's labels.
import { repeatSaveReview, SAVED_GREY } from '../src/lib/savedTasks.js'
{
  const ticks = (id) => ({ [`2026-12-01_${id}`]:true, [`2026-12-03_${id}`]:true, [`2026-12-05_${id}`]:true })
  const am = { id:'r-am', label:'7:50 AM — Brush teeth', freq:'daily', startDate:'2026-11-01' }
  const pm = { id:'r-pm', label:'10:30 PM — brush teeth', freq:'daily', startDate:'2026-11-01' }
  const both = { ...ticks('r-am'), ...ticks('r-pm') }
  const r1 = repeatSaveReview([am, pm], both, {}, [], baseline)
  assert.deepEqual(r1.add.map(x => x.task.id), ['r-am'], 'two repeating tasks with one name give one copy')
  assert.deepEqual(r1.covered, [])
  const r2 = repeatSaveReview([am, pm], both, {}, [{ text:'Brush Teeth' }], baseline)
  assert.deepEqual([r2.add.length, r2.covered.map(x => x.task.id)], [0, ['r-am']], 'a name already saved is covered, not copied')
  const sleep = { id:'r-sl', label:'11:00 PM — Sleep', freq:'daily', startDate:'2026-11-01' }
  const lights = { id:'r-lo', label:'Lights out', freq:'daily', startDate:'2026-11-01' }
  const sleepCat = { id:'r-sc', label:'Wind down', cat:'sleep', freq:'daily', startDate:'2026-11-01' }
  const wake = { id:'r-wk', label:'Wake up and stretch', freq:'daily', startDate:'2026-11-01' }
  const box = { id:'r-ct', label:'Morning routine', container:true, freq:'daily', startDate:'2026-11-01' }
  const all = { ...ticks('r-sl'), ...ticks('r-lo'), ...ticks('r-sc'), ...ticks('r-wk'), ...ticks('r-ct') }
  assert.deepEqual(repeatSaveReview([sleep, lights, sleepCat, wake, box], all, {}, [], baseline).add.map(x => x.task.id), ['r-wk'],
    'sleep and blocks are never copied; waking up is')
  const cats = [{ id:'gone' }, { id:'walk', color:'#3E9C86', icon:'paw' }]
  assert.deepEqual(savedTaskLook({ text:'Walk Prince', cats:['missing', 'gone', 'walk'] }, cats), { color:'#3E9C86', icon:'paw' }, 'first label that has a color')
  assert.deepEqual(savedTaskLook({ text:'Walk Prince', tag:'walk' }, cats), { color:'#3E9C86', icon:'paw' }, 'older rows with a tag')
  assert.equal(savedTaskLook({ text:'Loose' }, cats).color, SAVED_GREY)
  assert.equal(savedTaskLook({ text:'Loose' }, cats, '#8899AA').color, '#8899AA')
  console.log('savedTasks repeat copies once per name, sleep left out, label colors: ok')
}
