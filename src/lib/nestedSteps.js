// Older nested steps had no occurrence date and remain available as before.
export function nestedStepOn(entry, day) {
  return !entry.day || entry.reuse === 'task' || entry.day === day || (entry.reuse === 'future' && entry.day < day)
}

export function pendingNestedSteps(subs, day) {
  return Object.entries(subs || {}).flatMap(([parent, children]) =>
    (children || []).filter(c => c.day === day && c.reuse === 'pending').map(c => ({ ...c, parent })))
}

// Declining reuse does not delete the item or its completion from this day.
export function chooseNestedReuse(subs, day, selected, offered) {
  return Object.fromEntries(Object.entries(subs || {}).map(([parent, children]) =>
    [parent, (children || []).map(c => c.day === day && c.reuse === 'pending' && (!offered || offered.has(c.id))
      ? { ...c, reuse: selected.has(c.id) ? 'future' : 'once' } : c)]))
}
