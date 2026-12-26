// The particular things in your days, so Insights can compare them and not only
// broad kinds: each task you do often, each thing you often write about, and
// each medicine. Vivian (2026-12-26): "Why don't I see tasks or like written
// stuff affecting this", and "My written notes in every place I can write, those
// matter a lot."
//
//   dayThings({ entries, texts, meds, keep, from }) → { keys, on: { [key]: { [date]: 0|1 } } }
//     task:<title>   1 on a day it was ticked or logged, 0 on a day other things were
//     said:<phrase>  1 on a day you wrote about it, 0 on a day you wrote other things
//     med:<name>     1 on a day it was marked taken, 0 on a day it was marked skipped
//   A day with neither is unknown and left out. `keep` are keys already in use.
//   notesFrom(…)  → what you wrote outside the journal, as { at, text, from }
//
// The phrases are found by lib/topics.js, on this device, with no AI.
// Pure: tests/dayThings.test.mjs.
import { computeTopics } from './topics.js'
import { dayKey } from './study.js'

export const THINGS = { days: 5, tasks: 6, said: 6, meds: 3 }
const low = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
const VAGUE = /^(untitled|logged time|task|to ?do)$/i

export function dayThings({ entries = [], texts = [], meds = [], keep = [], from = '', skip = null } = {}) {
  const on = {}, keys = [], kept = (p) => keep.filter(k => String(k).startsWith(p))
  // The ones seen on enough days and missing on enough others, the most even first.
  const pick = (kind, sets, all, most) => {
    const found = [...sets].map(([name, days]) => ({ key: kind + name, days, n: Math.min(days.size, all.size - days.size) }))
    const old = kept(kind).map(k => ({ key: k, days: found.find(f => low(f.key) === low(k))?.days || new Set() }))
    const fresh = found.filter(f => f.n >= THINGS.days && !old.some(o => low(o.key) === low(f.key))).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key)).slice(0, most)
    for (const f of [...old, ...fresh]) { keys.push(f.key); on[f.key] = Object.fromEntries([...all].map(d => [d, f.days.has(d) ? 1 : 0])) }
  }
  const tasks = new Map(), called = new Map(), logged = new Set()
  for (const e of entries || []) { const t = low(e?.title); if (!e?.date || e.date < from) continue; logged.add(e.date)
    if (!t || t.length > 60 || VAGUE.test(t) || skip?.test(t)) continue
    if (!called.has(t)) called.set(t, String(e.title).trim()); const n = called.get(t); tasks.set(n, (tasks.get(n) || new Set()).add(e.date)) }
  pick('task:', tasks, logged, THINGS.tasks)

  const notes = (texts || []).map(t => ({ title: '', desc: t.text, date: dayKey(t.at), mins: 1 })).filter(t => t.date >= from), wrote = new Set(notes.map(n => n.date)), said = new Map()
  if (wrote.size >= THINGS.days * 2) for (const t of computeTopics(notes, { max: 60, minSessions: THINGS.days })) if (!t.fallback && t.label && t.label.length <= 40) said.set(low(t.label), new Set(t.entries.map(e => e.date)))
  // A phrase kept from before that isn't among the most written now is still looked for.
  for (const k of kept('said:')) { const p = low(k.slice(5)); if (!said.has(p)) said.set(p, new Set(notes.filter(n => low(n.desc).includes(p)).map(n => n.date))) }
  pick('said:', said, wrote, THINGS.said)

  for (const m of (meds || []).slice(0, 12)) { const yes = new Set(m.takenDates), no = (m.skipped || []).map(s => s.date).filter(d => !yes.has(d)), key = 'med:' + m.title
    if (!m.title || (!keep.includes(key) && (yes.size < THINGS.days || no.length < THINGS.days || keys.filter(k => k.startsWith('med:')).length >= THINGS.meds))) continue
    keys.push(key); on[key] = Object.fromEntries([...[...yes].map(d => [d, 1]), ...no.map(d => [d, 0])]) }
  return { keys, on }
}

// Everything you wrote that isn't already in lib/scientist.js writings(): what a
// one-off task says under its name, notes on songs, "What do you want to
// remember?", notes on logged time, and the words in Records. A repeating task's
// description is the same every time, so it says nothing about a day.
export function notesFrom({ entries = [], timeLogs = [], songFeels = [], remembered = [], records = [], folders = [] } = {}) {
  const out = [], add = (at, text, from) => { const t = typeof at === 'number' ? at : Date.parse(at), s = String(text || '').replace(/\s+/g, ' ').trim(); if (Number.isFinite(t) && s) out.push({ at: t, text: s, from }) }
  for (const e of entries || []) if (e?.once && e.date) add(e.date + 'T12:00:00', e.desc, `notes under ${e.title}`)
  for (const t of timeLogs || []) if (t?.date) add(t.date + 'T12:00:00', t.note || t.desc, `note on ${t.title || 'logged time'}`)
  for (const s of songFeels || []) add(s?.at, s?.note, `note on ${s?.track || 'a song'}`)
  for (const r of remembered || []) if (r?.date) add(r.date + 'T12:00:00', r.note, 'something to remember')
  const words = new Set((folders || []).flatMap(f => (f?.fields || []).filter(x => x.type === 'text').map(x => x.id)))
  for (const r of records || []) if (r?.date) add(r.date + 'T12:00:00', [r.note, ...Object.entries(r.values || {}).filter(([id]) => words.has(id)).map(([, v]) => v)].filter(v => typeof v === 'string').join('. '), 'Records')
  return out
}
