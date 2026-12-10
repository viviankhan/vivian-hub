// supabase/functions/tutor-sync/sessions.js
// ─────────────────────────────────────────────────────────────
// Turns the MCAT Tracker's "Session log" and "Bloom sync" tabs (read as CSV)
// into one plain record per finished study session. No network and no
// database here, so tests/tutorSync.test.mjs can run it under Node; the edge
// function (index.ts) does the fetching and the writing.
// ─────────────────────────────────────────────────────────────

// RFC-4180-ish CSV: quoted cells may hold commas, quotes ("") and newlines.
export function parseCsv(text) {
  const rows = []
  let row = [], cell = '', quoted = false
  const s = String(text || '').replace(/^﻿/, '')
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (quoted) {
      if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++ } else quoted = false }
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++
      row.push(cell); cell = ''
      rows.push(row); row = []
    } else cell += ch
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows
}

// First row is the header; each later row becomes { header: value }.
export function toObjects(rows) {
  const [head, ...rest] = rows || []
  if (!head) return []
  const keys = head.map(h => String(h || '').trim())
  return rest
    .filter(r => r.some(c => String(c || '').trim()))
    .map(r => Object.fromEntries(keys.map((k, i) => [k, String(r[i] ?? '').trim()])))
}

const SLOTS = ['morning', 'lunch', 'night', 'dinner']
const SLOT_NAMES = { morning: 'morning walk', lunch: 'lunch reading', night: 'night walk', dinner: 'dinner quiz' }

export function slotOf(text) {
  const t = String(text || '').toLowerCase()
  return SLOTS.find(s => t.includes(s)) || t.trim()
}

// "7:05 AM", "~7:17 AM", "19:05", "2026-12-02 19:05", "2026-12-02T19:05:00" → "19:05".
export function parseClock(text) {
  const m = String(text || '').match(/(?:^|[^\d:])(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])?\.?m?\.?/i)
  if (!m) return null
  let h = +m[1]
  const min = +m[2]
  const ap = (m[3] || '').toLowerCase()
  if (ap === 'p' && h < 12) h += 12
  if (ap === 'a' && h === 12) h = 0
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

const minutesOf = v => {
  const n = Math.round(parseFloat(String(v ?? '').replace(/[^\d.]/g, '')))
  return Number.isFinite(n) && n > 0 && n <= 600 ? n : null
}
const clockMins = c => (c ? +c.slice(0, 2) * 60 + +c.slice(3) : null)

const ID_RE = /^(\d{4}-\d{2}-\d{2})-(.+)$/

// One record per finished session. A Session log row means the session
// happened; a Bloom sync row (From = Tutor) adds its status and minutes, and
// stands alone for lunch reading, which may have no Session log row.
export function buildSessions(sessionLog, bloomSync) {
  const out = new Map()
  for (const r of sessionLog || []) {
    const m = ID_RE.exec(r['Session ID'] || '')
    if (!m) continue
    const start = parseClock(r['Study start (Central)'])
    const end = parseClock(r['Study end (Central)'])
    const span = start && end && clockMins(end) > clockMins(start) ? clockMins(end) - clockMins(start) : null
    out.set(m[0], {
      sessionId: m[0], date: m[1], slot: slotOf(r['Slot'] || m[2]), status: 'done',
      mentor: r['Mentor'] || '', lesson: r['Lesson #'] || '', topic: r['Topic'] || '',
      worked: r['What worked'] || '', stalled: r['Where she stalled'] || '', next: r['Open next with'] || '',
      score: r['Quiz score'] || '', unfinished: r['Unfinished objectives / tasks'] || '', note: '',
      start, ended: !!end, minutes: minutesOf(r['Active study min']) || minutesOf(r['Elapsed min']) || span,
    })
  }
  // The tutor's latest word on each session. A tutor writes the Session log row
  // when the session starts; until it closes the session it stays "in progress".
  const latest = new Map()
  for (const r of bloomSync || []) {
    if ((r['From'] || '').toLowerCase() !== 'tutor') continue
    const status = (r['Status'] || '').toLowerCase()
    const date = /^\d{4}-\d{2}-\d{2}$/.test(r['Date'] || '') ? r['Date'] : null
    const id = ID_RE.test(r['Session ID'] || '') ? r['Session ID'] : (date && r['Slot'] ? `${date}-${slotOf(r['Slot'])}` : null)
    if (!id) continue
    latest.set(id, status)
    const have = out.get(id)
    if (have) {
      if (status === 'partial') have.status = 'partial'
      have.minutes = have.minutes || minutesOf(r['Minutes'])
      have.note = r['Note'] || ''
    } else if (status === 'done' || status === 'partial') {
      const m = ID_RE.exec(id)
      out.set(id, {
        sessionId: id, date: m[1], slot: slotOf(r['Slot'] || m[2]), status,
        mentor: r['Mentor'] || '', lesson: r['Lesson #'] || '', topic: '', worked: '', stalled: '', next: '',
        score: '', unfinished: '', note: r['Note'] || '', start: null, minutes: minutesOf(r['Minutes']),
      })
    }
  }
  // A session the tutor has started but not closed is not a finished block yet:
  // it waits until the tutor writes an end time or a closing status.
  for (const [id, status] of latest) {
    const have = out.get(id)
    if (have && status === 'in progress' && !have.ended) out.delete(id)
  }
  return [...out.values()]
}

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)

// The block's title and description, as they will read in Bloom.
export function describe(s) {
  const what = SLOT_NAMES[s.slot] || s.slot || 'session'
  const title = clip(`MCAT ${what}${s.topic ? `: ${s.topic}` : ''}${s.status === 'partial' ? ' (partial)' : ''}`, 120)
  const lines = [
    [s.lesson && `Lesson ${s.lesson}`, s.mentor].filter(Boolean).join(' · '),
    s.worked && `What worked: ${s.worked}`,
    s.stalled && `Where I stalled: ${s.stalled}`,
    s.unfinished && `Unfinished: ${s.unfinished}`,
    s.next && `Next time: ${s.next}`,
    s.score && `Quiz score: ${s.score}`,
    s.note && `Note: ${s.note}`,
  ].filter(Boolean)
  return { title, description: clip(lines.join('\n'), 2000) }
}

// Changes whenever anything that reaches Bloom changes, so a session is
// rewritten only when the Tracker row behind it was edited.
export function fingerprint(s) {
  const text = JSON.stringify([s.date, s.slot, s.status, s.start, s.minutes, describe(s)])
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}
