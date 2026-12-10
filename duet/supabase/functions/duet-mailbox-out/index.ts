// Gives the Mailbox sheet DUET's current facts, so ChatGPT starts each run from what is true now
// instead of an old copy. The Mailbox bridge script (running as Vivian) calls this once a minute
// and writes three tabs: Projects (each project as DUET has it), Delivery (each of Vivian's chat
// messages with its id, when it was stored, and each linked reply with its times) and Briefing
// (the current State line, added again only when it changes). For photos Vivian attached in the
// chat it also hands over links that expire after an hour, so the script can save a private
// copy in her own Drive, where ChatGPT can read it.
// Who may call: only a Google sign-in token for Vivian's own Google account (DUET_OWNER_EMAIL).
// It only reads; nothing in DUET changes.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const OWNER_EMAIL = (Deno.env.get('DUET_OWNER_EMAIL') || '').toLowerCase()

const reply = (body: unknown, status = 200) =>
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

const read = async (path: string) => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  })
  if (!res.ok) throw new Error(`${path.split('?')[0]}: ${res.status}`)
  return res.json()
}

// When a message reached DUET: a chat message is stored as it is sent; a Mailbox row is stored
// when it is copied over, which is when mirrored_at is set.
const reached = (m: Record<string, string | null>) => (m.channel === 'mailbox' ? m.mirrored_at || m.created_at : m.created_at)
const utc = (t: string | null | undefined) => (t ? new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z') : '')

Deno.serve(async req => {
  if (req.method !== 'POST') return reply({ error: 'POST only' }, 405)
  if (!(await signedInAsOwner(req))) return reply({ error: 'not allowed' }, 401)
  try {
    const since = new Date(Date.now() - 48 * 3600e3).toISOString()
    const [projects, messages, control] = await Promise.all([
      read('duet_projects?select=id,name,status,chatgpt_manager,claude_engineer,next_actions,outstanding,current_state,updated_at,sort&order=sort.asc,id.asc'),
      read(`duet_messages?select=id,sender,recipient,channel,created_at,mirrored_at,reply_to,attachments&created_at=gte.${since}&order=created_at.asc&limit=1000`),
      read('duet_control?select=briefing_state,briefing_state_at,usage_pct,usage_noted_at,chatgpt_usage_pct,chatgpt_usage_noted_at,doorbell_state&limit=1'),
    ])

    const projectRows = projects.map((p: Record<string, unknown>) => [
      p.id, p.name, p.status, p.chatgpt_manager || 'none: Claude only', p.claude_engineer || '',
      (p.next_actions as string[] | null)?.[0] || (p.outstanding as string[] | null)?.[0] || '',
      p.current_state || '', utc(p.updated_at as string),
    ])

    const delivery: string[][] = []
    for (const v of messages.filter((m: Record<string, string>) => m.sender === 'vivian')) {
      const replies = messages.filter((m: Record<string, string>) => m.reply_to === v.id)
      const base = [v.id, utc(reached(v))]
      if (!replies.length) delivery.push([...base, '', '', '', '', '', ''])
      for (const r of replies)
        delivery.push([...base, r.id, r.sender, r.recipient, utc(r.created_at), utc(reached(r)), r.channel])
    }

    // Links for her photos, so the script can copy each one into Drive once.
    const photos: Record<string, string>[] = []
    for (const m of messages.filter((m: Record<string, unknown>) => m.sender === 'vivian'))
      for (const a of (m.attachments || []) as Record<string, string>[]) {
        const res = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/duet-images/${a.path}`, {
          method: 'POST',
          headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ expiresIn: 3600 }),
        })
        if (!res.ok) continue
        const { signedURL } = await res.json()
        photos.push({ message_id: m.id as string, path: a.path, type: a.type || 'image/jpeg', url: `${SUPABASE_URL}/storage/v1${signedURL}` })
      }

    // Her messages that ChatGPT should answer and hasn't yet, from the last 6 hours, for the
    // optional email wake.
    const recent = Date.now() - 6 * 3600e3
    const forChatgpt = messages
      .filter((m: Record<string, string>) => m.sender === 'vivian' && ['all', 'chatgpt-exec'].includes(m.recipient) &&
        new Date(m.created_at).getTime() > recent &&
        !messages.some((r: Record<string, string>) => r.reply_to === m.id && r.sender === 'chatgpt-exec'))
      .map((m: Record<string, string>) => m.id)

    const c = control[0] || {}
    return reply({
      projects: projectRows,
      delivery,
      photos,
      for_chatgpt: forChatgpt,
      state: c.briefing_state ? { text: c.briefing_state, at: utc(c.briefing_state_at) } : null,
      usage: { claude_pct: c.usage_pct, claude_at: utc(c.usage_noted_at), chatgpt_pct: c.chatgpt_usage_pct, chatgpt_at: utc(c.chatgpt_usage_noted_at) },
    })
  } catch (e) {
    return reply({ error: String(e) }, 500)
  }
})
