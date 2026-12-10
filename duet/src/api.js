// Everything DUET reads and writes goes through here. The data lives in Vivian's Supabase
// project, in the duet_* tables. Every table only lets the DUET owner's own account in,
// so the public web address shows nothing to anyone else.
import { createClient } from '@supabase/supabase-js'

const URL_ = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

export const configured = Boolean(URL_ && KEY)

// Same sign-in storage as Bloom, so a browser already signed in to Bloom is signed in here too.
export const supabase = configured
  ? createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true } })
  : null

export const STATUSES = ['active', 'queued', 'completed', 'blocked', 'paused', 'unverified']

export const PEOPLE = {
  vivian: 'Vivian',
  'claude-exec': 'Executive Claude',
  'chatgpt-exec': 'Executive ChatGPT',
  gemini: 'Gemini',
  all: 'Everyone',
}

// A readable name for an agent id like "chatgpt-mgr:bloom".
export function who(id) {
  if (!id) return '—'
  if (PEOPLE[id]) return PEOPLE[id]
  const [kind, project] = id.split(':')
  if (kind === 'chatgpt-mgr') return `ChatGPT manager · ${project}`
  if (kind === 'claude-eng') return `Claude engineer · ${project}`
  return id
}

function check({ data, error }) {
  if (error) throw new Error(error.message || String(error))
  return data
}

export async function claim() {
  return check(await supabase.rpc('duet_claim'))
}

// One read of everything the screens show. Small enough to load whole on a phone.
export async function loadAll() {
  const q = t => supabase.from(t)
  const [control, projects, agents, messages, assignments, items, decisions, briefings, checkins, events] =
    await Promise.all([
      q('duet_control').select('*').maybeSingle(),
      q('duet_projects').select('*').order('sort').order('name'),
      q('duet_agents').select('*').order('id'),
      q('duet_messages').select('*').order('created_at', { ascending: false }).limit(300),
      q('duet_assignments').select('*').order('updated_at', { ascending: false }),
      q('duet_items').select('*').order('created_at', { ascending: false }),
      q('duet_decisions').select('*').order('created_at', { ascending: false }),
      q('duet_briefings').select('*').order('created_at', { ascending: false }).limit(20),
      q('duet_checkins').select('*').order('finished_at', { ascending: false }).limit(100),
      q('duet_events').select('*').order('created_at', { ascending: false }).limit(200),
    ])
  return {
    control: check(control),
    projects: check(projects),
    agents: check(agents),
    messages: check(messages).reverse(),
    assignments: check(assignments),
    items: check(items),
    decisions: check(decisions),
    briefings: check(briefings),
    checkins: check(checkins),
    events: check(events),
    loadedAt: new Date(),
  }
}

// Message ids follow the shared contract: a prefix for the sender, the UTC minute, and a
// short random tail. The id is the duplicate guard: the same id is never stored twice.
export function newMessageId(prefix = 'vk') {
  const t = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13)
  const tail = Math.random().toString(36).slice(2, 6)
  return `${prefix}-${t}-${tail}`
}

export async function sendMessage({ to, project, subject, body, priority = 'normal', replyTo = null }) {
  const row = {
    id: newMessageId('vk'),
    sender: 'vivian',
    recipient: to,
    project_id: project || null,
    subject: subject || null,
    body,
    priority,
    reply_to: replyTo,
    channel: 'app',
    status: 'new',
  }
  return check(await supabase.from('duet_messages').insert(row).select().single())
}

async function logEvent(kind, summary, project_id = null) {
  await supabase.from('duet_events').insert({ actor: 'vivian', kind, summary, project_id })
}

export async function setPaused(paused, reason) {
  const now = new Date().toISOString()
  check(await supabase.from('duet_control')
    .update({ paused, paused_at: paused ? now : null, pause_reason: paused ? (reason || null) : null, updated_at: now })
    .not('owner_id', 'is', null))
  await logEvent(paused ? 'pause' : 'resume', paused ? `Vivian paused DUET${reason ? ': ' + reason : ''}` : 'Vivian resumed DUET')
}

export async function markSeen() {
  await supabase.from('duet_control').update({ last_seen_at: new Date().toISOString() }).not('owner_id', 'is', null)
}

export async function answerDecision(id, status, answer) {
  check(await supabase.from('duet_decisions')
    .update({ status, answer: answer || null, answered_at: new Date().toISOString() }).eq('id', id))
  await logEvent('decision', `Vivian ${status} a decision${answer ? ': ' + answer.slice(0, 80) : ''}`)
}

export async function addItem(item) {
  check(await supabase.from('duet_items').insert({ created_by: 'vivian', ...item }))
  await logEvent(item.kind, `Vivian added ${item.kind.replace('_', ' ')}: ${item.title}`, item.project_id || null)
}

export async function setItemStatus(id, status) {
  check(await supabase.from('duet_items').update({ status, updated_at: new Date().toISOString() }).eq('id', id))
}

export async function setProjectStatus(id, status) {
  check(await supabase.from('duet_projects').update({ status, updated_at: new Date().toISOString() }).eq('id', id))
  await logEvent('project', `Vivian set ${id} to ${status}`, id)
}

// Everything DUET holds, as one file, for a backup she keeps herself.
export async function exportAll() {
  const data = await loadAll()
  return new Blob([JSON.stringify({ exported_at: new Date().toISOString(), ...data }, null, 2)], { type: 'application/json' })
}
