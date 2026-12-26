// supabase/functions/parse-receipt/index.ts
// ─────────────────────────────────────────────────────────────
// Receipt scanner for the B&B tracker. The app posts a downscaled receipt photo
// (base64) plus the user's known expense categories; this asks an open
// model run by Cloudflare to read the receipt and return the structured fields the expense
// form pre-fills. The app shows the draft for review — nothing here writes to
// the database.
//
// Needs the ai_door table (below).
//     supabase functions deploy parse-receipt
//
// Runs on Supabase Edge Functions (Deno). verify_jwt is off (see config.toml)
// so the browser's CORS preflight isn't rejected before the function runs.
// ─────────────────────────────────────────────────────────────

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const ANON = Deno.env.get('SUPABASE_ANON_KEY') || ''
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''

// Daily AI allowance per account (see use_ai_quota in supabase_security_fixes.sql).
// Counts this call and says whether it fits; set the AI_DAILY_* secrets to
// change a limit. Without the service key or the database function (an older
// project), calls aren't limited, so the AI keeps working.
async function underQuota(userId: string, kind: string, limit: number): Promise<boolean> {
  if (!SERVICE_KEY || !userId || !(limit > 0)) return true
  const headers: Record<string, string> = { apikey: SERVICE_KEY, 'Content-Type': 'application/json' }
  if (SERVICE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SERVICE_KEY}`
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/use_ai_quota`, {
      method: 'POST', headers, body: JSON.stringify({ p_user: userId, p_kind: kind, p_limit: limit }),
    })
    if (!r.ok) { console.error('[quota] check failed:', r.status, (await r.text()).slice(0, 200)); return true }
    return (await r.json()) === true
  } catch (e) { console.error('[quota] check failed:', e); return true }
}
const dailyLimit = (name: string, fallback: number) => {
  const n = Number(Deno.env.get(name))
  return Number.isFinite(n) && n > 0 ? n : fallback
}
const quotaError = (what: string) =>
  json({ error: `You’ve reached today’s limit for ${what}. It resets at midnight (UTC).`, status: 'quota' }, 429)

