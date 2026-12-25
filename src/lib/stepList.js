// A repeating task's own steps: which days each shows on, and putting one in or
// taking it out without touching the rest. A step can be limited to weekdays
// (`days`), start on a day (`from`), or belong to one day only (`only`).
const WEEKDAYS = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday']

export function stepOnDay(step, day) {
  if (!step || !step.id) return false
  if (step.only) return step.only === day
  if (step.from && day < step.from) return false
  return !Array.isArray(step.days) || !step.days.length || step.days.includes(WEEKDAYS[new Date(day + 'T12:00:00').getDay()])
}

// Right after `afterId`. The same list back when that isn't there, or the step
// already is (another device put it in first).
export function putStep(list, afterId, step) {
  const all = list || []
  if (all.some(x => x.id === step.id) || !all.some(x => x.id === afterId)) return all
  return all.flatMap(x => x.id === afterId ? [x, step] : [x])
}

// Undo that: only that step, only if it still says what it said.
export function takeStep(list, step) {
  const all = list || []
  return all.some(x => x.id === step.id && x.text === step.text) ? all.filter(x => x.id !== step.id) : all
}
