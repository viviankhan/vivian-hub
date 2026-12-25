// src/lib/duetActivity.js
// What DUET (the Claude + ChatGPT message bus in the same database) says about
// when work happened and on which project. Read only: Bloom never writes to
// DUET's tables. Used by Insights → Goals to name Claude and ChatGPT sittings
// (lib/aiTime.js). Without DUET's tables, both return empty and nothing breaks.
import { supabase } from './storage.js'
import { readTable } from './paging.js'

// → [{ at (ms), project, sender }]
export async function fetchDuetActivity(days = 30) {
  if (!supabase) return []
  const since = new Date(Date.now() - days * 86400000).toISOString()
  const { rows } = await readTable(supabase, 'duet_messages', { columns: 'id, created_at, project_id, sender', order: ['created_at', 'id'], where: q => q.gte('created_at', since) })
  return rows.map(r => ({ at: Date.parse(r.created_at), project: r.project_id || null, sender: r.sender || '' })).filter(r => Number.isFinite(r.at))
}
// → { id: name }
export async function fetchDuetProjects() {
  if (!supabase) return {}
  const { rows } = await readTable(supabase, 'duet_projects', { columns: 'id, name' })
  return Object.fromEntries(rows.map(p => [p.id, p.name]))
}
