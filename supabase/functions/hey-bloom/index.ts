// @ts-nocheck
// supabase/functions/hey-bloom/index.ts
// ─────────────────────────────────────────────────────────────
// "Hey Bloom, I need to buy paper towels." An iPhone Shortcut named Bloom
// dictates what you say and sends it here; this makes it a to-do, on tomorrow
// unless you said a day, and answers with one line for Siri to say back.
//
//     POST /functions/v1/hey-bloom?k=<your key>     { "text": "I need to buy paper towels" }
//     GET  /functions/v1/hey-bloom?k=<your key>&text=I+need+to+buy+paper+towels
//
// tz (optional) is the time zone "tomorrow" is counted in; it defaults to
// US Central.
//
// No sign-in (a Shortcut can't sign in): the same private key as the check-in
// links (place_hook_keys) says whose it is. It adds one commitments row and
// nothing else.
//
//     supabase functions deploy hey-bloom --no-verify-jwt
// ─────────────────────────────────────────────────────────────

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''

// <hey-bloom>
const HB_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const HB_LEAD = [
  /^(hey|hi|ok|okay)\s+bloom\b[\s,.:!-]*/i,
  /^(please|so|um+|uh+|and)\b[\s,]*/i,
  /^(can|could|will|would)\s+you\s+/i,
  /^(remind|tell)\s+me\s+(to\s+|that\s+i\s+(need|have)\s+to\s+)?/i,
  /^(don'?t|do\s+not)\s+let\s+me\s+forget\s+(to\s+)?/i,
  /^i\s*('ve|\s+have)?\s*(really\s+)?(gotta|need|have|got|ought|want|should|must)\b\s*(to\s+)?/i,
  /^(add|put|make)\s+(a\s+)?(to-?\s?do|task|reminder|note)?\s*(to|for|that\s+says|:)?\s*/i,
]
const hbAddDays = (iso, n) => {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
// said: what was dictated. today: 'YYYY-MM-DD' where you are.
// → { text, date, when } or null when nothing usable was said.
//   when is how to say the day back: 'today' | 'tomorrow' | 'Friday'.
function heyBloom(said, today) {
  let s = String(said || '').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim()
  for (let moved = true; moved;) {
    moved = false
    for (const re of HB_LEAD) {
      const t = s.replace(re, '')
      if (t !== s && t.trim()) { s = t.trim(); moved = true }
    }
  }
  let date = hbAddDays(today, 1), when = 'tomorrow'
  const take = (re) => { const m = s.match(re); if (m) s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).trim(); return m }
  const dayRe = new RegExp(`\\b(?:(?:on|by|this|next|for)\\s+)?(${HB_DAYS.join('|')})\\b`, 'i')
  let m
  if (take(/\b(?:(?:by|for|before)\s+)?(?:tomorrow)(?:\s+(?:morning|afternoon|evening|night))?\b/i)) { /* the default */ }
  else if (take(/\b(?:(?:by|for)\s+)?(?:today|tonight|this\s+(?:morning|afternoon|evening))\b/i) || take(/\blater\s+today\b/i)) { date = today; when = 'today' }
  else if ((m = take(dayRe))) {
    const want = HB_DAYS.indexOf(m[1].toLowerCase())
    const now = new Date(today + 'T12:00:00Z').getUTCDay()
    const ahead = ((want - now + 7) % 7) || 7
    date = hbAddDays(today, ahead)
    when = HB_DAYS[want][0].toUpperCase() + HB_DAYS[want].slice(1)
  }
  s = s.replace(/\s+/g, ' ').replace(/^[\s,.:;-]+|[\s,.:;!-]+$/g, '').trim()
  if (!s) return null
  return { text: s[0].toUpperCase() + s.slice(1), date, when }
}
// </hey-bloom>

const say = (text, status = 200) =>
  new Response(text + '\n', { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })

const db = (path, init = {}) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
  ...init,
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
})

function todayIn(tz) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) }
  catch { return '' }
}

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'POST') return say('Method not allowed', 405)
  const q = new URL(req.url).searchParams
  const key = (q.get('k') || '').trim()
  if (!key) return say('This link is missing its key. Copy it again from Bloom.', 400)

  let said = q.get('text') || ''
  if (!said && req.method === 'POST') {
    const raw = await req.text()
    try { const j = JSON.parse(raw); said = typeof j === 'string' ? j : String(j?.text ?? '') } catch { said = raw }
  }
  said = said.slice(0, 300)

  const found = await db(`place_hook_keys?key=eq.${encodeURIComponent(key)}&select=user_id`)
  if (!found.ok) return say('Bloom could not check the link right now.', 502)
  const [owner] = await found.json()
  if (!owner) return say('This link is no longer active. Copy a fresh one from Bloom.', 403)

  const today = todayIn(q.get('tz') || 'America/Chicago') || todayIn('America/Chicago')
  const got = heyBloom(said, today)
  if (!got) return say('I did not catch anything to add.')

  const now = new Date()
  const res = await db('commitments', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ id: 'c-say-' + now.getTime().toString(36), user_id: owner.user_id, text: got.text, date: got.date, time: null, cat: '', done: false, created_at: now.toISOString() }),
  })
  if (!res.ok) {
    console.error('[hey-bloom] insert failed:', res.status, await res.text())
    return say('Bloom could not save that. Try again in a moment.', 502)
  }
  return say(`Added “${got.text}” for ${got.when}.`)
})
