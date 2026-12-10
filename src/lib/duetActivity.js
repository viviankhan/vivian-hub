// src/lib/duetActivity.js
// What DUET (the Claude + ChatGPT message bus in the same database) says about
// when work happened and on which project. Read only: Bloom never writes to
// DUET's tables. Used by Insights → Goals to name Claude and ChatGPT sittings
// (lib/aiTime.js). Without DUET's tables, both return empty and nothing breaks.
import { supabase } from './storage.js'

// → [{ at (ms), project, sender }]
export async function fetchDuetActivity(days = 30) {
  if (!supabase) return []
  const since = new Date(Date.now() - days * 86400000).toISOString()
  const { data, error } = await supabase.from('duet_messages').select('created_at, project_id, sender').gte('created_at', since).order('created_at', { ascending: true }).limit(5000)
  if (error || !data) return []
  return data.map(r => ({ at: Date.parse(r.created_at), project: r.project_id || null, sender: r.sender || '' })).filter(r => Number.isFinite(r.at))
}
// → { id: name }
export async function fetchDuetProjects() {
  if (!supabase) return {}
  const { data, error } = await supabase.from('duet_projects').select('id, name')
  if (error || !data) return {}
  return Object.fromEntries(data.map(p => [p.id, p.name]))
}
