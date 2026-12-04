// src/lib/placeHooks.js
// ─────────────────────────────────────────────────────────────
// Check-ins from iPhone Shortcuts automations.
//
// Bloom can only see your location while it's open. A Shortcuts automation
// ("When I leave Heritage Manor → run Bloom check-in") runs in the background,
// so Bloom can know where you were all day and when a located block really
// started and ended. The check-in link carries your private key and the
// phone's location (the older per-item arrive/leave links carry an item id);
// the place-hook function turns each into a place_events row (see
// supabase_place_hooks.sql), and Bloom reads those rows here.
// ─────────────────────────────────────────────────────────────
import { supabase, supabaseUrl } from './storage.js'

export const placeHooksAvailable = !!supabase

function newKey() {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

// Your key, made the first time it's asked for. `fresh` replaces it, which
// retires every link made with the old one.
export async function getPlaceHookKey({ fresh = false } = {}) {
  if (!supabase) throw new Error('Arrive/leave links need the cloud account.')
  if (!fresh) {
    const { data, error } = await supabase.from('place_hook_keys').select('key').maybeSingle()
    if (error) throw new Error(error.message)
    if (data?.key) return data.key
  }
  const key = newKey()
  const { data: { user } } = await supabase.auth.getUser()
  const { error } = await supabase.from('place_hook_keys').upsert({ user_id: user?.id, key, created_at: new Date().toISOString() })
  if (error) throw new Error(error.message)
  return key
}

// The one link every automation uses, through the "Bloom check-in" shortcut.
// LAT and LNG are placeholders the shortcut swaps for Current Location's
// Latitude and Longitude.
export function checkinUrl(key) {
  return `${supabaseUrl}/functions/v1/place-hook?k=${encodeURIComponent(key)}&lat=LAT&lng=LNG`
}

// What goes in OwnTracks → Settings → URL (HTTP mode). It posts where the
// phone is as JSON, so the link carries only your key.
export function owntracksUrl(key) {
  return `${supabaseUrl}/functions/v1/place-hook?k=${encodeURIComponent(key)}`
}

// Keep the cloud's copy of your places-as-OwnTracks-regions current
// (lib/owntracks.js regionsFor). place-hook hands them to OwnTracks in its
// reply to the next report after they change. `resend` hands them over again
// even if nothing changed. → true when saved.
export async function saveOwntracksRegions(regions, { resend = false } = {}) {
  if (!supabase || !Array.isArray(regions) || !regions.length) return false
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.id) return false
  const row = { user_id: user.id, regions, updated_at: new Date().toISOString() }
  if (resend) row.sent_at = null
  const { error } = await supabase.from('place_regions').upsert(row)
  if (error) { console.warn('[Bloom] OwnTracks regions:', error.message); return false }
  return true
}

export function placeHookUrl(key, taskId, kind) {
  const q = new URLSearchParams({ k: key, t: taskId, e: kind })
  return `${supabaseUrl}/functions/v1/place-hook?${q}`
}

// The last couple of weeks of check-ins, arrivals and departures, oldest first.
export async function fetchPlaceEvents(days = 14) {
  if (!supabase) return []
  const since = new Date(Date.now() - days * 86400000).toISOString()
  // In pages: with OwnTracks reporting in the background there can be more
  // than the 1000 rows one read returns.
  const out = []
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase.from('place_events')
      .select('task_id, kind, lat, lng, at').gte('at', since).order('at', { ascending: true }).range(from, from + 999)
    if (error) { console.warn('[Bloom] place events:', error.message); return out }
    out.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return out
}

export { placeStamps, checkinStops, locatedStamps } from './placeStamps.js'
