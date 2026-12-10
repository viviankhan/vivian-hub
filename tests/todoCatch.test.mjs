// Catching to-dos written in passing (src/lib/todoCatch.js).
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const T = await import(resolve(REPO, 'src/lib/todoCatch.js'))
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const todo = (s) => T.findTodo(s)?.todo ?? null

// Finding the to-do in what was written.
eq('the Dec 10 sub-step', todo('I need to order sunscreen. and make that a note.'), 'order sunscreen')
eq('title is capitalised', T.findTodo('I need to order sunscreen.')?.title, 'Order sunscreen')
eq('need to, no I', todo('need to call the pharmacy'), 'call the pharmacy')
eq('remember to', todo('Remember to email Kay about the flow data!'), 'email Kay about the flow data')
eq("don't forget to", todo("don't forget to take the trash out"), 'take the trash out')
eq('I have to', todo('I have to register for physics'), 'register for physics')
eq('gotta', todo('gotta buy dog food'), 'buy dog food')
eq('todo: prefix', todo('TODO: renew climbing pass'), 'renew climbing pass')
eq('aside in brackets', todo('I need to buy stamps (add it to my list)'), 'buy stamps')
eq('add it to my tasks', todo('need to fix the bike, add that to my tasks'), 'fix the bike')
eq('only the first sentence', todo('I need to call Mom. She asked yesterday.'), 'call Mom')
eq('a plain step is not a to-do', todo('Floss and mouthwash and tongue scrape'), null)
eq('a plain step is not a to-do 2', todo('Make bed'), null)
eq('a wish is not a task', todo('> be able to move sticky notes on the board.'), null)
eq('vague is not a task', todo('I need to be able to focus'), null)
eq('empty', todo(''), null)

// The same to-do, give or take.
eq('sunscreen matches Sunscreen', T.sameTodo('order sunscreen', 'Sunscreen'), true)
eq('water filter matches', T.sameTodo('buy water filter', 'Buy a new water filter'), true)
eq('call mom ≠ mom birthday gift', T.sameTodo('call mom', 'buy mom a birthday gift'), false)
eq('different things', T.sameTodo('order sunscreen', 'Face wash and moisturizer'), false)
eq('plural', T.sameTodo('buy socks', 'New socks'), true)

// Something to buy.
eq('buy item', T.buyItem('order sunscreen'), 'Sunscreen')
eq('buy some', T.buyItem('buy some more batteries'), 'Batteries')
eq('get to is not buying', T.buyItem('get to the bank'), null)
eq('call is not buying', T.buyItem('call the bank'), null)

// Where it goes.
const tasks = [
  { id: 'c-shop', text: 'Shopping', date: null, done: false, subtasks: [{ id: 'a', text: 'Body soap' }, { id: 'b', text: 'Sunscreen' }] },
  { id: 'c-filter', text: 'Buy a new water filter', date: null, done: false, subtasks: [] },
  { id: 'c-old', text: 'Call the dentist', date: '2026-12-01', done: true, subtasks: [] },
]
const templates = [{ id: 'tpl-1', text: 'Walk Prince', subtasks: [] }]
const recurring = [{ id: 'r-1', label: '7:00 AM — Rise and Shine', subtasks: [{ id: 's1', text: 'Wash face' }] }]
const data = { tasks, templates, recurring }
eq('already a step on Shopping', T.placeTodo(T.findTodo('I need to order sunscreen. and make that a note.'), data),
  { kind: 'already', where: 'Shopping', text: 'Sunscreen' })
eq('already a task', T.placeTodo(T.findTodo('need to buy a water filter'), data).kind, 'already')
eq('a done task does not cover it', T.placeTodo(T.findTodo('I need to call the dentist'), data), { kind: 'task', title: 'Call the dentist' })
eq('a thing to buy goes on Shopping', T.placeTodo(T.findTodo('gotta buy dog food'), data),
  { kind: 'step', listId: 'c-shop', listName: 'Shopping', text: 'Dog food' })
