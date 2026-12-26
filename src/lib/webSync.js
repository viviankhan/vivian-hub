// src/lib/webSync.js
// Reading the DNS log's summary rows and keeping its settings
// (supabase_web_sync.sql; the web-sync function fills the rows).
import { supabase, supabaseUrl, supabaseAnonKey } from './storage.js'
import { readKept } from './kept.js'
import { setCoverage } from './coverage.js'

export const webSyncAvailable = !!supabase

// → { profile_id, last_ok, last_error, hasKey } | null   (the key itself is never read back into the page)
export async function getWebSource() {
  if (!supabase) return null
  const { data, error } = await supabase.from('web_sync_sources').select('profile_id, last_ok, last_error').maybeSingle()
  if (error || !data) return null
  return { ...data, hasKey: true }
}
// Hands the key to the web-connect function, which checks it with NextDNS and
// finds (or makes) the configuration to read.
// → { profileId, logsOff } | { choose: [{ id, name }] } | { error }
export async function connectWeb({ apiKey, profileId = '' }) {
  if (!supabase) return { error: 'Sign in first.' }
  // A key is one short run of plain characters, not a paragraph pasted by mistake.
  if (!/^[\x21-\x7e]{8,200}$/.test(String(apiKey || '').trim())) return { error: 'That doesn’t look like an API key. Copy only the key from the bottom of NextDNS’s Account page.' }
  try {
    const { data: { session } = {} } = await supabase.auth.getSession()
    const res = await fetch(`${supabaseUrl}/functions/v1/web-connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: supabaseAnonKey, Authorization: `Bearer ${session?.access_token || supabaseAnonKey}` },
      body: JSON.stringify({ apiKey: String(apiKey).trim(), profileId }),
    })
    const data = await res.json().catch(() => null)
    return res.ok && data ? data : { error: data?.error || 'Bloom couldn’t connect. Try again in a minute.' }
  } catch { return { error: 'Bloom couldn’t be reached. Check your connection and try again.' } }
}
// A site's own icon, fetched by Bloom's server (the site-icon function), so
// asking for it isn't logged as a visit. → data URL, null (it has none), or
// undefined (no answer: ask another time)
export async function fetchSiteIcon(site) {
  if (!supabase) return undefined
  try {
    const { data: { session } = {} } = await supabase.auth.getSession()
    if (!session?.access_token) return undefined
    const res = await fetch(`${supabaseUrl}/functions/v1/site-icon?site=${encodeURIComponent(site)}`, { headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${session.access_token}` } })
    return res.ok ? (await res.json()).icon || null : undefined
  } catch { return undefined }
}
// The settings profile this device installs (iPhone, iPad, Mac).
export const deviceProfileUrl = (profileId, name) => `${supabaseUrl}/functions/v1/web-connect?id=${encodeURIComponent(profileId)}&name=${encodeURIComponent(name)}`

// Every device in the log and when it was last in it: the newest row, then the
// newest from any other device, and so on. → [{ name, at }], or null if unread.
export async function fetchWebDevices() {
  if (!supabase) return []
  const out = []
  while (out.length < 8) {
    let q = supabase.from('web_visits').select('device, bucket').order('bucket', { ascending: false }).limit(1)
    for (const d of out) q = q.neq('device', d.name)
    const { data, error } = await q
    if (error) return null
    if (!data?.length) break
    out.push({ name: data[0].device || '', at: Date.parse(data[0].bucket) })
  }
  return out
}
export { webErrorWords, webStatus } from './web.js'
// → { rows, status }, like fetchPlaceEvents.
export async function fetchWebVisits(days = 30) {
  if (!supabase) return { rows: [], status: 'complete' }
  const since = new Date(Date.now() - days * 86400000).toISOString()
  // The count for the last few minutes still grows, so the last hours are read again.
  const read = (extra) => readKept(supabase, 'web_visits', { name: 'web_visits' + (extra.length ? '' : ':plain'), columns: ['bucket', 'root', 'n', ...extra].join(', '), order: ['bucket', 'root', ...extra], key: ['bucket', 'root', ...extra], at: 'bucket', since,
    newer: (q, rows) => q.gte('bucket', new Date(Date.parse(rows[rows.length - 1].bucket) - 3 * 3600000).toISOString()) })
  // `device` came later (supabase_web_sync.sql, run again): without it the
  // rows are still read, as one unnamed device.
  let r = await read(['device'])
  if (r.error && !r.rows.length && /device/.test(r.error.message || '')) r = await read([])
  setCoverage('web_visits', { status: r.status, rows: r.rows.length, total: r.total })
  return r
}
