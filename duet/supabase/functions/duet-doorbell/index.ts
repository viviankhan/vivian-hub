// DUET doorbell. When Vivian writes in the DUET chat, the database pings this function, and it
// starts Claude's ring-only chat routine right away instead of waiting for the hourly run.
// The routine's key is kept encrypted in the database vault (she pastes it into DUET's
// Settings; see duet_doorbell_key.sql), or in this function's secret DUET_ROUTINE_TOKEN.
// Which routine to ring is duet_control.doorbell_routine (or the secret DUET_ROUTINE_ID).
// Without both, the function writes down that the key is missing and does nothing else.
// The database decides whether a call is due (duet_doorbell_claim): one call per 2 minutes,
// at most 20 an hour, and each of Vivian's messages is called about once.
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

async function rpc(name: string, args: Record<string, unknown> = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${name} ${res.status}: ${text.slice(0, 200)}`)
  return text ? JSON.parse(text) : null
}

const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async () => {
  try {
    const saved = await rpc('duet_doorbell_key').catch(() => null)
    const token = saved?.token || Deno.env.get('DUET_ROUTINE_TOKEN')
    const routine = saved?.routine || Deno.env.get('DUET_ROUTINE_ID')
    if (!token || !routine || !/^trig_[A-Za-z0-9]+$/.test(routine)) {
      await rpc('duet_doorbell_note', { p_state: 'no_token' })
      return reply({ status: 'no_token' })
    }
    const wake = await rpc('duet_doorbell_claim')
    if (!wake) return reply({ status: 'nothing_due' })

    const text = `Vivian wrote in the DUET chat. Message ids: ${wake.message_ids.join(', ')}. ` +
      'Read these in duet_messages and handle them now, as the saved prompt says.'
    let res: Response
    try {
      res = await fetch(`https://api.anthropic.com/v1/claude_code/routines/${routine}/fire`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'anthropic-version': '2023-06-01',
          'anthropic-beta': 'experimental-cc-routine-2026-04-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text }),
      })
    } catch (e) {
      // No retry here: each successful call starts a new session, so a blind retry could start two.
      await rpc('duet_doorbell_finish', { p_id: wake.id, p_status: 'failed', p_http: null, p_url: null, p_error: String(e) })
      return reply({ status: 'failed', error: 'network' }, 502)
    }
    const body = await res.text()
    if (res.ok) {
      const data = JSON.parse(body)
      await rpc('duet_doorbell_finish', { p_id: wake.id, p_status: 'fired', p_http: res.status, p_url: data.claude_code_session_url ?? null, p_error: null })
      await rpc('duet_doorbell_note', { p_state: 'ok' })
      return reply({ status: 'fired', messages: wake.message_ids.length })
    }
    await rpc('duet_doorbell_finish', { p_id: wake.id, p_status: 'failed', p_http: res.status, p_url: null, p_error: body })
    if (res.status === 401 || res.status === 403) await rpc('duet_doorbell_note', { p_state: 'bad_token' })
    return reply({ status: 'failed', http: res.status }, 502)
  } catch (e) {
    return reply({ status: 'error', error: String(e).slice(0, 200) }, 500)
  }
})
