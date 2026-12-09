// Saving a task from the day, folders and search (src/lib/savedTasks.js).
import assert from 'node:assert/strict'
import { taskName, templateFromTask, savedMatch, savedFolders, savedGroups } from '../src/lib/savedTasks.js'

const now = new Date('2026-12-09T12:00:00')

// A one-off task keeps its details and loses its day, time and ticks.
const t = templateFromTask({ id: 'c-1', text: 'Run flow', date: '2026-12-09', time: '12:15', durationMins: 90, cats: ['lab'], color: '#123', icon: 'mdi:flask',
  description: ' Aurora ', person: 'Jacob', done: true, subtasks: [{ id: 's1', text: 'Thaw', done: true }, { id: 's2', text: '  ', done: false }, 'Stain'] }, now)
assert.equal(t.text, 'Run flow')
assert.equal(t.durationMins, 90)
assert.deepEqual(t.cats, ['lab']); assert.equal(t.cat, 'lab')
assert.equal(t.color, '#123'); assert.equal(t.icon, 'mdi:flask')
assert.equal(t.description, 'Aurora'); assert.equal(t.person, 'Jacob')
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
assert.deepEqual(savedGroups(tpls, { query: 'dinner', folder: 'Lab' }).flatMap(g => g.items.map(x => x.id)), ['b'])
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
