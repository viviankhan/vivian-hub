// src/lib/web.js
// ─────────────────────────────────────────────────────────────
// Websites and services, from the DNS log (supabase_web_sync.sql): which ones
// your phone and your computer were talking to, and for about how long.
//
// The log is lookups, not minutes. A site counts as "in use" for each
// five-minute stretch it got a lookup in, so minutes here are an estimate, in
// fives. A lot of what a phone looks up is the phone itself (Apple, ad and
// analytics services, content networks); those are left out by NOISE.
//
//   webByDay(rows) → { 'YYYY-MM-DD': { mins, firstMs, lastMs, nightMins,
//       sites: [{ root, name, mins, n, devices: [name] }], devices: [{ name, mins }] } }
//   rows: [{ bucket (ISO), root, n, device }]
//
// `device` is the name each device was given when it was set up ('' when it
// was given none). A stretch with both the phone and the laptop online counts
// once toward the day and once toward each device.
// Pure: tests/mindWatch.test.mjs.
// ─────────────────────────────────────────────────────────────
import { dayKeyOf, atHour } from './sleep.js'

const BUCKET_MIN = 5

// Plumbing, not something you chose to open.
const NOISE = /(^|\.)(apple\.com|icloud\.com|icloud-content\.com|mzstatic\.com|apple-dns\.net|aaplimg\.com|cdn-apple\.com|akadns\.net|akamai\.net|akamaiedge\.net|akamaihd\.net|edgekey\.net|edgesuite\.net|cloudfront\.net|fastly\.net|fastlylb\.net|cloudflare\.com|cloudflare-dns\.com|cloudflare\.net|googleapis\.com|gstatic\.com|googleusercontent\.com|ggpht\.com|google-analytics\.com|googletagmanager\.com|googlesyndication\.com|doubleclick\.net|app-measurement\.com|crashlytics\.com|firebaseio\.com|branch\.io|appsflyer\.com|adjust\.com|sentry\.io|segment\.io|amplitude\.com|mixpanel\.com|onesignal\.com|nextdns\.io|supabase\.co|amazonaws\.com|azureedge\.net|windows\.net|msedge\.net|trafficmanager\.net|scorecardresearch\.com|newrelic\.com|nr-data\.net|datadoghq\.com|braze\.com|bugsnag\.com)$/

