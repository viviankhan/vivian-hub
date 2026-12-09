// supabase/functions/web-sync/index.ts
// ─────────────────────────────────────────────────────────────
// Reads each person's NextDNS log and stores, per five minutes, how many
// lookups each site got (see supabase_web_sync.sql). Runs on a timer; calling
// it twice changes nothing, because every run recomputes whole buckets from a
// little before where the last one stopped.
//
// NextDNS API, as documented: GET /profiles/{id}/logs with X-Api-Key, `from`
// (ISO time), `sort=asc`, `limit` up to 1000, and a `cursor` for the next page.
// Each entry has `timestamp` and `domain`, usually `root` too, and a `device`
// ({ id, name, model }) when the device was set up with a name; that name is
// kept so the phone and the laptop can be told apart.
//
//     supabase functions deploy web-sync
// ─────────────────────────────────────────────────────────────

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const db = (path: string, init: RequestInit = {}) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
  ...init,
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
})

const BUCKET_MS = 5 * 60 * 1000
const FIRST_RUN_MS = 24 * 3600 * 1000      // how far back the first read goes
const KEEP_DAYS = 45
const MAX_PAGES = 12

// "www.video.crunchyroll.com" → "crunchyroll.com" when the log gives no root.
function rootOf(domain: string): string {
  const parts = String(domain || '').toLowerCase().replace(/\.$/, '').split('.').filter(Boolean)
  if (parts.length <= 2) return parts.join('.')
  const two = parts.slice(-2).join('.')
  return /^(co|com|org|net|ac|gov|edu)\.[a-z]{2}$/.test(two) ? parts.slice(-3).join('.') : two
}

// The name a device was given when NextDNS was set up on it ("iPhone",
// "Laptop"); its model when it has no name; '' when the log says neither.
// deno-lint-ignore no-explicit-any
function deviceOf(d: any): string {
  const name = d && typeof d === 'object' ? (d.name || d.model || '') : ''
  return String(name).replace(/[|\u0000-\u001f]/g, ' ').trim().slice(0, 40)
}

// deno-lint-ignore no-explicit-any
async function syncOne(src: any) {
  const now = Date.now()
  const last = src.cursor_at ? Date.parse(src.cursor_at) : now - FIRST_RUN_MS
  // From the start of the bucket before the last one seen: whole buckets only.
  const from = Math.floor((last - BUCKET_MS) / BUCKET_MS) * BUCKET_MS
  const counts = new Map<string, number>()
  let cursor = '', newest = last, pages = 0
  while (pages < MAX_PAGES) {
    const url = `https://api.nextdns.io/profiles/${encodeURIComponent(src.profile_id)}/logs?from=${encodeURIComponent(new Date(from).toISOString())}&sort=asc&limit=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    const res = await fetch(url, { headers: { 'X-Api-Key': src.api_key } })
    if (!res.ok) throw new Error(`NextDNS answered ${res.status}: ${(await res.text()).slice(0, 160)}`)
    const json = await res.json()
    const rows = Array.isArray(json?.data) ? json.data : []
    for (const r of rows) {
      const t = Date.parse(r.timestamp)
      const root = String(r.root || rootOf(r.domain) || '').toLowerCase()
      if (!Number.isFinite(t) || !root || root.length > 120) continue
      const key = `${Math.floor(t / BUCKET_MS) * BUCKET_MS}|${root}|${deviceOf(r.device)}`
      counts.set(key, (counts.get(key) || 0) + 1)
      if (t > newest) newest = t
    }
    pages++
    cursor = json?.meta?.pagination?.cursor || ''
    if (!cursor || !rows.length) break
  }
  const out = [...counts].map(([k, n]) => { const [b, root, device] = k.split('|'); return { user_id: src.user_id, bucket: new Date(+b).toISOString(), root, device, n } })
  for (let i = 0; i < out.length; i += 500) {
    const put = await db('web_visits?on_conflict=user_id,bucket,root,device', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(out.slice(i, i + 500)) })
    if (!put.ok) throw new Error(`could not save visits (${put.status}): ${(await put.text()).slice(0, 160)}`)
  }
  await db(`web_visits?user_id=eq.${src.user_id}&bucket=lt.${encodeURIComponent(new Date(now - KEEP_DAYS * 86400000).toISOString())}`, { method: 'DELETE' })
  return { rows: out.length, pages, newest }
}

Deno.serve(async () => {
  const found = await db('web_sync_sources?select=*')
  if (!found.ok) return Response.json({ error: 'could not read web_sync_sources' }, { status: 502 })
  const report = []
  for (const src of await found.json()) {
    try {
      const r = await syncOne(src)
      await db(`web_sync_sources?user_id=eq.${src.user_id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ cursor_at: new Date(r.newest).toISOString(), last_ok: new Date().toISOString(), last_error: null }) })
      report.push({ rows: r.rows, pages: r.pages })
    } catch (e) {
      const msg = String((e as Error)?.message || e).slice(0, 300)
      console.error('[web-sync]', msg)
      await db(`web_sync_sources?user_id=eq.${src.user_id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ last_error: msg }) })
      report.push({ error: msg })
    }
  }
  return Response.json({ ok: true, report })
})
