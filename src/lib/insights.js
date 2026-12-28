// src/lib/insights.js
// ─────────────────────────────────────────────────────────────
// The number-crunching behind the Informatics page — "how many hours did I
// spend on X?" It turns finished, timed work into a flat list of time entries
// (each with a date, minutes, category and title), then aggregates them by
// category and by task and answers a free-typed question by matching it against
// those categories and titles.
//
// Only work that actually has a duration is counted — a checked-off task with
// no time estimate can't be measured in hours. Time comes from two places:
//   • one-off commitments that are done and have a duration, and
//   • completed occurrences of a recurring task that has a duration
//     (one hit per date it was checked off).
// Time-block "containers" are skipped — they're windows of the day, not work.
// ─────────────────────────────────────────────────────────────

import { isFixed } from './fixed.js'
import { computeSkills, skillForTopic, entryText, inferSkills } from './skills.js'
import { computeTopics } from './topics.js'
import { applyDuring } from './during.js'
import { breakMins, workedMins } from './focusBreaks.js'

const DATE_KEY_RE = /^(\d{4}-\d{2}-\d{2})_(.+)$/

// Join a task's subtasks into one searchable string ("Draft intro · Run assay").
// Subtasks describe what the work actually involved, so they're prime material
// for skill inference — included whether or not they were checked off.
function subtaskList(subs) {
  if (!Array.isArray(subs)) return []
  return subs.map(s => (s && s.text ? String(s.text).trim() : '')).filter(Boolean)
}
function subtaskText(subs) {
  if (!Array.isArray(subs)) return ''
  return subs.map(s => (s && s.text ? String(s.text) : '')).filter(Boolean).join(' · ')
}

// Filler words stripped from a question so "how many hours did I spend on mcat
// studying?" reduces to the topic words ["mcat","studying"].
const QUERY_STOP = new Set((
  'how many hours much time did i do i spend spent on doing for the a an of my me this ' +
  'week month year today yesterday so far in during with and or to at get got have has ' +
  'been was were is are total overall about roughly around approximately number amount'
).split(/\s+/))

function stem(w) {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3)
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2)
  if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1)
  return w
}
export function topicWords(q) {
  return (q || '').toLowerCase().match(/[a-z0-9]+/g)?.filter(w => w.length >= 2 && !QUERY_STOP.has(w)).map(stem) || []
}

// Strip a leading time prefix ("9:00 AM — ", "9:00 – ") off a task label so the
// same task on different days groups under one title.
export function cleanTitle(label) {
  return (label || '').replace(/^\s*\d{1,2}:\d{2}\s*(?:am|pm)?\s*[—–-]\s*/i, '').trim()
}

const clock24 = (label) => { const m = /^\s*(\d{1,2}):(\d{2})\s*(am|pm)\s*[—–-]/i.exec(label || ''); return m ? `${String(Number(m[1]) % 12 + (/pm/i.test(m[3]) ? 12 : 0)).padStart(2, '0')}:${m[2]}` : '' }
const startOf = (date, time) => { const at = Date.parse(`${date}T${String(time || '').slice(0, 5)}`); return date && time && Number.isFinite(at) ? { start: at } : {} }