eq('anything else is a new task', T.placeTodo(T.findTodo('remember to email Kay'), data), { kind: 'task', title: 'Email Kay' })
eq('a saved task covers it', T.placeTodo(T.findTodo('I need to walk Prince'), data).kind, 'already')
eq('no shopping list: a new task', T.placeTodo(T.findTodo('gotta buy dog food'), { tasks: [] }), { kind: 'task', title: 'Buy dog food' })

// When it is caught.
const made = Date.UTC(2026, 11, 10, 13, 0)   // Dec 10, 7:00 AM in Chicago
const subId = 'ss-' + made.toString(36)
const stepSubs = { 'r-1': { 's1': [{ id: subId, text: 'I need to order sunscreen. and make that a note.' }, { id: 'ss-mxhmc6ka', text: 'Make bed' }] } }
const base = { stepSubs, tasks, today: '2026-12-10', nowMs: made + 3600000 }
eq('sub-step made at', T.subMadeAt(subId), made)
eq('waits while the step is open', T.pendingTodos(base).map(p => p.ready), [false])
eq('ready once the step is ticked', T.pendingTodos({ ...base, completions: { [`2026-12-10_r-1~s1`]: true } }).map(p => p.ready), [true])
eq('ready once the routine is ticked', T.pendingTodos({ ...base, completions: { [`2026-12-10_r-1`]: true } }).map(p => p.ready), [true])
eq('a tick from yesterday does not count', T.pendingTodos({ ...base, completions: { [`2026-12-09_r-1~s1`]: true } }).map(p => p.ready), [false])
eq('ready the next day', T.pendingTodos({ ...base, today: '2026-12-11' }).map(p => p.ready), [true])
eq('caught once only', T.pendingTodos({ ...base, caught: { [`sub:r-1/s1/${subId}`]: { outcome: 'already' } } }).length, 0)
eq('old sub-steps are left alone', T.pendingTodos({ ...base, nowMs: made + 5 * 86400000 }).length, 0)
eq('the key', T.pendingTodos(base)[0].key, `sub:r-1/s1/${subId}`)

const dayTask = { id: 'c-day', text: 'Lab', date: '2026-12-10', done: false, subtasks: [{ id: 'x', text: 'need to order more FACS tubes', done: false }], description: 'Remember to email Jacob\nthaw went fine' }
const p2 = T.pendingTodos({ tasks: [dayTask], today: '2026-12-10' })
eq('checklist and notes on a day', p2.map(p => [p.from.kind, p.todo, p.ready]), [['check', 'order more FACS tubes', false], ['desc', 'email Jacob', false]])
eq('ready when the task is ticked', T.pendingTodos({ tasks: [{ ...dayTask, done: true }], today: '2026-12-10' }).map(p => p.ready), [true, true])
eq('Inbox checklists are saved already', T.pendingTodos({ tasks: [{ ...dayTask, date: null }], today: '2026-12-10' }).length, 0)

const notes = '- I need to renew my library card\nideas for the poster\n> be able to move sticky notes'
eq('notes wait while typing', T.pendingTodos({ notes, today: '2026-12-10' }).map(p => [p.todo, p.ready]), [['renew my library card', false]])
eq('notes caught once settled', T.pendingTodos({ notes, notesSettled: true, today: '2026-12-10' }).map(p => p.ready), [true])

// What Bloom says.
eq('words: already', T.caughtWords({ kind: 'already', where: 'Shopping', text: 'Sunscreen' }), 'Already saved: Sunscreen, in Shopping')
eq('words: step', T.caughtWords({ kind: 'step', listName: 'Shopping', text: 'Dog food' }), 'Added to Shopping: Dog food')
eq('words: task', T.caughtWords({ kind: 'task', title: 'Email Kay' }), 'Saved as a task: Email Kay')

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
