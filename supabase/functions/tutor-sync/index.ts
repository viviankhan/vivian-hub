// supabase/functions/tutor-sync/index.ts
// ─────────────────────────────────────────────────────────────
// Study sessions an AI tutor logged in a Google Sheet become blocks on your
// day. Any assistant that can write the sheet can therefore fill in Bloom:
// this function reads the sheet's "Session log" and "Bloom sync" tabs (the
// sheet must be readable by link), and for each finished session writes one
// plain dated item with its start time, length, title and a description of
// what was done. It runs on a timer (see supabase_tutor_sync.sql), needs no
// Google sign-in, and calling it twice changes nothing.
//
//     supabase functions deploy tutor-sync
// ─────────────────────────────────────────────────────────────

import { parseCsv, toObjects, buildSessions, describe, fingerprint } from './sessions.js'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''

const db = (path: string, init: RequestInit = {}) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
  ...init,
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
})

async function tab(sheetId: string, gid: string) {
  const res = await fetch(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/export?format=csv&gid=${encodeURIComponent(gid)}`)
  const text = await res.text()
  // A sheet that isn't shared by link answers with a sign-in page, not CSV.
  if (!res.ok || /^\s*<(!doctype|html)/i.test(text)) throw new Error(`sheet tab ${gid} is not readable by link (${res.status})`)
  return toObjects(parseCsv(text))
}

// Only recent sessions: older ones are already in Bloom, and yours to edit.
const DAYS_BACK = 14

Deno.serve(async () => {
  const found = await db('tutor_sync_sources?select=*')
  if (!found.ok) return Response.json({ error: 'could not read tutor_sync_sources' }, { status: 502 })
  const since = new Date(Date.now() - DAYS_BACK * 86400000).toISOString().slice(0, 10)
  const report = []
  for (const src of await found.json()) {
    const counts: Record<string, number> = {}
    try {
      const [log, sync] = await Promise.all([tab(src.sheet_id, src.session_log_gid), tab(src.sheet_id, src.bloom_sync_gid)])
      for (const s of buildSessions(log, sync)) {
        if (s.date < since) continue
        const res = await db('rpc/tutor_sync_apply', {
          method: 'POST',
          body: JSON.stringify({ p_user: src.user_id, p_session: { session_id: s.sessionId, date: s.date, slot: s.slot, start: s.start, minutes: s.minutes, hash: fingerprint(s), ...describe(s) } }),
        })
        const outcome = res.ok ? String(await res.json()) : 'failed'
        if (!res.ok) console.error('[tutor-sync]', s.sessionId, res.status, await res.text())
        counts[outcome] = (counts[outcome] || 0) + 1
      }
    } catch (e) {
      console.error('[tutor-sync]', (e as Error)?.message)
      counts.error = 1
    }
    report.push(counts)
  }
  return Response.json({ ok: true, report })
})
