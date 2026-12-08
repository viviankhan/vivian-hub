// src/lib/routineBlocks.js
// ─────────────────────────────────────────────────────────────
// Routines are gone; a routine becomes a time block.
//
// A routine was a named group that tasks were filed under ("Morning routine":
// Rise and Shine, Walk Prince, Breakfast). A time block does the same job in
// a way that matches the rest of the day: it has a start and an end, and
// whatever falls inside it sits inside it. So each routine that still has
// timed repeating tasks becomes one repeating block spanning them, the tasks
// stay exactly as they are (minus the filing), and the routine list empties.
//
//   routineBlocksPlan({ routines, rows, meta, today }) →
//     { blocks: [{ id, label, cat, days, startDate, freq, durationMins, color, icon, block: true }],
//       unfile: [recurring ids whose `routine` should be dropped] }
//   rows: recurring task rows [{ id, label, days, startDate, endDate, cat }]
//   meta: recurring_meta { id: { routine, durationMins, freq, … } }
//
// Pure: tests/routineBlocks.test.mjs. The app applies the plan once (App.jsx).
// ─────────────────────────────────────────────────────────────

const DEFAULT_TASK_MINS = 15
const DAY_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

// "7:15 AM — Walk Prince" → 435. Null when the label has no time.
export function labelMins(label) {
  const m = /^~?(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(String(label || '').trim())
  if (!m) return null
  let h = +m[1]
  const min = +m[2], ap = (m[3] || '').toUpperCase()
  if (ap === 'PM' && h < 12) h += 12
  if (ap === 'AM' && h === 12) h = 0
  return h > 23 || min > 59 ? null : h * 60 + min
}
export function minsLabel(mins) {
  const h = Math.floor(mins / 60), m = mins % 60
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export function routineBlocksPlan({ routines = [], rows = [], meta = {}, today = '' } = {}) {
  const blocks = [], unfile = []
  const known = new Set((routines || []).map(r => r.id))
  for (const row of rows || []) if (meta[row.id]?.routine) unfile.push(row.id)   // every filing goes, orphaned ones too
  for (const r of routines || []) {
    const members = (rows || []).filter(row => meta[row.id]?.routine === r.id && !meta[row.id]?.block
      && (!row.endDate || !today || row.endDate >= today) && labelMins(row.label) != null)
    if (!members.length || !known.has(r.id)) continue
    const start = Math.min(...members.map(m => labelMins(m.label)))
    const end = Math.max(...members.map(m => labelMins(m.label) + (Number(meta[m.id]?.durationMins) || DEFAULT_TASK_MINS)))
    // Every day if any step is; otherwise the days its steps cover.
    const daily = members.some(m => !(m.days || []).length && (meta[m.id]?.freq || 'daily') === 'daily')
    const days = daily ? [] : DAY_ORDER.filter(d => members.some(m => (m.days || []).includes(d)))
    blocks.push({
      id: 'r-blk-' + r.id, label: `${minsLabel(start)} — ${r.name || 'Routine'}`, cat: members[0].cat || 'personal',
      days, startDate: today || null, freq: daily ? 'daily' : 'weekly',
      durationMins: Math.max(15, Math.min(end, 24 * 60) - start), color: r.tint || '#D9C7EE', ...(r.icon ? { icon: r.icon } : {}), block: true,
    })
  }
  return { blocks, unfile }
}
