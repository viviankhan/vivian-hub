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
//
// After each read it also checks the night (supabase_night_watch.sql): if an
// app is in use when tonight's time runs short, it sends "Hey, still using
// {app}? Bed by …" as a push, and a check-in 30 minutes later when the answer was
// "it's urgent" or there was none. The rule is src/lib/nightWatch.js.
// ─────────────────────────────────────────────────────────────

import webpush from 'npm:web-push@3.6.7'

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

// ── After bedtime ──────────────────────────────────────────────
// Same push identity as send-reminders and place-hook.
const normKey = (k?: string | null) =>
  (k || '').trim().replace(/\s+/g, '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const VAPID_PUBLIC = normKey(Deno.env.get('VAPID_PUBLIC_KEY')) ||
  'BOzhhdVPYiXuL08Y1WB6y09vKPfoL5PymZNL9ijlMKzVZJgyG4hmpCYFxcnnIS71mO9sInzMs3LBKad6YaBbwgc'
const VAPID_PRIVATE = normKey(Deno.env.get('VAPID_PRIVATE_KEY'))
let pushReady = false
try { webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') || 'mailto:reminders@bloom.app', VAPID_PUBLIC, VAPID_PRIVATE); pushReady = !!VAPID_PRIVATE } catch { pushReady = false }

// <night-watch>
const NW_RECENT_MS = 20 * 60 * 1000     // "now", for a log read every 15 minutes
const NW_MIN_STRETCHES = 2              // two five-minute stretches, not one stray lookup
const NW_AGAIN_MS = 30 * 60 * 1000      // the check-in after "it's urgent" or no answer
const NW_MAX = 3                        // pushes in one night, at most
const NW_EARLIEST_MS = 6 * 3600 * 1000  // never more than this long before bed
const NW_NIGHT_MS = 12 * 3600 * 1000    // a push this long before bed belongs to an earlier night
// Apps someone opens. Mail, Google, Bloom and music are left out: they look
// things up by themselves, and music may be what she falls asleep to.
const NW_APPS: [string, RegExp][] = [
  ['Claude', /(^|\.)(claude\.ai|anthropic\.com|claude\.com)$/],
  ['ChatGPT', /(^|\.)(openai\.com|chatgpt\.com|oaistatic\.com|oaiusercontent\.com)$/],
  ['YouTube', /(^|\.)(youtube\.com|youtu\.be|googlevideo\.com|ytimg\.com|youtube-nocookie\.com)$/],
  ['Crunchyroll', /(^|\.)(crunchyroll\.com|vrv\.co|crunchyrollsvc\.com)$/],
  ['Netflix', /(^|\.)(netflix\.com|nflxvideo\.net|nflximg\.net|nflxso\.net|nflxext\.com)$/],
  ['TikTok', /(^|\.)(tiktok\.com|tiktokv\.com|tiktokcdn\.com|tiktokcdn-us\.com|byteoversea\.com|ibytedtos\.com|musical\.ly)$/],
  ['Instagram', /(^|\.)(instagram\.com|cdninstagram\.com)$/],
  ['Facebook', /(^|\.)(facebook\.com|fbcdn\.net|fb\.com|facebook\.net)$/],
  ['Reddit', /(^|\.)(reddit\.com|redd\.it|redditmedia\.com|redditstatic\.com)$/],
  ['X', /(^|\.)(twitter\.com|x\.com|twimg\.com|t\.co)$/],
  ['Discord', /(^|\.)(discord\.com|discordapp\.com|discord\.gg|discordapp\.net)$/],
  ['Twitch', /(^|\.)(twitch\.tv|ttvnw\.net|jtvnw\.net)$/],
  ['Hulu', /(^|\.)(hulu\.com|hulustream\.com|huluim\.com)$/],
  ['Disney+', /(^|\.)(disneyplus\.com|dssott\.com|bamgrid\.com|disney-plus\.net)$/],
  ['Prime Video', /(^|\.)(primevideo\.com|aiv-cdn\.net|aiv-delivery\.net)$/],
]
function nwName(root: any) {
  const r = String(root || '').toLowerCase()
  for (const [name, re] of NW_APPS) if (re.test(r)) return name
  return null
}
// since: only activity from the start of the window counts.
function nightApp(rows: any, now: number, since?: number) {
  const seen = new Map<string, Set<number>>()
  for (const row of rows || []) {
    const t = Date.parse(row && row.bucket)
    if (!Number.isFinite(t) || t < now - NW_RECENT_MS || t > now || (Number.isFinite(since) && t < (since as number))) continue
    const name = nwName(row.root)
    if (!name) continue
    if (!seen.has(name)) seen.set(name, new Set())
    seen.get(name)!.add(t)
  }
  let best: string | null = null, most = 0
  for (const [name, set] of seen) if (set.size >= NW_MIN_STRETCHES && set.size > most) { best = name; most = set.size }
  return best
}
function nwList(xs: any) { return xs.length <= 2 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` }
function nightNudge(watch: any, rows: any, now: number) {
  if (!watch) return null
  const bed = Date.parse(watch.bed_at), wake = Date.parse(watch.wake_at)
  if (!Number.isFinite(bed) || !Number.isFinite(wake)) return null
  // From when the time left runs short (start_at), or bedtime when Bloom didn't say.
  const start = Date.parse(watch.start_at)
  const from = Number.isFinite(start) ? Math.max(Math.min(start, bed), bed - NW_EARLIEST_MS) : bed
  if (now < from || now >= wake) return null
  const app = nightApp(rows, now, from)
  if (!app) return null
  // What Bloom wrote for tonight: { bed: '12:05 AM', why: 'Coffee with Jillian at 9:00 AM',
  // whyDayMs: the start of that thing's day, so after midnight it reads "today", todo: ['Shower', 'MCAT study'] }
  const b = watch.brief && typeof watch.brief === 'object' ? watch.brief : {}
  const whyDay = Number.isFinite(b.whyDayMs) ? (now >= b.whyDayMs ? ' today' : ' tomorrow') : ''
  const bedLine = b.bed ? ` Bed by ${b.bed}${b.why ? ` for ${b.why}${whyDay}` : ''}.` : ''
  const todo = Array.isArray(b.todo) ? b.todo.filter(Boolean).map(String).slice(0, 3) : []
  // "On your plan", not "to do": something done but not ticked may still be listed.
  const todoLine = todo.length ? ` Still on your plan: ${nwList(todo)}.` : ''
  const nudged = Date.parse(watch.nudged_at)
  if (!Number.isFinite(nudged) || nudged < bed - NW_NIGHT_MS) {
    // A question: the log shows recent activity, possibly from another device.
    return { kind: 'first', app, body: bedLine ? `Hey, still using ${app}?${bedLine}${todoLine} Tap to plan tonight.` : `Still using ${app}? Want to pick this up tomorrow?` }
  }
  if ((Number(watch.pushes) || 0) >= NW_MAX) return null
  const replyAt = Date.parse(watch.reply_at)
  const answered = Number.isFinite(replyAt) && replyAt >= nudged
  // "Tomorrow", or "I'm done" when a plan's time was up: nothing more that night.
  if (answered && (watch.reply === 'tomorrow' || watch.reply === 'done')) return null
  // "This first, until 11:45": nothing until then (Bloom on the phone reminds
  // you at 11:45), then a check-in 30 minutes after if it is still in use.
  if (answered && watch.reply === 'planned') {
    const until = Date.parse(watch.until_at)
    if (Number.isFinite(until)) {
      if (now - until < NW_AGAIN_MS) return null
      return { kind: 'again', app, body: `Still using ${app}? It's past ${watch.until_label || 'the time you planned'}.${bedLine}` }
    }
  }
  if (now - (answered ? replyAt : nudged) < NW_AGAIN_MS) return null
  const urgent = answered && (watch.reply === 'urgent' || watch.reply === 'planned')
  return { kind: 'again', app, body: urgent ? `Still need more time?${b.bed ? ` Bed by ${b.bed}.` : ''}` : `Still using ${app}?${bedLine}${todoLine} Want to pick this up tomorrow?` }
}
// </night-watch>