// The richer "activity" list, built from the completion log so it captures
// EVERYTHING you finished — not just work that had a duration. Each entry gets
// its minutes filled in when the task's duration is known (a one-off commitment
// or a recurring template), and 0 otherwise. `once` or `repeats` says which of
// those it was, and `set` whether a one-off keeps its time (lib/fixed.js). This is what lets the page surface
// topics studied / projects done / skills used even with no hours attached.
// `start` is when it was planned for, in ms, when that is known: what a mood after it is set beside (lib/moodLinks.js).
//   log: [{ date, label, tag, storageKey, ts }]
//   focusRuns: pauses kept from Focus (lib/focusRuns.js). `mins` leaves them out; `span` is start to finish.
export function computeActivity({ log = [], commitments = [], recurringTasks = [], focusRuns = {} }) {
  const cById = new Map((commitments || []).map(c => [c.id, c]))
  const rById = new Map((recurringTasks || []).map(t => [t.id, t]))
  const out = [], counted = new Set()
  for (const e of (log || [])) {
    // Something you removed, moved to another day or didn't get to isn't something you did.
    if (e.tag === 'deleted' || e.tag === 'rescheduled' || /^(rescheduled|skipped|deleted): /i.test(e.label || '')) continue
    const key = e.storageKey || ''
    const tapped = e.date || (e.ts ? String(e.ts).slice(0, 10) : '')
    if (!tapped) continue
    // The log keeps the day you tapped. Checked off late, it still belongs to the
    // day it was on. One done ahead of its day counts when you tapped it.
    const on = key.match(DATE_KEY_RE)?.[1] || cById.get(key)?.date, date = on && on < tapped ? on : tapped
    // Checked off twice for the same day is still one time it was done.
    if (key) { if (counted.has(key + '|' + date)) continue; counted.add(key + '|' + date) }
    // An older one says its time at the front of its name: "8:00 AM — Lab".
    let from = startOf(date, clock24(e.label)), mins = 0, span = 0, cat = e.tag || '', title = cleanTitle(e.label || ''), desc = '', subs = '', subList = []
    const c = cById.get(key)
    if (c) {
      if (c.block) continue
      from = { once: true, set: isFixed(c), ...from, ...startOf(c.date, c.time) }
      mins = span = c.durationMins || 0
      const run = focusRuns[`${c.date}:${c.id}`]
      if (run && mins && Number.isFinite(from.start)) mins = workedMins(run, from.start, from.start + mins * 60000)
      cat = cat || c.cat || ''; if (!title) title = (c.text || '').trim()
      desc = c.description || ''; subs = subtaskText(c.subtasks); subList = subtaskList(c.subtasks)
    } else {
      const m = key.match(DATE_KEY_RE)
      if (m && rById.has(m[2])) {
        const t = rById.get(m[2])
        if (t.block) continue
        // A repeating one can be moved for a day, so its usual time only counts when it was checked off after it.
        const at = startOf(m[1], t.time), tap = Date.parse(e.ts)
        from = { repeats: true, ...from, ...(at.start <= tap && tap - at.start < 12 * 3600000 ? at : {}) }
        // Finished from Focus, it has the length it had that day.
        const run = focusRuns[`${m[1]}:${m[2]}`]
        span = run?.mins || t.durationMins || 0; mins = run?.mins ? Math.max(0, span - breakMins(run, run.startedAt, run.endedAt)) : span
        cat = cat || t.cat || t.tag || ''
        if (!title) title = (t.title || t.text || '').trim()
        desc = t.note || t.description || ''; subs = subtaskText(t.subtasks); subList = subtaskList(t.subtasks)
      }
    }
    out.push({ date, mins, cat, title: title || 'Untitled', desc, subs, subList, kind: 'log', ...(span !== mins ? { span } : {}), ...from })
  }
  return out
}

// Time the user recorded by hand (see storage.getTimeLogs) → entries. This is
// how work with no duration attached still counts as real hours.
export function timeLogEntries(timeLogs = []) {
  return (timeLogs || [])
    .filter(t => t && t.date && t.mins > 0)
    .map(t => ({ date: t.date, mins: t.mins, cat: t.cat || '', title: (t.title || '').trim() || 'Logged time', kind: 'manual', id: t.id }))
}

// The full entry list the page runs on: everything you checked off (with hours
// filled in where a task had a duration) plus any time you logged by hand.
export function computeEntries(data) {
  const activity = computeActivity(data)
  const spine = activity.length ? activity : computeTimeEntries(data)
  // Something that happens during another task shares its minutes (lib/during.js).
  return [...applyDuring(spine, data), ...timeLogEntries(data.timeLogs)]
}

