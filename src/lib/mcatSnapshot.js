// A stored snapshot isn't evidence of today's pacing unless it is dated today
// and carries an explicit, recognized mode and valid lesson totals.
export const MCAT_MODES = Object.freeze({
  push: { label:'Push day', cls:'is-push' },
  behind: { label:'Slightly behind', cls:'is-behind' },
  on: { label:'On track', cls:'is-on' },
  flex: { label:'Flex day', cls:'is-flex' },
})

const dateId = d => [d.getFullYear(), d.getMonth(), d.getDate()].join('-')
const count = x => (typeof x === 'number' || (typeof x === 'string' && /^\d+$/.test(x.trim()))) && Number.isInteger(Number(x)) && Number(x) >= 0
  ? Number(x) : null
const isoTime = s => typeof s === 'string' && /T\d\d:\d\d.*(?:Z|[+-]\d\d:\d\d)$/i.test(s) ? Date.parse(s) : NaN

export function mcatSnapshot(data, now = Date.now()) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { state:'missing', mode:null, updated:null, counts:null }
  const updated = isoTime(data.updated)
  const trustworthyTime = Number.isFinite(updated) && updated <= now + 5 * 60000
  const stale = trustworthyTime && (dateId(new Date(updated)) !== dateId(new Date(now)) || now - updated >= 86400000)
  const done = count(data.done), due = count(data.due), total = count(data.total)
  const counts = total > 0 && done != null && done <= total && due != null && due <= total ? { done,due,total } : null
  const mode = typeof data.mode === 'string' && Object.hasOwn(MCAT_MODES,data.mode) ? MCAT_MODES[data.mode] : null
  const state = stale ? 'stale' : trustworthyTime && mode && counts ? 'current' : 'invalid'
  return { state, mode:state==='current' ? mode : null, updated:trustworthyTime ? updated : null, counts }
}
