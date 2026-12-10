// Brings ChatGPT's Mailbox rows into the DUET chat within a minute, instead of waiting for
// Claude's hourly run to copy them. A small Apps Script attached to the Mailbox sheet runs as
// Vivian every minute and posts ChatGPT's new rows here.
// Who may post: only a Google sign-in token for Vivian's own Google account. Her address is the
// DUET_OWNER_EMAIL secret, so it isn't in this public repository. No shared password is needed.
// What may be posted: only rows written by chatgpt-exec, stored once each under their own id.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const OWNER_EMAIL = (Deno.env.get('DUET_OWNER_EMAIL') || '').toLowerCase()

const ID = /^cg-\d{8}T\d{4}-[a-z0-9]{4}$/
const TO = new Set(['claude-exec', 'vivian', 'all'])
const PRIORITY = new Set(['low', 'normal', 'high', 'urgent'])

const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function signedInAsOwner(req: Request) {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token || !OWNER_EMAIL) return false
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`)
  if (!res.ok) return false
  const info = await res.json()
  return String(info.email || '').toLowerCase() === OWNER_EMAIL && String(info.email_verified) === 'true' &&
    ['accounts.google.com', 'https://accounts.google.com'].includes(info.iss)
}

const text = (v: unknown, max: number) => (v === null || v === undefined || v === '' ? null : String(v).slice(0, max))

Deno.serve(async req => {
  if (req.method !== 'POST') return reply({ error: 'POST only' }, 405)
  if (!(await signedInAsOwner(req))) return reply({ error: 'not allowed' }, 401)
  let rows: Record<string, unknown>[]
  try { rows = (await req.json()).rows } catch { return reply({ error: 'bad body' }, 400) }
  if (!Array.isArray(rows)) return reply({ error: 'rows missing' }, 400)

  const stored: string[] = [], refused: string[] = []
  for (const r of rows.slice(0, 50)) {
    const id = String(r.id || '')
    const created = new Date(String(r.created_at_utc || ''))
    if (!ID.test(id) || r.from !== 'chatgpt-exec' || !TO.has(String(r.to)) || !String(r.body || '').trim() ||
        isNaN(created.getTime())) { refused.push(id); continue }
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/duet_agent_post`, {
      method: 'POST',
      headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_id: id, p_sender: 'chatgpt-exec', p_recipient: String(r.to), p_body: String(r.body).slice(0, 20000),
        p_subject: text(r.subject, 300), p_project: text(r.project, 80), p_assignment: text(r.assignment, 80),
        p_priority: PRIORITY.has(String(r.priority)) ? String(r.priority) : 'normal',
        p_reply_to: text(r.reply_to, 80), p_hop: Number.isInteger(Number(r.hop)) ? Number(r.hop) : 0,
        p_channel: 'mailbox', p_created_at: created.toISOString(), p_status: 'new',
      }),
    })
    if (res.ok) stored.push(id); else refused.push(id)
  }
  return reply({ stored, refused })
})