// Build the flat time-entry list from the app's data.
//   commitments:     enriched commitment rows (durationMins, cat, text, done, date, block)
//   recurringTasks:  rule-enriched recurring rows (durationMins, cat/tag, title/text, block)
//   completions:     { storageKey: true } — commitment ids, and "<date>_<id>" for recurring
export function computeTimeEntries({ commitments = [], recurringTasks = [], completions = {} }) {
  const entries = []

  // One-off commitments that are finished and timed.
  for (const c of commitments) {
    if (c.block) continue
    if (!c.done || !c.durationMins || !c.date) continue
    entries.push({ date: c.date, mins: c.durationMins, cat: c.cat || '', title: (c.text || '').trim(), desc: c.description || '', subs: subtaskText(c.subtasks), subList: subtaskList(c.subtasks), kind: 'task', once: true, set: isFixed(c) })
  }

  // Recurring occurrences: one entry per date the task was checked off.
  const recById = new Map((recurringTasks || []).map(t => [t.id, t]))
  for (const [key, val] of Object.entries(completions || {})) {
    if (!val) continue
    const m = key.match(DATE_KEY_RE)
    if (!m) continue                                  // a plain commitment id — handled above
    const t = recById.get(m[2])
    if (!t || t.block || !t.durationMins) continue
    entries.push({ date: m[1], mins: t.durationMins, cat: t.cat || t.tag || '', title: (t.title || t.text || '').trim(), desc: t.note || t.description || '', subs: subtaskText(t.subtasks), subList: subtaskList(t.subtasks), kind: 'recurring', repeats: true })
  }

  return entries
}

// Restrict entries to a range: 'week' (last 7 days), 'month' (last 30), 'all'.
export function filterByRange(entries, range) {
  if (range === 'all' || !range) return entries
  const days = range === 'week' ? 7 : range === 'month' ? 30 : range === 'year' ? 365 : 0
  if (!days) return entries
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (days - 1))
  const cut = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
  return entries.filter(e => e.date >= cut)
}

// Restrict entries to the days from `from` to `to` inclusive (YYYY-MM-DD).
export function filterByDates(entries, from, to) {
  return entries.filter(e => e.date && (!from || e.date >= from) && (!to || e.date <= to))
}

function catMeta(catId, categories) {
  const c = (categories || []).find(x => x.id === catId)
  return { id: catId || '', label: c?.label || (catId ? catId : 'Uncategorized'), color: c?.color || '#9AA6B2', icon: c?.icon || '' }
}

// Roll entries up by category and by task title.
export function aggregate(entries, categories) {
  const byCat = new Map(), byTask = new Map()
  let totalMins = 0
  const dayset = new Set()
  for (const e of entries) {
    totalMins += e.mins
    dayset.add(e.date)
    const cm = catMeta(e.cat, categories)
    const cRow = byCat.get(cm.id) || { ...cm, mins: 0, count: 0 }
    cRow.mins += e.mins; cRow.count += 1; byCat.set(cm.id, cRow)
    const tkey = (e.title || 'Untitled').toLowerCase()
    const tRow = byTask.get(tkey) || { title: e.title || 'Untitled', cat: e.cat, mins: 0, count: 0 }
    tRow.mins += e.mins; tRow.count += 1; byTask.set(tkey, tRow)
  }
  return {
    totalMins,
    days: dayset.size,
    byCategory: [...byCat.values()].sort((a, b) => b.mins - a.mins || b.count - a.count),
    byTask: [...byTask.values()].sort((a, b) => b.mins - a.mins || b.count - a.count),
  }
}

// Answer "how many hours did I spend on <topic>?" Matches the topic words
// against each entry's category label + title; an entry counts if it shares any
// topic word. Returns the total plus the matched category/task breakdown so the
// page can show what it counted.
export function answerQuery(entries, query, categories) {
  const words = topicWords(query)
  if (!words.length) return null
  // If the topic names a skill ("writing", "lab work"), fold that skill's own
  // keyword vocabulary into the match so entries that exercise the skill without
  // literally containing the word still count.
  const skillId = skillForTopic(words.join(' '))
  const matched = []
  for (const e of entries) {
    const hay = entryText(e, categories).toLowerCase()
    const hayWords = hay.match(/[a-z0-9]+/g)?.map(stem) || []
    let hit = words.some(w => hay.includes(w) || hayWords.some(hw => hw === w || (w.length >= 4 && hw.startsWith(w)) || (hw.length >= 4 && w.startsWith(hw))))
    if (!hit && skillId) hit = inferSkills(hay).includes(skillId)
    if (hit) matched.push(e)
  }
  const agg = aggregate(matched, categories)
  return {
    type: 'topic',
    topic: words.join(' '),
    totalMins: agg.totalMins,
    sessions: matched.length,
    days: agg.days,
    byCategory: agg.byCategory,
    byTask: agg.byTask.slice(0, 8),
    skills: computeSkills(matched, categories).slice(0, 6),
    // The matched entries themselves, newest first — so the page can show what
    // you actually wrote about each one, not just totals.
    entries: matched.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')),
  }
}

