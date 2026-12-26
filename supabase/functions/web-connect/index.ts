// supabase/functions/web-connect/index.ts
// ─────────────────────────────────────────────────────────────
// Sets up the websites log (NextDNS) so a person only has to paste a key.
//
//   POST { apiKey, profileId? }   signed in
//     Checks the key with NextDNS, finds the configuration to read (or makes
//     one called Bloom when the account has none) and saves both in the
//     person's own web_sync_sources row. web-sync reads the log from there.
//       → { profileId, logsOff } | { choose: [{ id, name }] } | { error }
//     `choose` comes back when the account has several and none is known yet;
//     nothing is saved until one is sent back as profileId.
//
//   GET ?id=<configuration ID>&name=<device name>
//     The settings profile an iPhone, iPad or Mac installs so its lookups go
//     to that configuration under that name. No sign-in: a download can't
//     carry one, and it holds nothing but the ID and the name it was asked for.
//
// NextDNS API: GET /profiles → { data: [{ id, name, … }] }, POST /profiles
// { name } → { data: { id } }, with X-Api-Key.
//
// verify_jwt is off (config.toml) for the browser's CORS preflight and the
// download; a POST checks the caller's session itself. The key is never logged
// or sent back.
//
//     supabase functions deploy web-connect
// ─────────────────────────────────────────────────────────────

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const ANON = Deno.env.get('SUPABASE_ANON_KEY') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const db = (path: string, init: RequestInit = {}) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
  ...init,
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
})

const ID = /^[a-z0-9]{4,12}$/i
const escapeXml = (s: string) => s.replace(/[<>&'"]/g, c => `&#${c.charCodeAt(0)};`)

// The same ID and name always give the same identifiers, so installing it
// again replaces the old copy instead of adding a second one.
async function uuidFor(text: string): Promise<string> {
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
    .slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`.toUpperCase()
}

async function settingsProfile(id: string, name: string): Promise<string> {
  const server = `https://dns.nextdns.io/${id}/${encodeURIComponent(name)}`
  const base = `app.bloom.websites.${id.toLowerCase()}`
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>DNSSettings</key>
      <dict>
        <key>DNSProtocol</key>
        <string>HTTPS</string>
        <key>ServerURL</key>
        <string>${escapeXml(server)}</string>
      </dict>
      <key>PayloadDisplayName</key>
      <string>Bloom websites (NextDNS)</string>
      <key>PayloadIdentifier</key>
      <string>${base}.dns</string>
      <key>PayloadType</key>
      <string>com.apple.dnsSettings.managed</string>
      <key>PayloadUUID</key>
      <string>${await uuidFor(`dns|${id}|${name}`)}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>Sends this device's website lookups to your NextDNS account as "${escapeXml(name)}", where Bloom reads them.</string>
  <key>PayloadDisplayName</key>
  <string>Bloom websites (${escapeXml(name)})</string>
  <key>PayloadIdentifier</key>
  <string>${base}</string>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${await uuidFor(`profile|${id}|${name}`)}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`
}

class Said extends Error { status: number; constructor(msg: string, status = 400) { super(msg); this.status = status } }

// deno-lint-ignore no-explicit-any
async function nextdns(path: string, key: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`https://api.nextdns.io${path}`, { ...init, headers: { 'X-Api-Key': key, 'Content-Type': 'application/json' } })
  if (res.status === 401 || res.status === 403) throw new Said('NextDNS didn’t accept that key. Copy it again from the bottom of its Account page.')
  if (!res.ok) throw new Said(`NextDNS didn’t answer properly (${res.status}). Try again in a minute.`, 502)
  const body = await res.json()
  // Some of its refusals come back as a 200 with a list of errors.
  if (body?.errors?.length) throw new Said('NextDNS turned that down. Check the key and try again.')
  return body
}

async function connect(req: Request) {
  const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON, Authorization: req.headers.get('authorization') || '' } })
  const userId = who.ok ? (await who.json())?.id : ''
  if (!userId) throw new Said('Sign in first.', 401)

  const body = await req.json().catch(() => ({}))
  const key = String(body?.apiKey || '').trim()
  if (!/^[\x21-\x7e]{8,200}$/.test(key)) throw new Said('That doesn’t look like an API key. Copy only the key from the bottom of NextDNS’s Account page.')

  const had = await db(`web_sync_sources?user_id=eq.${userId}&select=profile_id`)
  if (!had.ok) throw new Said('Bloom couldn’t open its own settings. Try again in a minute.', 502)
  const before = (await had.json())?.[0]?.profile_id || ''

  const listed = (await nextdns('/profiles', key))?.data
  if (!Array.isArray(listed)) throw new Said('NextDNS didn’t answer properly. Try again in a minute.', 502)
  // deno-lint-ignore no-explicit-any
  const all = listed.filter((p: any) => ID.test(String(p?.id || ''))).map((p: any) => ({ id: String(p.id), name: String(p.name || p.id) }))

  // The one picked, else the one already in use, else the only one there is.
  const picked = String(body?.profileId || '')
  if (picked && !all.some(p => p.id === picked)) throw new Said('That configuration isn’t in this NextDNS account.')
  let profileId = picked || all.find(p => p.id === before)?.id || (all.length === 1 ? all[0].id : '')
  if (!profileId && all.length) return { choose: all }
  if (!profileId) {
    profileId = String((await nextdns('/profiles', key, { method: 'POST', body: JSON.stringify({ name: 'Bloom' }) }))?.data?.id || '')
    if (!ID.test(profileId)) throw new Said('NextDNS didn’t make a configuration. Make one on its site, then try again.', 502)
  }

  // A different configuration has its own log, so it is read from the start.
  const row = { user_id: userId, profile_id: profileId, api_key: key, last_error: null, ...(profileId === before ? {} : { cursor_at: null, last_ok: null }) }
  const put = await db('web_sync_sources?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) })
  if (!put.ok) throw new Said('Bloom couldn’t save the key. Try again in a minute.', 502)

  // With its logs switched off there is nothing to read. Only a plain "off"
  // counts; no answer here doesn't undo a connection that worked.
  const logs = await nextdns(`/profiles/${encodeURIComponent(profileId)}/settings/logs`, key).catch(() => null)
  return { profileId, logsOff: logs?.data?.enabled === false }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method === 'GET') {
    const q = new URL(req.url).searchParams
    const id = q.get('id') || ''
    // deno-lint-ignore no-control-regex
    const name = (q.get('name') || '').replace(/[|/\u0000-\u001f]/g, ' ').trim().slice(0, 40)
    if (!ID.test(id) || !name) return json({ error: 'This link is missing the NextDNS ID or the device name.' }, 400)
    return new Response(await settingsProfile(id, name), { headers: {
      ...CORS, 'Content-Type': 'application/x-apple-aspen-config', 'Cache-Control': 'no-store',
      'Content-Disposition': 'attachment; filename="Bloom-websites.mobileconfig"',
    } })
  }
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try { return json(await connect(req)) }
  catch (e) {
    if (e instanceof Said) return json({ error: e.message }, e.status)
    console.error('[web-connect]', (e as Error)?.name)
    return json({ error: 'Something went wrong connecting. Try again in a minute.' }, 500)
  }
})
