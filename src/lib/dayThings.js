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
//     with:<name>    1 on a day they came up in what you logged or wrote, 0 on other days you did either
//     at:<place>     1 on a day you were there 20 minutes or more, 0 on a day you were only elsewhere
//     goal:<name>    1 on a day something logged matched that goal, 0 on other days you logged
//     since:<name>   1 once it has been 3 days or more since that, 0 when it was more recent
//   Two that fall on the same days, or on opposite ones, are one: the first kind
//   in ORDER is kept. social: { [date]: 0|1 }, whether anyone came up at all.
//   A day with neither is unknown and left out. `keep` are keys already in use.
//   notesFrom(…)  → what you wrote outside the journal, as { at, text, from }
//
// The phrases are found by lib/topics.js, on this device, with no AI.
// Pure: tests/dayThings.test.mjs.
import { computeTopics } from './topics.js'
import { dayKey } from './study.js'
import { matchGoal } from './compass.js'

export const THINGS = { days: 5, tasks: 60, said: 40, meds: 12, people: 30, places: 30, goals: 12, gap: 3, stay: 20 }
const ORDER = ['goal', 'with', 'at', 'task', 'said', 'med']
const SOCIAL = /\b(friends?|family|mom|mother|dad|father|sister|brother|boyfriend|girlfriend|partner|roommates?|coworkers?|colleagues?|hang(?:ing)? ?out|hung out|party|together with)\b/i
const has = (text, name) => new RegExp(`(^|[^\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu').test(text)
const next = (k) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + 1); return dayKey(d.getTime()) }
const move = (k, n) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return dayKey(d.getTime()) }
// What you got, and when you found out, from the day notes (components/FollowUp.jsx).
export const resultsFrom = (notes) => Object.values(notes || {}).filter(n => n?.score && n.title && n.date).map(n => ({ title: n.title, date: n.date, score: n.score, found: n.foundOut || '', dated: !n.undated }))
const low = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
const VAGUE = /^(untitled|logged time|task|to ?do)$/i

// Words that carry a sentence and aren't what it's about. Vivian's Insights said
// regret went with days she wrote about "time".
const FILLER = new Set('feel feels feeling feelings felt like liked likes time times because really actually maybe probably even though much many every always never know knew known think thinks thought want wanted good bad better best worse nice great sure said say saying says tell told since until while enough people person something someone anything everything nothing kind sort came come coming back life yeah right left today'.split(' '))
export const isFiller = (key) => /^said:/.test(String(key)) && low(String(key).slice(5)).split(' ').every(w => FILLER.has(w))
export function dayThings({ entries = [], texts = [], meds = [], keep = [], from = '', skip = null, places = [], workName = '', goals = [], results = [], today = '' } = {}) {
  const on = {}, keys = [], kept = (p) => [...new Set(keep)].filter(k => String(k).startsWith(p))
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
  if (wrote.size >= THINGS.days * 2) for (const t of computeTopics(notes, { max: 60, minSessions: THINGS.days })) if (!t.fallback && t.label && t.label.length <= 40 && !isFiller('said:' + t.label)) said.set(low(t.label), new Set(t.entries.map(e => e.date)))
  // A phrase kept from before that isn't among the most written now is still looked for.
  for (const k of kept('said:')) { const p = low(k.slice(5)); if (!said.has(p)) said.set(p, new Set(notes.filter(n => low(n.desc).includes(p)).map(n => n.date))) }
  // Who: named in something logged, or in something written.
  const names = [...new Set((entries || []).flatMap(e => e?.people || []))].filter(n => n.length > 1), who = new Map(names.map(n => [n, new Set()])), either = new Set([...logged, ...wrote]), met = new Set()
  for (const e of entries || []) if (e?.date >= from) { for (const n of e.people || []) { who.get(n)?.add(e.date); met.add(e.date) } if (SOCIAL.test(`${e.title} ${e.desc || ''}`)) met.add(e.date) }
  for (const n of notes) { if (SOCIAL.test(n.desc)) met.add(n.date); for (const name of names) if (has(n.desc, name)) { who.get(name).add(n.date); met.add(n.date) } }
  pick('with:', who, either, THINGS.people)
  for (const p of [...said.keys()]) if (names.some(n => low(n) === p)) said.delete(p)
  pick('said:', said, wrote, THINGS.said)

  // Where: each place you named, but work, which has its own hours.
  const at = new Map(), out = new Set(), job = low(String(workName).split(',')[0])
  for (const s of places || []) { const n = String(s?.name || '').split(',')[0].trim(); if (!Number.isFinite(s?.start) || !n) continue
    const d = dayKey(s.start), mins = Number.isFinite(s.end) ? (s.end - s.start) / 60000 : 0; if (d < from || mins < THINGS.stay) continue
    out.add(d); if (!job || !low(n).includes(job)) at.set(n, (at.get(n) || new Set()).add(d)) }
  pick('at:', at, out, THINGS.places)

  // Your goals: a day with something toward it, and how long it had been.
  const toward = new Map((goals || []).map(g => [g.name, new Set()]))
  for (const e of entries || []) if (e?.date >= from) { const id = matchGoal({ ...e, cat: '' }, goals), g = (goals || []).find(x => x.id === id); if (g) toward.get(g.name).add(e.date) }
  pick('goal:', toward, logged, THINGS.goals)
  for (const [n, days] of toward) { const key = 'since:' + n; if (days.size < 3 && !keep.includes(key)) continue
    const col = {}; let gap = null; for (let d = [...days].sort()[0]; d && d <= (today || [...logged].sort().at(-1)); d = next(d)) { gap = days.has(d) ? 0 : gap + 1; col[d] = gap >= THINGS.gap ? 1 : 0 }
    const v = Object.values(col), ones = v.filter(Boolean).length; if (!keep.includes(key) && Math.min(ones, v.length - ones) < THINGS.days) continue
    keys.push(key); on[key] = col }

  // Something with a result: the week before it, the wait to find out, and the week after.
  for (const r of results || []) for (const [kind, a, b] of [['before', r.dated && r.date && move(r.date, -7), r.date && move(r.date, -1)], ['wait', r.date, r.found && move(r.found, -1)], ['after', r.found, r.found && move(r.found, 6)]]) {
    const key = `${kind}:${r.title}`; if (!a || !b || a > b || on[key]) continue
    const col = {}; for (let d = from; d && d <= today; d = next(d)) col[d] = d >= a && d <= b ? 1 : 0
    const v = Object.values(col), ones = v.filter(Boolean).length; if (!keep.includes(key) && (ones < THINGS.days || v.length - ones < THINGS.days * 4)) continue
    keys.push(key); on[key] = col }

  for (const m of (meds || []).slice(0, 12)) { const yes = new Set(m.takenDates), no = (m.skipped || []).map(s => s.date).filter(d => !yes.has(d)), key = 'med:' + m.title
    if (!m.title || (!keep.includes(key) && (yes.size < THINGS.days || no.length < THINGS.days || keys.filter(k => k.startsWith('med:')).length >= THINGS.meds))) continue
    keys.push(key); on[key] = Object.fromEntries([...[...yes].map(d => [d, 1]), ...no.map(d => [d, 0])]) }
  // The same days, or the opposite ones, said once.
  const rank = (k) => ORDER.indexOf(k.slice(0, k.indexOf(':'))), drop = new Set()
  for (const a of keys) for (const b of keys) { if (rank(a) < 0 || rank(b) <= rank(a) && !(rank(a) === rank(b) && a < b) || keep.includes(b) || drop.has(a) || drop.has(b)) continue
    const both = Object.keys(on[a]).filter(d => on[b][d] != null), same = both.filter(d => on[a][d] === on[b][d]).length
    if (both.length >= 10 && (same / both.length >= .92 || same / both.length <= .08)) drop.add(b) }
  return { keys: keys.filter(k => !drop.has(k)), on, social: Object.fromEntries([...either].map(d => [d, met.has(d) ? 1 : 0])) }
}

// Everything you wrote that isn't already in lib/scientist.js writings(): what a
// one-off task says under its name, notes on songs, "What do you want to
// remember?", notes on logged time, and the words in Records. A repeating task's
// description is the same every time, so it says nothing about a day.
export function notesFrom({ entries = [], timeLogs = [], songFeels = [], remembered = [], records = [], folders = [], answers = {} } = {}) {
  const out = [], add = (at, text, from) => { const t = typeof at === 'number' ? at : Date.parse(at), s = String(text || '').replace(/\s+/g, ' ').trim(); if (Number.isFinite(t) && s) out.push({ at: t, text: s, from }) }
  for (const e of entries || []) if (e?.once && e.date) add(e.date + 'T12:00:00', e.desc, `notes under ${e.title}`)
  for (const t of timeLogs || []) if (t?.date) add(t.date + 'T12:00:00', t.note || t.desc, `note on ${t.title || 'logged time'}`)
  for (const s of songFeels || []) add(s?.at, s?.note, `note on ${s?.track || 'a song'}`)
  for (const r of remembered || []) if (r?.date) add(r.date + 'T12:00:00', r.note, 'something to remember')
  for (const a of Object.values(answers || {})) if (a?.text) add(a.at, a.text, `your answer to “${a.question}”`)
  const words = new Set((folders || []).flatMap(f => (f?.fields || []).filter(x => x.type === 'text').map(x => x.id)))
  for (const r of records || []) if (r?.date) add(r.date + 'T12:00:00', [r.note, ...Object.entries(r.values || {}).filter(([id]) => words.has(id)).map(([, v]) => v)].filter(v => typeof v === 'string').join('. '), 'Records')
  return out
}

// What you wrote on the days behind a theory, newest first, in your own words:
// for a subject or a person, the sentence they are in. → [{ date, text, from }]
export function wroteOn(t, texts, n = 2) {
  const [, kind, what = ''] = /^(said|with):(.*)$/.exec(String(t?.driver)) || [], lag = t?.lag || 0
  const days = new Set((t?.evidence?.withDates || t?.days?.withDates || []).map(d => { if (!lag) return d; const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - lag); return dayKey(x.getTime()) }))
  const parts = low(what).split(/[,:]/).map(s => s.trim()).filter(Boolean), out = []
  const near = (s) => parts.some(p => (kind === 'with' ? has(s, p) : p.split(' ').every(w => low(s).includes(w.slice(0, Math.max(3, w.length - 2))))))
  for (const x of [...(texts || [])].sort((a, b) => b.at - a.at)) { const date = dayKey(x.at); if (!days.has(date) || out.some(o => o.date === date)) continue
    const lines = String(x.text).split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean), line = kind ? lines.find(near) : lines[0]; if (!line) continue
    out.push({ date, from: x.from, text: line.length > 150 ? line.slice(0, 148).replace(/\s+\S*$/, '') + '…' : line }); if (out.length >= n) break }
  return out
}