// Intent cues for "questions about yourself" — the page can answer more than
// "how many hours on X".
const SKILL_INTENT = /\bskills?\b|good at|best at|strength|strong suit|abilities|what can i do|what am i building|practic(e|ing) most/i
const TIME_INTENT = /where (does|did|is).*(time|hours?|day)|spend (the )?most|most time|busiest|what do i (spend|do) most|how do i spend|time breakdown|where (do|did) i put/i
const SUMMARY_INTENT = /summar|overview|about (me|myself)|tell me about (me|myself)|how (am|have) i (doing|been)|what have i (been )?(doing|working|up to)|recap|what did i (do|get done)/i

// Answer a free-typed question about yourself. Detects a few intents and
// returns a typed result the Informatics page renders differently:
//   { type:'skills'  , skills, sessions, totalMins }
//   { type:'overview', byCategory, byTask, topics, skills, totalMins, sessions, days }
//   { type:'topic'   , ...answerQuery(...) }   ← the classic "hours on X"
//   `topics` (optional) — the rows computeTopics already built for these
//   entries. Asking for one by its exact name answers with that row's own
//   sessions, so the answer and the row it came from can never disagree.
export function answerQuestion(entries, query, categories, { topics } = {}) {
  const q = (query || '').trim()
  if (!q) return null
  const topic = topicWords(q).join(' ')

  const named = (topics || []).find(t => t.label.toLowerCase() === q.toLowerCase())
  if (named) {
    const agg = aggregate(named.entries, categories)
    return {
      type: 'topic',
      topic: named.label,
      totalMins: named.mins,
      sessions: named.count,
      days: named.days,
      byCategory: agg.byCategory,
      byTask: agg.byTask.slice(0, 8),
      skills: computeSkills(named.entries, categories).slice(0, 6),
      entries: named.entries,
    }
  }

  // "What skills am I using / good at?" — but only when it's a general skills
  // question, not "hours on <a specific skill>", which topic-mode handles better.
  if (SKILL_INTENT.test(q) && !skillForTopic(topic)) {
    const skills = computeSkills(entries, categories)
    const agg = aggregate(entries, categories)
    return { type: 'skills', topic: topic || 'your skills', skills: skills.slice(0, 12), sessions: entries.length, totalMins: agg.totalMins, days: agg.days }
  }

  // "Where does my time go? / What do I spend the most time on?"
  if (TIME_INTENT.test(q) || SUMMARY_INTENT.test(q)) {
    const agg = aggregate(entries, categories)
    return {
      type: 'overview',
      topic: topic || 'your time',
      totalMins: agg.totalMins,
      sessions: entries.length,
      days: agg.days,
      byCategory: agg.byCategory.slice(0, 8),
      byTask: agg.byTask.slice(0, 6),
      // The things you worked on, read from titles, descriptions and subtasks
      // (never the one-off sessions nothing else matched).
      topics: (topics || computeTopics(entries)).filter(t => !t.fallback).slice(0, 6),
      skills: computeSkills(entries, categories).slice(0, 6),
    }
  }

  return answerQuery(entries, q, categories)
}

// "7h 30m" — compact hours+minutes. Also exposes decimal hours for a subtitle.
export function fmtHours(mins) {
  const m = Math.max(0, Math.round(mins || 0))
  const h = Math.floor(m / 60), r = m % 60
  if (h === 0) return `${r}m`
  if (r === 0) return `${h}h`
  return `${h}h ${r}m`
}
export function decimalHours(mins) {
  return Math.round((mins || 0) / 6) / 10   // one decimal place
}
