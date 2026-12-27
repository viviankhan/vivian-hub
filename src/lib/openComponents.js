// Components are picked on Today, where the tasks are (Vivian: existing "returns to the
// day page with the tasks there pulsing"). From any other sheet, or for a task that was
// only just saved, this opens that task on Today, ready to pick. App.jsx says how.
//   openComponents({ id, date, kind })   kind: 'day' picks a task there, 'create' makes one
let open = null
export const setOpenComponents = fn => { open = fn }
export const openComponents = ask => open?.(ask)
