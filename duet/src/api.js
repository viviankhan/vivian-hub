// Everything DUET reads and writes goes through here. The data lives in Vivian's Supabase
// project, in the duet_* tables. Every table only lets the DUET owner's own account in,
// so the public web address shows nothing to anyone else.
import { createClient } from '@supabase/supabase-js'
import { demoData } from './demo.js'
import { photoPath, shrink } from './images.js'

const URL_ = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

// With #demo at the end of the address, DUET shows made-up sample data and saves nothing.
export const demo = typeof location !== 'undefined' && location.hash === '#demo'
let demoStore = demo ? demoData() : null

export const configured = demo || Boolean(URL_ && KEY)

// Same sign-in storage as Bloom, so a browser already signed in to Bloom is signed in here too.
export const supabase = URL_ && KEY && !demo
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
  if (demo) return 'owner'
  return check(await supabase.rpc('duet_claim'))
}

// One read of everything the screens show. Small enough to load whole on a phone.
export async function loadAll() {
  if (demo) return { ...structuredClone(demoStore), loadedAt: new Date() }
  const q = t => supabase.from(t)
  const [control, projects, agents, messages, assignments, items, decisions, briefings, checkins, events, wakes] =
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
      q('duet_wakes').select('*').order('created_at', { ascending: false }).limit(30),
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
    // Calls that started Claude right away (the doorbell). Missing table: treat as none.
    wakes: wakes.error ? [] : wakes.data,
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

export async function sendMessage({ id, to, project, subject, body, priority = 'normal', replyTo = null, attachments = [] }) {
  const row = {
    id: id || newMessageId('vk'),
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
  if (attachments.length) row.attachments = attachments
  if (demo) { demoStore.messages.push({ ...row, created_at: new Date().toISOString() }); return row }
  return check(await supabase.from('duet_messages').insert(row).select().single())
}

// Stores the photos for one message, privately, and answers the list the message keeps:
// where each one is stored and its size.
export async function uploadPhotos(messageId, files) {
  if (demo) return files.map(f => ({ path: URL.createObjectURL(f), type: f.type, demo: true }))
  const { data } = await supabase.auth.getUser()
  if (!data?.user) throw new Error('Not signed in')
  const out = []
  for (const [i, file] of files.entries()) {
    const { blob, type, width, height } = await shrink(file)
    const path = photoPath(data.user.id, messageId, i, type)
    check(await supabase.storage.from('duet-images').upload(path, blob, { contentType: type, upsert: true }))
    out.push({ path, type, width, height })
  }
  return out
}

// A link to show a stored photo. Links expire after an hour, so each is kept for 50 minutes.
const photoLinks = new Map()
export async function photoUrl(path) {
  if (demo) return path
  const kept = photoLinks.get(path)
  if (kept && kept.until > Date.now()) return kept.url
  const { signedUrl } = check(await supabase.storage.from('duet-images').createSignedUrl(path, 3600))
  photoLinks.set(path, { url: signedUrl, until: Date.now() + 50 * 60000 })
  return signedUrl
}

// Keeps a note when the microphone fails on her phone (the browser's error code, whether it is
// an iPhone, whether DUET was opened from the home screen), so Claude can see why without asking.
export async function noteVoiceProblem(code, apple, homeScreen) {
  if (demo) return
  try {
    await logEvent('voice-problem', `mic: ${code}; iphone: ${apple ? 'yes' : 'no'}; home screen app: ${homeScreen ? 'yes' : 'no'}; ${navigator.userAgent}`.slice(0, 400), 'duet')
  } catch { /* a note that can't be saved changes nothing she sees */ }
}

async function logEvent(kind, summary, project_id = null) {
  await supabase.from('duet_events').insert({ actor: 'vivian', kind, summary, project_id })
}

export async function setPaused(paused, reason) {
  if (demo) return demoWrite('setPaused', arguments)
  const now = new Date().toISOString()
  check(await supabase.from('duet_control')
    .update({ paused, paused_at: paused ? now : null, pause_reason: paused ? (reason || null) : null, updated_at: now })
    .not('owner_id', 'is', null))
  await logEvent(paused ? 'pause' : 'resume', paused ? `Vivian paused DUET${reason ? ': ' + reason : ''}` : 'Vivian resumed DUET')
}

// Saves the key that lets DUET start Claude as soon as Vivian writes. The key goes straight
// to the database's locked store; the app never keeps or shows it again.
export async function setDoorbellKey(token) {
  if (demo) return
  check(await supabase.rpc('duet_set_doorbell_key', { p_token: token }))
}

export async function markSeen() {
  if (demo) return demoWrite('markSeen', arguments)
  await supabase.from('duet_control').update({ last_seen_at: new Date().toISOString() }).not('owner_id', 'is', null)
}

export async function answerDecision(id, status, answer) {
  if (demo) return demoWrite('answerDecision', arguments)
  check(await supabase.from('duet_decisions')
    .update({ status, answer: answer || null, answered_at: new Date().toISOString() }).eq('id', id))
  await logEvent('decision', `Vivian ${status} a decision${answer ? ': ' + answer.slice(0, 80) : ''}`)
}

export async function addItem(item) {
  if (demo) return demoWrite('addItem', arguments)
  check(await supabase.from('duet_items').insert({ created_by: 'vivian', ...item }))
  await logEvent(item.kind, `Vivian added ${item.kind.replace('_', ' ')}: ${item.title}`, item.project_id || null)
}

export async function setItemStatus(id, status) {
  if (demo) return demoWrite('setItemStatus', arguments)
  check(await supabase.from('duet_items').update({ status, updated_at: new Date().toISOString() }).eq('id', id))
}

export async function setProjectStatus(id, status) {
  if (demo) return demoWrite('setProjectStatus', arguments)
  check(await supabase.from('duet_projects').update({ status, updated_at: new Date().toISOString() }).eq('id', id))
  await logEvent('project', `Vivian set ${id} to ${status}`, id)
}

// Everything DUET holds, as one file, for a backup she keeps herself.
export async function exportAll() {
  const data = await loadAll()
  return new Blob([JSON.stringify({ exported_at: new Date().toISOString(), ...data }, null, 2)], { type: 'application/json' })
}

// In the demo, a change only alters the sample data in this tab.
function demoWrite(what, args) {
  const [a, b, c] = args
  if (what === 'setPaused') Object.assign(demoStore.control, { paused: a, paused_at: a ? new Date().toISOString() : null })
  if (what === 'answerDecision') Object.assign(demoStore.decisions.find(d => d.id === a) || {}, { status: b, answer: c || null })
  if (what === 'addItem') demoStore.items.unshift({ id: Date.now(), created_by: 'vivian', status: 'open', created_at: new Date().toISOString(), ...a })
  if (what === 'setItemStatus') Object.assign(demoStore.items.find(i => i.id === a) || {}, { status: b })
  if (what === 'setProjectStatus') Object.assign(demoStore.projects.find(p => p.id === a) || {}, { status: b })
}

// Calls fn whenever a message is added or changes, so the chat updates without waiting
// for the next 30-second refresh. Returns a function that stops listening.
export function onMessagesChange(fn) {
  if (demo || !supabase) return () => {}
  const channel = supabase.channel('duet-messages')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'duet_messages' }, () => fn())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'duet_wakes' }, () => fn())
    .subscribe()
  return () => { supabase.removeChannel(channel) }
}