// Roots that are one service under several names.
const SERVICES = [
  ['YouTube', /(^|\.)(youtube\.com|youtu\.be|googlevideo\.com|ytimg\.com|youtube-nocookie\.com)$/],
  ['Crunchyroll', /(^|\.)(crunchyroll\.com|vrv\.co|crunchyrollsvc\.com)$/],
  ['Netflix', /(^|\.)(netflix\.com|nflxvideo\.net|nflximg\.net|nflxso\.net|nflxext\.com)$/],
  ['TikTok', /(^|\.)(tiktok\.com|tiktokv\.com|tiktokcdn\.com|tiktokcdn-us\.com|byteoversea\.com|ibytedtos\.com|musical\.ly)$/],
  ['Instagram', /(^|\.)(instagram\.com|cdninstagram\.com)$/],
  ['Facebook', /(^|\.)(facebook\.com|fbcdn\.net|fb\.com|facebook\.net)$/],
  ['Spotify', /(^|\.)(spotify\.com|scdn\.co|spotifycdn\.com)$/],
  ['Reddit', /(^|\.)(reddit\.com|redd\.it|redditmedia\.com|redditstatic\.com)$/],
  ['X', /(^|\.)(twitter\.com|x\.com|twimg\.com|t\.co)$/],
  ['LinkedIn', /(^|\.)(linkedin\.com|licdn\.com)$/],
  ['ChatGPT', /(^|\.)(openai\.com|chatgpt\.com|oaistatic\.com|oaiusercontent\.com)$/],
  ['Claude', /(^|\.)(claude\.ai|anthropic\.com|claude\.com|claudeusercontent\.com)$/],
  ['Google', /(^|\.)(google\.com)$/],
  ['Gmail', /(^|\.)(gmail\.com)$/],
  ['Outlook', /(^|\.)(outlook\.com|office\.com|office365\.com|live\.com|microsoftonline\.com|office\.net)$/],
  ['Discord', /(^|\.)(discord\.com|discordapp\.com|discord\.gg|discordapp\.net)$/],
  ['Snapchat', /(^|\.)(snapchat\.com|sc-cdn\.net|snap-dev\.net)$/],
  ['Twitch', /(^|\.)(twitch\.tv|ttvnw\.net|jtvnw\.net)$/],
  ['Hulu', /(^|\.)(hulu\.com|hulustream\.com|huluim\.com)$/],
  ['Disney+', /(^|\.)(disneyplus\.com|dssott\.com|bamgrid\.com|disney-plus\.net)$/],
  ['Max', /(^|\.)(max\.com|hbomax\.com|hbo\.com)$/],
  ['Prime Video', /(^|\.)(primevideo\.com|aiv-cdn\.net|aiv-delivery\.net)$/],
  ['Amazon', /(^|\.)(amazon\.com|media-amazon\.com|ssl-images-amazon\.com)$/],
  ['Wikipedia', /(^|\.)(wikipedia\.org|wikimedia\.org)$/],
  ['Khan Academy', /(^|\.)(khanacademy\.org|kastatic\.org)$/],
  ['DoorDash', /(^|\.)(doordash\.com)$/],
  ['Notability', /(^|\.)(notability\.com)$/],
  ['Pinterest', /(^|\.)(pinterest\.com|pinimg\.com)$/],
  ['Bloom', /(^|\.)(github\.io)$/],
]
export const siteNames = SERVICES.map(([name]) => name)
// The name Bloom has for a site, or null for one it doesn't know by name.
export const knownSite = (root) => SERVICES.find(([, re]) => re.test(String(root || '').toLowerCase()))?.[0] || null
export const isNoise = (root) => NOISE.test(String(root || '').toLowerCase())
export function siteName(root) {
  const r = String(root || '').toLowerCase()
  for (const [name, re] of SERVICES) if (re.test(r)) return name
  return r
}

// What to call a device on screen: its own name, or this for one set up without.
export const deviceLabel = (name) => name || 'Unnamed device'

export function webByDay(rows) {
  // day → name → Set of bucket times, and lookups
  const days = {}
  for (const row of rows || []) {
    const t = Date.parse(row?.bucket)
    if (!Number.isFinite(t) || !row.root || isNoise(row.root)) continue
    const key = dayKeyOf(t)
    const d = days[key] || (days[key] = { by: new Map(), buckets: new Set(), dev: new Map() })
    const name = siteName(row.root)
    const device = String(row.device || '').trim()
    const s = d.by.get(name) || { root: row.root, name, buckets: new Set(), n: 0, devices: new Set() }
    s.buckets.add(t); s.n += Number(row.n) || 1; s.devices.add(device)
    d.by.set(name, s)
    d.buckets.add(t)
    if (!d.dev.has(device)) d.dev.set(device, new Set())
    d.dev.get(device).add(t)
  }
  const out = {}
  for (const [key, d] of Object.entries(days)) {
    const all = [...d.buckets].sort((a, b) => a - b)
    const five = atHour(key, 5)
    out[key] = {
      mins: all.length * BUCKET_MIN,
      firstMs: all[0], lastMs: all[all.length - 1] + BUCKET_MIN * 60000,
      nightMins: all.filter(t => t < five).length * BUCKET_MIN,
      sites: [...d.by.values()].map(s => ({ root: s.root, name: s.name, mins: s.buckets.size * BUCKET_MIN, n: s.n, devices: [...s.devices].sort() }))
        .sort((a, b) => b.mins - a.mins || b.n - a.n || a.name.localeCompare(b.name)),
      devices: [...d.dev].map(([name, set]) => ({ name, mins: set.size * BUCKET_MIN })).sort((a, b) => b.mins - a.mins || a.name.localeCompare(b.name)),
    }
  }
  return out
}