// ── The AI: Gemma 4, an open model, run by Cloudflare (Workers AI) ──
// Chosen because Cloudflare says it doesn't train on what is sent:
// https://developers.cloudflare.com/workers-ai/platform/data-usage/
// Free up to a daily allowance, then it stops. Nothing falls back to a service
// that trains on what it's sent. It is reached through a small private Worker
// (cloudflare/bloom-ai.js); its address and key sit in the ai_door table, which
// only these functions can read (supabase_ai_door.sql).
// The same block is in parse-event, parse-receipt and parse-meal.
let door: { url: string; key: string } | null = null
async function aiDoor() {
  if (door || !SERVICE_KEY) return door
  const headers: Record<string, string> = { apikey: SERVICE_KEY }
  if (SERVICE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SERVICE_KEY}`
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/ai_door?select=url,key`, { headers })
    const row = r.ok ? (await r.json())?.[0] : null
    if (row?.key && /^https:/.test(row?.url || '')) door = { url: row.url, key: row.key }
  } catch { /* not reachable just now: asked again next time */ }
  return door
}
type Picture = { data: string; mimeType: string }
// → what it said, whether it was cut short, and a status: 504 too slow, 0 no answer.
async function askAi(prompt: string, pictures: Picture[], { temperature = 0.1, maxTokens = 2000, ms = 60_000 } = {}): Promise<{ text: string; cut: boolean; status: number }> {
  try {
    const at = await aiDoor()
    if (!at) return { text: '', cut: false, status: 0 }
    const r = await fetch(at.url, {
      method: 'POST', signal: AbortSignal.timeout(ms), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${at.key}` },
      body: JSON.stringify({
        temperature, max_completion_tokens: maxTokens,
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, ...pictures.map(p => ({ type: 'image_url', image_url: { url: `data:${p.mimeType};base64,${p.data}` } }))] }],
        chat_template_kwargs: { enable_thinking: false }, response_format: { type: 'json_object' },
      }),
    })
    // Only the number is logged, never what was sent or said.
    if (!r.ok) { console.error('[ai] status', r.status); return { text: '', cut: false, status: r.status } }
    const c = (await r.json())?.choices?.[0]
    return { text: typeof c?.message?.content === 'string' ? c.message.content : '', cut: c?.finish_reason === 'length', status: 200 }
  } catch (e) {
    const slow = /Timeout|Abort/.test((e as Error)?.name || '')
    console.error('[ai]', slow ? 'too slow' : 'unreachable')
    return { text: '', cut: false, status: slow ? 504 : 0 }
  }
}

Deno.serve(async (req) => {
 try {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  if (!(await aiDoor())) return json({ error: 'The receipt reader isn’t switched on yet.' }, 503)

  // verify_jwt is off (for the CORS preflight), and every call spends the
  // free allowance, so only a signed-in Bloom user may make one.
  const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON, Authorization: req.headers.get('authorization') || '' } })
  if (!who.ok) return json({ error: 'Sign in first.' }, 401)
  const caller = await who.json().catch(() => null)
  if (!(await underQuota(caller?.id, 'receipt', dailyLimit('AI_DAILY_RECEIPTS', 30)))) return quotaError('receipt scans')

  let body: { image?: string; today?: string; categories?: string[] }
  try { body = await req.json() } catch { return json({ error: 'Bad JSON body' }, 400) }

  const image = (body.image || '').trim()
  if (!image) return json({ error: 'No image to scan.' }, 400)
  // A downscaled JPEG is well under this; guard against a full-res upload.
  if (image.length > 8_000_000) return json({ error: 'That image is too large — try a smaller photo.' }, 413)
  const today = (body.today || new Date().toISOString().slice(0, 10)).slice(0, 10)
  const cats = Array.isArray(body.categories) ? body.categories.slice(0, 40).map(String) : []
  const catList = cats.length ? cats.join(', ') : '(none provided)'

  const prompt =
`You are reading a photo of a RECEIPT or INVOICE for a small bed-and-breakfast's expense records.
Extract the details as a single JSON object (no prose, no markdown, no code fences) of exactly this shape:
{"vendor":"","date":"YYYY-MM-DD","total":0,"currency":"USD","category":"","paidTo":"","description":"","lineItems":[{"name":"","amount":0}]}

Rules:
- "vendor" / "paidTo": the business or person paid (paidTo defaults to the vendor).
- "date": the receipt date as YYYY-MM-DD. Today is ${today} — if the year is ambiguous, prefer the most recent past date. If no date is visible, use "".
- "total": the GRAND TOTAL actually paid, as a number (no currency symbol). Prefer the amount labeled total/amount due/balance.
- "currency": ISO code if shown (USD, EUR, CAD…), else "USD".
- "category": choose the single best fit from this list if one clearly applies, otherwise a short lowercase category of your own (e.g. "supplies", "utilities", "maintenance", "food", "cleaning"): ${catList}
- "description": a short human summary of what was bought (e.g. "cleaning supplies and paper goods").
- "lineItems": up to 15 notable items with their amounts; [] if not itemized or unclear.
- Only use what is visible on the receipt. Never invent a total or a date. If the image is not a receipt, return the shape with empty strings and total 0.`

  const { text: raw, status } = await askAi(prompt, [{ data: image.replace(/^data:[^,]*,/, ''), mimeType: 'image/jpeg' }], { maxTokens: 2500 })
  if (status === 429) return json({ error: 'Today’s free AI allowance is used up, or it’s busy. Try again in a minute; the allowance is back at midnight UTC.' }, 503)
  if (status !== 200) return json({ error: 'The receipt couldn’t be read right now. Try again in a minute.', status }, 502)
  if (!raw) return json({ error: 'The AI returned nothing usable.' }, 502)

  let parsed: any
  const cleaned = String(raw).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  try {
    parsed = JSON.parse(cleaned)
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/)
    try { parsed = m ? JSON.parse(m[0]) : null } catch { parsed = null }
    if (!parsed) return json({ error: 'AI returned unparseable JSON.' }, 502)
  }

  // Normalize + clamp.
  const clampDate = (d: any): string => {
    if (!d) return ''
    const s = String(d).trim()
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
    const t = Date.parse(s)
    if (!Number.isNaN(t)) { const dt = new Date(t); return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}` }
    return ''
  }
  const num = (v: any) => { const n = Number(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : 0 }
  const lineItems = Array.isArray(parsed.lineItems)
    ? parsed.lineItems.map((it: any) => ({ name: String(it?.name || '').trim().slice(0, 120), amount: num(it?.amount) })).filter((it: any) => it.name).slice(0, 15)
    : []

  return json({
    vendor: String(parsed.vendor || '').trim().slice(0, 160),
    date: clampDate(parsed.date),
    total: Math.max(0, num(parsed.total)),
    currency: String(parsed.currency || 'USD').trim().slice(0, 8).toUpperCase(),
    category: String(parsed.category || '').trim().slice(0, 60),
    paidTo: String(parsed.paidTo || parsed.vendor || '').trim().slice(0, 160),
    description: String(parsed.description || '').trim().slice(0, 400),
    lineItems,
  })
 } catch (e) {
  return json({ error: `The scanner hit an unexpected error: ${(e as Error)?.message || e}`, stack: String((e as Error)?.stack || '').slice(0, 600) }, 500)
 }
})
