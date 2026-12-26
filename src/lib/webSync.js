// src/lib/webSync.js
// Reading the DNS log's summary rows and keeping its settings
// (supabase_web_sync.sql; the web-sync function fills the rows).
import { supabase } from './storage.js'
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
export async function saveWebSource({ profileId, apiKey }) {
  if (!supabase) return 'Not signed in to the cloud.'
  // A key is one short run of plain characters. Anything else (a paragraph
  // pasted by mistake) would be saved and then fail on every read.
  if (!/^[\x21-\x7e]{8,200}$/.test(String(apiKey || '').trim())) return 'That doesn’t look like an API key. Copy only the key from the bottom of NextDNS’s Account page.'
  const { error } = await supabase.from('web_sync_sources').upsert({ profile_id: String(profileId || '').trim(), api_key: String(apiKey || '').trim(), last_error: null }, { onConflict: 'user_id' })
  return error ? error.message : ''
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