// ── How the connection is doing ─────────────────────────────────
// What a failed read means and what to do, in plain words. The raw message
// (from the web-sync function) is kept for anything not recognised.
export function webErrorWords(msg) {
  const m = String(msg || '')
  if (!m) return ''
  if (/ByteString|RequestInit|headers/i.test(m)) return 'The API key saved here isn’t a key: something else was pasted into the box. Paste the key from the bottom of NextDNS’s Account page and save.'
  if (/answered 40[13]/.test(m)) return 'NextDNS refused the API key. Copy it again from the bottom of NextDNS’s Account page and save.'
  if (/answered 404/.test(m)) return 'NextDNS has no configuration with that ID. Check the six characters on its Setup tab.'
  if (/answered 429/.test(m)) return 'NextDNS asked Bloom to slow down. It will try again by itself.'
  if (/could not save visits|web_visits/.test(m)) return 'Bloom read the log but couldn’t store it. (A database step is missing: supabase_web_sync.sql.)'
  return m
}
// → { word, tone: 'off' | 'bad' | 'wait' | 'ok', detail }
export function webStatus(src) {
  if (!src) return { word: 'Not connected', tone: 'off', detail: '' }
  if (src.last_error) return { word: 'Needs a look', tone: 'bad', detail: webErrorWords(src.last_error) }
  if (src.last_ok) return { word: 'Connected', tone: 'ok', detail: `Last read ${new Date(src.last_ok).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.` }
  return { word: 'Saved, waiting for first read', tone: 'wait', detail: 'The log is read every 15 minutes.' }
}

// ── The devices themselves ──────────────────────────────────────
// What Bloom is open on, from what the browser says. An iPad calls itself a
// Mac, but a Mac has no touch screen.
// → { kind: 'iPhone' | 'iPad' | 'Mac' | 'computer' | 'Android', name }   (name: what the log will call it)
export function thisDevice(ua = '', touch = 0) {
  if (/iPhone|iPod/.test(ua)) return { kind: 'iPhone', name: 'iPhone' }
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return { kind: 'iPad', name: 'iPad' }
  if (/Android/.test(ua)) return { kind: 'Android', name: 'Phone' }
  return { kind: /Macintosh/.test(ua) ? 'Mac' : 'computer', name: 'Laptop' }
}
// The address a browser takes in its own "secure DNS" setting.
export const dnsAddress = (profileId, name) => `https://dns.nextdns.io/${profileId}/${encodeURIComponent(name)}`

// Longer than a weekend with the laptop shut.
export const QUIET_DAYS = 4
// Quiet this long while another device still reports: turned off on purpose, not broken (Vivian turned
// it off on her phone, 2026-12-27: "The dns logger was slowing down my internet connection").
export const OFF_DAYS = 8
export const turnedOff = (d, devices, now = Date.now()) => now - d.at >= OFF_DAYS * 86400000 && (devices || []).some(x => x !== d && !lastHeard(x.at, now).quiet)
// When a device was last in the log, in words. `quiet`: long enough ago to show.
export function lastHeard(at, now = Date.now()) {
  const mins = Math.max(0, Math.round((now - at) / 60000))
  const quiet = now - at >= QUIET_DAYS * 86400000
  if (mins < 60) return { quiet, words: 'Seen in the last hour' }
  if (mins < 1440) return { quiet, words: `Last seen ${Math.round(mins / 60)} h ago` }
  return { quiet, words: `Last seen ${new Date(at).toLocaleDateString('en-US', mins < 6 * 1440 ? { weekday: 'long' } : { month: 'short', day: 'numeric' })}` }
}
// The same, for the phone's own reports (components/PlaceHookSetup.jsx).
export const lastReport = (at, now = Date.now()) => lastHeard(at, now).words.replace('Seen in the last hour', 'Last report within the hour').replace('Last seen', 'Last report')
// The connection's one-word state once its devices are known: a named device
// that went quiet shows, even while another is still reporting.
export function webStatusWith(src, devices, now = Date.now()) {
  const st = webStatus(src)
  const gone = st.tone === 'ok' ? (devices || []).filter(d => d.name && lastHeard(d.at, now).quiet && !turnedOff(d, devices, now)) : []
  if (!gone.length) return st
  // Whole days since the last report; for several, the days that are true of all of them.
  const days = Math.floor((now - Math.max(...gone.map(d => d.at))) / 86400000)
  return { ...st, tone: 'wait', word: gone.length === 1 ? `No reports from ${gone[0].name} for ${days} days` : `${gone.length} devices haven’t reported for ${days} days` }
}
