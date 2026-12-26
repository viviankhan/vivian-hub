// supabase/functions/site-icon/index.ts
// ─────────────────────────────────────────────────────────────
// A website's own icon, for the websites list.
//
//   GET ?site=nature.com   signed in   → { icon: 'data:image/png;base64,…' | null }
//
// Fetched here and not by the phone for two reasons: the phone's lookups are
// what the websites log records, so asking a site for its icon would count as
// visiting it; and no icon service gets told which sites someone uses.
//
// Only a site already in the caller's own log is fetched, read with their own
// sign-in (row security decides), so this can't be used to fetch anything else.
// Nothing is stored; the app keeps the icon on the device.
// verify_jwt is off (config.toml) for the browser's CORS preflight.
//
//     supabase functions deploy site-icon
// ─────────────────────────────────────────────────────────────

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const ANON = Deno.env.get('SUPABASE_ANON_KEY') || ''

// A public name ending in letters: no addresses, ports or private names.
const SITE = /^(?=.{4,120}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,24}|xn--[a-z0-9-]{2,59})$/
const PRIVATE = /\.(local|internal|localhost|lan|home|corp|arpa)$/
const allowed = (url: URL) => url.protocol === 'https:' && !url.port && !url.username && SITE.test(url.hostname) && !PRIVATE.test(url.hostname)

const MAX_PAGE = 400_000, MAX_ICON = 200_000

// GET with every redirect checked, a time limit and a size limit. `cut`: keep
// the start of something too long (a page) instead of giving it up (a picture).
async function get(start: URL, max: number, cut = false): Promise<{ url: URL; bytes: Uint8Array } | null> {
  let url = start
  for (let hop = 0; hop < 5; hop++) {
    if (!allowed(url)) return null
    const res = await fetch(url.toString(), { redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Bloom-Icons/1.0)', Accept: '*/*' } })
    const loc = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (loc) { await res.body?.cancel(); url = new URL(loc, url); continue }
    if (!res.ok || !res.body) { await res.body?.cancel(); return null }
    const reader = res.body.getReader(), parts: Uint8Array[] = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      parts.push(value); size += value.length
      if (size > max) { await reader.cancel().catch(() => {}); if (!cut) return null; break }
    }
    const bytes = new Uint8Array(size)
    let at = 0
    for (const p of parts) { bytes.set(p, at); at += p.length }
    return { url, bytes }
  }
  return null
}

// What a picture is, from its first bytes: a page saying "not found" is not one.
function typeOf(b: Uint8Array): string | null {
  const is = (at: number, ...v: number[]) => v.every((x, i) => b[at + i] === x)
  if (is(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png'
  if (is(0, 0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (is(0, 0x47, 0x49, 0x46, 0x38)) return 'image/gif'
  if (is(0, 0x52, 0x49, 0x46, 0x46) && is(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp'
  if (is(0, 0, 0, 1, 0)) return 'image/x-icon'
  const head = new TextDecoder().decode(b.slice(0, 400)).trimStart()
  return /^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<svg[\s>]/i.test(head) ? 'image/svg+xml' : null
}

// The icons a page names, best first: the one made for a home screen, then the biggest.
function named(html: string, base: URL): URL[] {
  const out: { url: URL; score: number }[] = []
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const attr = (n: string) => { const m = tag.match(new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? (m[1] ?? m[2] ?? m[3] ?? '').replace(/&amp;/g, '&') : '' }
    const rel = attr('rel').toLowerCase(), href = attr('href')
    if (!href || !/(^|\s)(icon|apple-touch-icon(-precomposed)?)(\s|$)/.test(rel)) continue
    try { out.push({ url: new URL(href, base), score: /apple/.test(rel) ? 1000 : parseInt(attr('sizes')) || 16 }) } catch { /* not an address */ }
  }
  return out.sort((a, b) => b.score - a.score).map(x => x.url)
}

async function iconOf(site: string): Promise<string | null> {
  const page = await get(new URL(`https://${site}/`), MAX_PAGE, true).catch(() => null)
    || await get(new URL(`https://www.${site}/`), MAX_PAGE, true).catch(() => null)
  const home = page?.url || new URL(`https://${site}/`)
  const tries = [...(page ? named(new TextDecoder().decode(page.bytes), home).slice(0, 3) : []), new URL('/apple-touch-icon.png', home), new URL('/favicon.ico', home)]
  for (const url of tries) {
    const got = await get(url, MAX_ICON).catch(() => null), type = got && typeOf(got.bytes)
    if (!got || !type) continue
    let text = ''
    for (let i = 0; i < got.bytes.length; i += 8192) text += String.fromCharCode(...got.bytes.subarray(i, i + 8192))
    return `data:${type};base64,${btoa(text)}`
  }
  return null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405)
  const auth = req.headers.get('authorization') || ''
  const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON, Authorization: auth } })
  if (!who.ok) return json({ error: 'Sign in first.' }, 401)
  const site = (new URL(req.url).searchParams.get('site') || '').trim().toLowerCase()
  if (!SITE.test(site) || PRIVATE.test(site)) return json({ error: 'That isn’t a website.' }, 400)
  const seen = await fetch(`${SUPABASE_URL}/rest/v1/web_visits?root=eq.${encodeURIComponent(site)}&select=root&limit=1`, { headers: { apikey: ANON, Authorization: auth } })
  if (!seen.ok) return json({ error: 'Bloom couldn’t open the websites log.' }, 502)
  if (!(await seen.json())?.length) return json({ error: 'That site isn’t in your log.' }, 403)
  return json({ icon: await iconOf(site) })
})
