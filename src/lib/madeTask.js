// Undoing a task you just made brings back the sheet you made it in, filled in the
// way you left it (Vivian, 2027-01-01: "when I click undo, and the thing I did was to
// create a task, it should return me to the task creation screen").
// The sheet (AddItemModal.jsx) notes what it held as it saves a new task; the Undo in
// App.jsx looks it up by the task's id. Only for as long as Bloom stays open. A task
// made any other way (a tap on a saved one, by voice) has no sheet to go back to.
const made = new Map()
const MOST = 25   // as many as can be undone

export function noteMade(id, sheet) {
  made.delete(id)
  made.set(id, sheet)
  if (made.size > MOST) made.delete(made.keys().next().value)
}
export const wasMade = (id) => made.has(id)
// The sheet for a task that's being taken back, once.
export function takeMade(id) {
  const sheet = made.get(id) || null
  made.delete(id)
  return sheet
}
// A sheet's first value for one of its fields: what it held before, else its own.
export const firstValue = (held, key, own) => () =>
  held && key in held ? held[key] : typeof own === 'function' ? own() : own
