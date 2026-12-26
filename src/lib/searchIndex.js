// src/lib/searchIndex.js
// ─────────────────────────────────────────────────────────────
// One search over everything you have written or logged in Bloom, not just
// task titles. Each thing becomes a row with ALL of its words (title, notes,
// subtasks, who, where, labels…), and a query matches when every word typed
// appears somewhere in the row, in any order, whole or part.
//
//   buildIndex(data)  → [{ kind, date, title, body, tab }]
//   searchIndex(rows, q, { limit }) → [{ ...row, snippet }]  best first
//
// What goes in (data, all optional):
//   commitments   tasks and one-off events, with description, subtasks, person, place
//   recurring     repeating tasks, with note and subtasks
//   stepTimes     steps inside a step (with completions, their ticks): each its
//                 own row, on the day it was ticked (lib/nestedRecords.js)
//   events        multi-day events
//   log           what you finished
//   journal       thought-journal entries
//   dayNotes      the note on a day
//   thoughts      the thoughts board
//   notes         the scratch notes page
//   checkins      mood check-ins: the "why" and the feelings tagged
//   episodes      conditions logged, with their notes   (effects: their names)
//   timeLogs      time you logged
//   papers        saved papers: title and any text fields
//   places        saved places
//   app           the app itself: pages, settings sections and settings
//                 (lib/appMap.js), so "dns" or "font" finds where it lives.
//                 These rows carry `where` (the path to it) and `go`.
//
// Pure: tests/searchIndex.test.mjs.
// ─────────────────────────────────────────────────────────────
import { nestedRecords } from './nestedRecords.js'

const day = (iso) => (typeof iso === 'string' && iso.length >= 10 ? iso.slice(0, 10) : '')
const localDay = (iso) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '' }
const str = (v) => (typeof v === 'string' ? v : '')
const join = (...parts) => parts.flat(3).map(p => (typeof p === 'string' || typeof p === 'number' ? String(p) : '')).filter(Boolean).join(' · ')
const subs = (list) => (Array.isArray(list) ? list.filter(s => !s?.gone).map(s => str(s?.text ?? s?.label ?? s)).filter(Boolean) : [])

export function buildIndex(d = {}) {
  const rows = []
  const add = (kind, tab, date, title, body, mins = 0) => { const t = str(title).trim(), b = str(body).trim(); if (t || b) rows.push({ kind, tab, date: date || '', title: t || b.slice(0, 80), body: b, ...(mins > 0 ? { mins } : {}) }) }
  const fxName = new Map((d.effects || []).map(f => [f.id, f.name]))
  const catName = new Map((d.categories || []).map(c => [c.id, c.label || c.name || c.id]))

  for (const c of d.commitments || []) add(c.block ? 'Block' : 'Task', 'calendar', c.date || '', c.text || c.title,
    join(c.description, c.note, subs(c.subtasks), c.person && `with ${c.person}`, c.location?.name, catName.get(c.cat) || c.cat, (c.cats || []).map(x => catName.get(x) || x)), Number(c.durationMins) || 0)
  for (const r of d.recurring || []) add('Repeating', 'recurring', '', str(r.label).replace(/^~?\d{1,2}:\d{2}\s*(?:AM|PM)?\s*(?:—\s*)?/i, ''),
    join(r.label, r.note, subs(r.subtasks), r.location?.name, catName.get(r.cat) || r.cat))
  for (const s of nestedRecords(d)) rows.push({ kind: s.done ? 'Done' : 'Step', tab: s.date ? 'calendar' : 'recurring', date: s.date, title: s.text, body: s.note, within: s.within, done: s.done, taskId: s.taskId, stepId: s.stepId, id: s.id })
  for (const e of d.events || []) add('Event', 'calendar', e.startDate || '', e.label, join(e.note, e.description))
  for (const e of d.log || []) add('Done', 'calendar', e.date || day(e.ts), e.label, join(e.note))
  for (const j of d.journal || []) add('Thought journal', 'journal', localDay(j.at), '', join(j.text, j.place && `at ${j.place}`))
  for (const [date, n] of Object.entries(d.dayNotes || {})) add('Day note', 'calendar', date, '', typeof n === 'string' ? n : join(n?.text, n?.note))
  for (const t of d.thoughts || []) add('Thought', 'thoughts', day(t.createdAt), t.title, join(t.text, t.body, t.name))
  if (str(d.notes).trim()) for (const para of str(d.notes).split(/\n{2,}/)) add('Note', 'notes', '', '', para)
  for (const c of d.checkins || []) if (str(c.note).trim() || (c.emotions || []).length) add('Check-in', 'wellness', c.date || localDay(c.ts), '', join(c.note, (c.emotions || []).map(id => d.emotionName?.(id) || id)))
  for (const e of d.episodes || []) add('Condition', 'wellness', localDay(e.start), fxName.get(e.effectId) || '', join(e.note))
  for (const t of d.timeLogs || []) add('Time logged', 'informatics', t.date || '', t.title, join(t.note, t.person && `with ${t.person}`), Number(t.mins ?? t.minutes ?? t.durationMins) || 0)
  for (const p of d.papers || []) add('Paper', 'papers', day(p.created_at || p.createdAt), p.title, join(p.authors, p.journal, p.abstract, p.notes, p.summary, p.tags))
  for (const p of d.places || []) add('Place', 'informatics', '', p.name, join(p.kind))
  for (const a of d.app || []) if (str(a.title).trim()) rows.push({ kind: a.kind || 'Setting', tab: '', date: '', title: a.title, body: join(a.where, a.words), where: str(a.where), go: a.go, app: true })
  return rows
}

const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
// Every word of the query must appear somewhere in the row.
export function searchIndex(rows, q, { limit = 60 } = {}) {
  const words = fold(q).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const out = []
  for (const r of rows || []) {
    const title = fold(r.title), body = fold(r.body)
    if (!words.every(w => title.includes(w) || body.includes(w))) continue
    const inTitle = words.filter(w => title.includes(w)).length
    // Where the first word that is only in the body sits, for the snippet.
    const w0 = words.find(w => body.includes(w))
    let snippet = ''
    if (w0 && r.body) {
      const i = body.indexOf(w0), a = Math.max(0, i - 40), z = Math.min(r.body.length, i + 110)
      snippet = (a > 0 ? '…' : '') + r.body.slice(a, z).replace(/\s+/g, ' ') + (z < r.body.length ? '…' : '')
    }
    // A place in the app comes before things you wrote that mention the word:
    // typing "reminders" is far more often a hunt for the setting.
    out.push({ ...r, snippet: r.app ? r.where : snippet, score: inTitle * 10 + (r.date ? 1 : 0) + (r.app ? 25 : 0) })
  }
  return out.sort((a, b) => b.score - a.score || (b.date || '').localeCompare(a.date || '')).slice(0, limit)
}
