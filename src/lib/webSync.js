// src/lib/webSync.js
// Reading the DNS log's summary rows and keeping its settings
// (supabase_web_sync.sql; the web-sync function fills the rows).
import { supabase } from './storage.js'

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
export async function fetchWebVisits(days = 30) {
  if (!supabase) return []
  const since = new Date(Date.now() - days * 86400000).toISOString()
  const out = []
  // `device` came later (supabase_web_sync.sql, run again): without it the
  // rows are still read, as one unnamed device.
  let cols = 'bucket, root, n, device'
  for (let from = 0; from < 80000; from += 1000) {
    let { data, error } = await supabase.from('web_visits').select(cols).gte('bucket', since).order('bucket', { ascending: true }).range(from, from + 999)
    if (error && from === 0 && cols.includes('device')) {
      cols = 'bucket, root, n'
      ;({ data, error } = await supabase.from('web_visits').select(cols).gte('bucket', since).order('bucket', { ascending: true }).range(from, from + 999))
    }
    if (error) return out
    out.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return out
}

// ── After bedtime (supabase_night_watch.sql) ─────────────────────
// Tonight's window, for the web-sync function to check the log against.
// Saved only when it changes. Off: an empty window, so nothing is sent.
// The signed-in account. What is saved for one account is never counted as saved
// for another, and nothing is kept for later without one.
const nightUser = async () => { try { return (await supabase?.auth.getSession())?.data?.session?.user?.id || null } catch { return null } }
// One save at a time, and only the latest asked for is sent: an older save
// can't land after a newer one (turning it off must stay off).
let savedWindow = '', wantedWindow = null, windowSaving = Promise.resolve()
// win: { bedMs, wakeMs, startMs, brief: { bed, why, whyDayMs, todo } } | null
export function saveNightWindow(win) {
  if (!supabase) return Promise.resolve()
  const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null)
  const row = win ? { bed_at: iso(win.bedMs), wake_at: iso(win.wakeMs), start_at: iso(win.startMs), brief: win.brief || null } : { bed_at: null, wake_at: null, start_at: null, brief: null }
  wantedWindow = row
  return sendWindow(row)
}
// The latest window asked for, sent again if it didn't save (on open, and
// when the phone is back online): turning it off offline still reaches the cloud.
export function retryNightWindow() {
  if (!supabase || !wantedWindow) return Promise.resolve()
  return sendWindow(wantedWindow)
}
function sendWindow(row) {
  const run = windowSaving.then(async () => {
    if (wantedWindow !== row) return   // a newer one is queued behind this
    const user = await nightUser()
    if (!user) return
    const key = user + ' ' + JSON.stringify(row)   // saved for this account, not just this window
    if (key === savedWindow) return
    try {
      const { error } = await supabase.from('night_watch').upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
      if (!error) savedWindow = key
    } catch {}
  })
  windowSaving = run.catch(() => {})
  return run
}
// Your answer to "Hey, you're on Claude…": 'tomorrow', 'urgent', or 'planned'
// (with until: { ms, label }), and what you were doing. Kept on the phone
// until the cloud has it, so an answer given offline isn't lost: without it
// the server would keep asking. → true once saved.
const NIGHT_PENDING = 'vivian_night_answer_pending'
// An answer kept to send later goes only to the account it was given under.
export async function answerNight(reply, note = '', until = null) {
  const row = {
    reply, reply_at: new Date().toISOString(), note: String(note || '').trim().slice(0, 200) || null,
    until_at: until ? new Date(until.ms).toISOString() : null, until_label: until ? until.label : null,
  }
  const user = await nightUser()
  if (!user) return false
  try { localStorage.setItem(NIGHT_PENDING, JSON.stringify({ user, row })) } catch {}
  return sendNightAnswer()
}
// Sends a kept answer (on open, and when the phone is back online). One send
// at a time, so an older answer can't land after a newer one; and the kept
// answer is cleared only if it is still the one that was sent.
let nightSending = Promise.resolve()
export function sendNightAnswer() {
  const run = nightSending.then(sendNightAnswerNow, sendNightAnswerNow)
  nightSending = run.catch(() => {})
  return run
}
async function sendNightAnswerNow() {
  let raw = null, kept = null
  try { raw = localStorage.getItem(NIGHT_PENDING); kept = JSON.parse(raw || 'null') } catch {}
  if (!kept) return true
  if (!supabase) return true
  // One from before this change has no account on it: it can't be told whose it is, so it is dropped.
  if (!kept.user || !kept.row) { try { localStorage.removeItem(NIGHT_PENDING) } catch {} ; return true }
  // Someone else is signed in: it stays for its own account, and isn't sent.
  if (kept.user !== await nightUser()) return true
  const row = kept.row
  try {
    const { error } = await supabase.from('night_watch').upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (error) return false
  } catch { return false }
  try { if (localStorage.getItem(NIGHT_PENDING) === raw) localStorage.removeItem(NIGHT_PENDING) } catch {}
  return true
}