// deno-lint-ignore no-explicit-any
async function sendPush(userId: string, note: any): Promise<number> {
  const res = await db(`push_subscriptions?user_id=eq.${userId}&select=device_id,subscription`)
  if (!res.ok) return 0
  let sent = 0
  for (const r of await res.json()) {
    try { await webpush.sendNotification(r.subscription, JSON.stringify(note), { TTL: 1800 }); sent++ }
    catch (e) {
      // deno-lint-ignore no-explicit-any
      const code = (e as any)?.statusCode
      if (code === 404 || code === 410) await db(`push_subscriptions?device_id=eq.${encodeURIComponent(r.device_id)}`, { method: 'DELETE' })
    }
  }
  return sent
}

// Nothing at all until supabase_night_watch.sql has been run and Bloom has
// saved a bedtime. Never lets a problem here fail the log read.
async function checkNight(userId: string): Promise<string> {
  try {
    if (!pushReady) return ''
    const got = await db(`night_watch?user_id=eq.${userId}&select=*`)
    if (!got.ok) return ''
    const watch = (await got.json())[0]
    if (!watch) return ''
    const now = Date.now()
    const since = new Date(now - NW_RECENT_MS).toISOString()
    const vis = await db(`web_visits?user_id=eq.${userId}&bucket=gte.${encodeURIComponent(since)}&select=bucket,root`)
    if (!vis.ok) return ''
    const nudge = nightNudge(watch, await vis.json(), now)
    if (!nudge) return ''
    const first = nudge.kind === 'first'
    const patch = (body: unknown) => db(`night_watch?user_id=eq.${userId}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) })
    // A new night: last night's answer is cleared BEFORE the push goes out, so
    // an answer given while it is still being delivered (on another phone) stays.
    if (first) await patch({ reply: null, reply_at: null, note: null, until_at: null, until_label: null, updated_at: new Date(now).toISOString() })
    const sent = await sendPush(userId, { title: 'Bloom', body: nudge.body, url: `./?night=${encodeURIComponent(nudge.app)}`, tag: 'night-watch' })
    if (!sent) return ''
    // nudged_at is when this check started, so an answer saved during delivery counts as an answer to it.
    await patch({ app: nudge.app, nudged_at: new Date(now).toISOString(), pushes: first ? 1 : (Number(watch.pushes) || 0) + 1, updated_at: new Date().toISOString() })
    return nudge.kind
  } catch (e) {
    console.error('[web-sync night]', String((e as Error)?.message || e).slice(0, 200))
    return ''
  }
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
      const night = await checkNight(src.user_id)
      report.push({ rows: r.rows, pages: r.pages, ...(night ? { night } : {}) })
    } catch (e) {
      const msg = String((e as Error)?.message || e).slice(0, 300)
      console.error('[web-sync]', msg)
      await db(`web_sync_sources?user_id=eq.${src.user_id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ last_error: msg }) })
      report.push({ error: msg })
    }
  }
  return Response.json({ ok: true, report })
})
