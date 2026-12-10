// @ts-nocheck
// supabase/functions/wake-alarm/index.ts
// ─────────────────────────────────────────────────────────────
// The next time you wake, for an iPhone Shortcut that sets the alarm.
//
//     GET /functions/v1/wake-alarm?k=<your key>          → 7:30 AM
//     GET /functions/v1/wake-alarm?k=<your key>&f=json   → { "time": "7:30 AM", ... }
//
// The app works the time out from your schedule (lib/goodnight.js nextWake)
// and keeps it in kv_store 'wake_alarm' whenever it is open. When that is
// already past (Bloom hasn't been opened since), the up-by time typed in
// settings stands in for it. With neither, the answer is "none", and the
// Shortcut leaves the alarms alone.
//
// No sign-in (a Shortcut can't sign in): the same private key as the check-in
// links (place_hook_keys) says whose it is. It only reads.
//
//     supabase functions deploy wake-alarm --no-verify-jwt
// ─────────────────────────────────────────────────────────────

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''

const db = (path: string) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
})

// '07:30' → '7:30 AM' (plain spaces, so Shortcuts reads it as a time).
function label(hhmm: string) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''))
  if (!m) return ''
  const h = Number(m[1]), min = Number(m[2])
  if (h > 23 || min > 59) return ''
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
}

Deno.serve(async (req) => {
  const q = new URL(req.url).searchParams
  const json = q.get('f') === 'json'
  const answer = (time: string, extra: Record<string, unknown> = {}, status = 200) => json
    ? new Response(JSON.stringify({ time: time || 'none', ...extra }), { status, headers: { 'Content-Type': 'application/json' } })
    : new Response((time || 'none') + '\n', { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })

  if (req.method !== 'GET') return answer('', { error: 'Use GET.' }, 405)
  const key = (q.get('k') || '').trim()
  if (!key) return answer('', { error: 'This link is missing its key. Copy it again from Bloom.' }, 400)
  const found = await db(`place_hook_keys?key=eq.${encodeURIComponent(key)}&select=user_id`)
  if (!found.ok) return answer('', { error: 'Bloom could not check the link right now.' }, 502)
  const [owner] = await found.json()
  if (!owner) return answer('', { error: 'This link is no longer active. Copy a fresh one from Bloom.' }, 403)

  const kv = await db(`kv_store?user_id=eq.${owner.user_id}&key=in.(wake_alarm,wellness_mind)&select=key,value`)
  const rows = kv.ok ? await kv.json() : []
  const of = (k: string) => rows.find((r: any) => r.key === k)?.value
  const w = of('wake_alarm')
  if (w && Number.isFinite(Number(w.at)) && Number(w.at) > Date.now() && typeof w.label === 'string' && w.label) {
    return answer(w.label, { at: new Date(Number(w.at)).toISOString(), from: w.from || '', title: w.title || '' })
  }
  const typed = label(of('wellness_mind')?.rules?.wakeTime || '')
  if (typed) return answer(typed, { from: 'typed' })
  return answer('')
})
