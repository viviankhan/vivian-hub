// src/lib/parseEvent.js
// ─────────────────────────────────────────────────────────────
// Client side of the AI assistant. Sends a natural-language command and/or
// photos of a task (a screenshot of an email, a syllabus page, a flyer, a
// handwritten list) and/or documents (a syllabus or agenda as a PDF or Word
// file, read by lib/docText.js) plus a snapshot of the user's current tasks to the
// parse-event Supabase Edge Function (which asks Gemini to plan actions) and
// returns { summary, actions }. The app shows the plan for confirmation, then
// applies it. The AI key lives only on the server — never in this public bundle.
// ─────────────────────────────────────────────────────────────

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const ENDPOINT = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/parse-event` : ''

// The functions only answer signed-in users, so send this user's session token
// (the anon key alone is refused). Imported lazily so the tests' shim of this
// file stays free of the Supabase client.
async function authToken() {
  try {
    const { supabase } = await import('./storage.js')
    const { data: { session } = {} } = await supabase.auth.getSession()
    return session?.access_token || SUPABASE_KEY
  } catch { return SUPABASE_KEY }
}

// The feature only makes sense once Supabase is configured (that's where the
// function lives). The UI hides its entry point when this is false.
export const aiScheduleAvailable = !!ENDPOINT

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

// Does the text the AI quoted for a date actually point at `today`?
// ("today", "tonight", or that calendar day in numbers or with its month name.)
const MONTH_NAMES = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']
export function saysToday(from, today) {
  const f = String(from || '').toLowerCase()
  if (!f) return false
  if (/\b(today|tonight|this (morning|afternoon|evening))\b/.test(f)) return true
  const [, tm, td] = String(today).split('-').map(Number)
  const nums = (f.match(/\d+/g) || []).map(Number)
  return nums.includes(td) && (nums.includes(tm) || f.includes(MONTH_NAMES[tm - 1]))
}

// When photos are read, an item the AI couldn't find a date for used to come
// back dated TODAY — its silent fallback. Two related photos (a flyer with the
// date, an agenda without one) made it worse: everything on the agenda landed
// on the current day. So with photos, a date of today has to be backed by what
// the photo or instruction actually said; otherwise the action is flagged
// `needsDate` and the review screen asks for the date before anything applies.
// The parse-event function does the same check; this repeats it so an older
// deployment of that function (which doesn't send `dateFrom`) is covered too.
export function flagGuessedDates(actions, { today, command = '' } = {}) {
  const commandSaysToday = /\b(today|tonight)\b/i.test(command)
  return (actions || []).map(a => {
    if (!a || (a.kind !== 'create' && a.kind !== 'event')) return a
    if (a.needsDate || a.inbox) return a
    const date = a.kind === 'event' ? a.startDate : a.date
    if (a.kind === 'create' && !date) return { ...a, needsDate: true }
    if (date === today && !commandSaysToday && !saysToday(a.dateFrom, today)) return { ...a, needsDate: true, guessedToday: true }
    return a
  })
}

// ── Repeating tasks ──────────────────────────────────────────
// The assistant can make a task recur ({ freq, interval, days, endDate } on a
// create, or a `repeat` action for an existing task). Birthdays and
// anniversaries recur every year whether or not the model remembered to say
// so — you can still switch one back to Once on the review screen.
export const REPEAT_FREQS = ['daily', 'weekly', 'monthly', 'yearly']
const WEEKDAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const YEARLY_WORDS = /\b(birthday|bday|b-day|anniversary)\b/i

export function weekdayOf(dateStr) {
  if (!dateStr) return null
  return WEEKDAY_NAMES[new Date(dateStr + 'T12:00:00').getDay()]
}

export function normalizeRepeat(r, date) {
  if (!r || typeof r !== 'object' || !REPEAT_FREQS.includes(r.freq)) return null
  const interval = Math.max(1, Math.min(99, Math.round(Number(r.interval) || 1)))
  let days = Array.isArray(r.days) ? r.days.filter(d => WEEKDAY_NAMES.includes(d)) : []
  if (r.freq === 'weekly' && !days.length) days = date ? [weekdayOf(date)] : []
  return { freq: r.freq, interval, days: r.freq === 'weekly' ? days : [], endDate: r.endDate || '' }
}

export function applyRepeatDefaults(actions) {
  return (actions || []).map(a => {
    if (!a || a.kind !== 'create') return a
    if (a.inbox) return { ...a, repeat: null }
    const repeat = normalizeRepeat(a.repeat, a.date)
      || (YEARLY_WORDS.test(a.title || '') ? { freq: 'yearly', interval: 1, days: [], endDate: '' } : null)
    // A birthday with no date would otherwise repeat on today's date forever.
    const needsDate = a.needsDate || (!a.date && !!repeat && (repeat.freq === 'yearly' || repeat.freq === 'monthly'))
    return needsDate ? { ...a, repeat, needsDate } : { ...a, repeat }
  })
}

// ── Inbox tasks ──────────────────────────────────────────────
// "Make it an inbox task", "inbox/saved task", "no day yet": what the
// assistant makes goes in the Inbox (no date, no time) instead of on a day.
// The parse-event function marks these `inbox`; this does it here too, from
// the words of the request, so a function deployed before it knew about the
// Inbox still puts them there. A day that was named is kept at the start of
// the notes ("For Thu, Dec 10.").
//
// It is decided task by task. The request is cut into its parts ("Put File
// notes in my inbox, and add Read chapter to tomorrow" is two). A task named in
// a part that asks for the Inbox goes there; one named in a part that does not
// stays where it was planned. When an Inbox part names no task ("…make it an
// inbox task"), it is about all of them. When a task can't be matched to a
// part, it stays as planned and is marked `inboxUnsure`, so the review asks.
// Something given a time, or a repeating task, is never moved: a time she gave
// is kept.
export const INBOX_WORDS = /\b(in(to)? (my |the )?inbox|inbox task|inbox\/saved|saved task|no (day|date) yet)\b/i
// "Saved task" on its own may mean a reusable copy, not the Inbox, so those
// parts ask instead of moving anything (ChatGPT, #22).
const INBOX_SURE = /\b(in(to)? (my |the )?inbox|inbox task|inbox\/saved|no (day|date) yet)\b/i
const SHORT_DAY = (date) => new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
export function intoInbox(a) {
  if (!a || a.kind !== 'create') return a
  const day = a.date ? `For ${SHORT_DAY(a.date)}.` : ''
  const description = day && !String(a.description || '').includes(day) ? [day, a.description].filter(Boolean).join(' ') : (a.description || '')
  // The day she asked for, with its year, so it can be offered when she schedules it.
  const out = { ...a, inbox: true, date: '', time: '', repeat: null, description, ...(a.date ? { forDate: a.date } : {}) }
  delete out.needsDate; delete out.guessedToday; delete out.inboxUnsure
  return out
}
// The parts of a request: sentences, then ", and", "; ", " and then ", " but ".
function requestParts(command) {
  return String(command || '').split(/[.;!?\n]+|,\s*(?:and\s+|then\s+)?|\s+and\s+(?=(?:add|put|make|schedule|create|also|then)\b)|\s+but\s+/i)
    .map(x => x.trim()).filter(Boolean)
}
// The words worth matching: lower case, plurals folded ("notes" → note),
// numbers kept whole, so "chapter 1" and "chapter 2" stay apart.
const STOP = new Set(['the', 'and', 'for', 'with', 'my', 'to', 'a', 'an', 'in', 'on', 'of', 'it', 'at'])
function words(text) {
  return String(text || '').toLowerCase().split(/[^a-z0-9]+/)
    .filter(w => w && !STOP.has(w) && (w.length >= 3 || /\d/.test(w)))
    .map(w => (w.length > 3 && w.endsWith('s') && !/\d/.test(w)) ? w.slice(0, -1) : w)
}
// Which task a part of the request is about: the one most of whose title
// words it says. Two tasks tied for that: it's not clear (`ties`).
function partNames(part, creates) {
  const hay = new Set(words(part))
  const scored = creates.map(a => {
    const w = words(a.title)
    return { a, score: w.length ? w.filter(x => hay.has(x)).length / w.length : 0 }
  })
  const best = Math.max(0, ...scored.map(x => x.score))
  if (best === 0) return { one: null, ties: [] }
  const top = scored.filter(x => x.score === best).map(x => x.a)
  return top.length === 1 ? { one: top[0], ties: [] } : { one: null, ties: top }
}
// The day an Inbox task was asked for, with its year: from the function
// (`forDate`, or a date it left in), else from "For Thu, Dec 10." at the start
// of the notes, read against the day of the request (the next such date, from a
// week before it on). '' when there's none.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
export function askedDate(a, day = todayStr()) {
  if (a?.forDate && /^\d{4}-\d{2}-\d{2}$/.test(a.forDate)) return a.forDate
  if (a?.date && /^\d{4}-\d{2}-\d{2}$/.test(a.date)) return a.date
  const m = /^For (?:[A-Z][a-z]{2}, )?([A-Z][a-z]{2}) (\d{1,2})\./.exec(String(a?.description || ''))
  const mon = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1
  if (mon < 0) return ''
  const [y, mo, d] = String(day).split('-').map(Number)
  const from = new Date(y, mo - 1, d - 7)
  let at = new Date(y, mon, Number(m[2]))
  if (at < from) at = new Date(y + 1, mon, Number(m[2]))
  const pad = (n) => String(n).padStart(2, '0')
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
}
export function markInboxAsks(actions, command = '', day = todayStr()) {
  const creates = (actions || []).filter(a => a && a.kind === 'create')
  const parts = requestParts(command).map(p => ({ text: p, asks: INBOX_WORDS.test(p), sure: INBOX_SURE.test(p), ...partNames(p, creates) }))
  const asks = parts.filter(p => p.asks)
  // An Inbox part that is about none of the tasks is about all of them.
  const forAll = asks.some(p => !p.one && !p.ties.length)
  // The parts asking for the Inbox that are about this task: by name, or by
  // naming no task at all (about every one), or the only task there is.
  // [] = named only where the Inbox wasn't asked for; null = could be this
  // task or another.
  const aboutOf = (a) => {
    const mine = parts.filter(p => p.one === a)
    return mine.some(p => p.asks) ? mine.filter(p => p.asks)
      : asks.some(p => p.ties.includes(a)) ? null
      : forAll ? asks.filter(p => !p.one && !p.ties.length)
      : mine.length ? []
      : creates.length === 1 ? asks : null
  }
  return (actions || []).map(a => {
    if (!a || a.kind !== 'create') return a
    const keep = !!a.time || !!a.repeat
    if (a.inbox) {
      if (keep) { const out = { ...a }; delete out.inbox; return out }
      // Marked by the function: keep the day asked for, with its year.
      const asked = askedDate(a, day)
      const withDay = { ...a, date: asked || '' }
      delete withDay.inbox; delete withDay.forDate
      // No Inbox words at all (the function read "for someday" or the like): trust it.
      if (!asks.length) return intoInbox(withDay)
      // Otherwise this task's own part decides: a sure Inbox ask moves it;
      // "saved task" alone, or no part clearly about it, asks (Codex, #141).
      const about = aboutOf(a)
      return about && about.some(p => p.sure) ? intoInbox(withDay) : { ...withDay, inboxUnsure: true }
    }
    if (!asks.length || keep) return a
    const about = aboutOf(a)
    if (about === null) return { ...a, inboxUnsure: true }   // could be this task or another: ask
    if (!about.length) return a                             // named only where the Inbox wasn't asked for
    return about.some(p => p.sure) ? intoInbox(a) : { ...a, inboxUnsure: true }   // only "saved task": ask
  })
}

// "Yearly", "Every 2 weeks · Mon, Thu", "Monthly".
export function describeRepeat(r) {
  if (!r) return ''
  const n = r.interval > 1 ? r.interval : 0
  const unit = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[r.freq]
  const base = n ? `Every ${n} ${unit}s` : ({ daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' }[r.freq])
  const days = r.freq === 'weekly' && r.days && r.days.length
    ? ' · ' + r.days.map(d => d.slice(0, 1).toUpperCase() + d.slice(1, 3)).join(', ') : ''
  return `Repeats: ${base}${days}${r.endDate ? ` · until ${r.endDate}` : ''}`
}

function fmt12(t) {
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}

// A recurring-task template (the Recurring tab's shape — same as the add
// sheet's Repeat option builds) from a planned task and its repeat rule.
// Subtasks have no home on a template, so they're kept as lines in its note.
export function recurringFromTask(t, repeat, { id, today }) {
  const r = normalizeRepeat(repeat, t.date) || { freq: 'weekly', interval: 1, days: [], endDate: '' }
  const startDate = t.date || today
  const title = String(t.title || t.text || '').trim()
  const subs = (t.subtasks || []).map(s => s && s.text).filter(Boolean)
  const note = [String(t.description || '').trim(), ...subs.map(x => `• ${x}`)].filter(Boolean).join('\n')
  const cat = (t.categoryIds && t.categoryIds[0]) || t.cat || null
  return {
    id,
    freq: r.freq,
    interval: r.interval,
    days: r.freq === 'weekly' ? (r.days.length ? r.days : [weekdayOf(startDate)]) : [],
    monthDay: (r.freq === 'monthly' || r.freq === 'yearly') ? parseInt(startDate.slice(8, 10), 10) : null,
    cat, tag: cat,
    label: t.time ? `${fmt12(t.time)} — ${title}` : title,
    note,
    durationMins: t.durationMins || null,
    startDate,
    endDate: r.endDate || null,
    ...(t.icon ? { icon: t.icon } : {}),
    ...(t.color ? { color: t.color } : {}),
    ...(typeof t.fixed === 'boolean' ? { fixed: t.fixed } : {}),
  }
}

// Overlapping screenshots of one list (scrolling a patient portal and
// screenshotting as you go) show the same card two or three times, and the
// model sometimes plans it once per screenshot. Two timed tasks on the same
// date at the same minute are the same appointment: keep one, filling in
// whatever the other copy read that it didn't. Same day at different times
// stays separate — back-to-back procedures are real.
export function mergeDuplicateItems(actions) {
  const out = []
  const byKey = new Map()
  for (const a of actions || []) {
    if (!a || a.kind !== 'create' || !a.date || !a.time || a.repeat) { out.push(a); continue }
    const key = `${a.date} ${a.time}`
    const i = byKey.get(key)
    if (i === undefined) { byKey.set(key, out.length); out.push(a); continue }
    const kept = out[i]
    const longer = (x, y) => (String(y || '').length > String(x || '').length ? y : x)
    out[i] = {
      ...a, ...kept,
      title: longer(kept.title, a.title),
      description: longer(kept.description, a.description),
      durationMins: kept.durationMins || a.durationMins || 0,
      categoryIds: [...new Set([...(kept.categoryIds || []), ...(a.categoryIds || [])])],
      reminders: (kept.reminders && kept.reminders.length) ? kept.reminders : (a.reminders || []),
      subtasks: (kept.subtasks && kept.subtasks.length) ? kept.subtasks : (a.subtasks || []),
    }
  }
  return out
}

// With an appointment list, the function also returns `seen`: every card the
// model read off the screenshots ({ date, time, title }). The model has been
// known to read a card and still leave it out of the plan — two "OBG
// Procedure" visits on one day came back as one. So any seen date + time with
// no task at that minute gets one: a copy of the same-titled visit that day
// when there is one (it carries the location and notes), else a bare task.
const normTitle = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
export function fillMissedCards(actions, seen) {
  const out = [...(actions || [])]
  let added = 0
  const have = new Set(out.filter(a => a && a.kind === 'create' && a.date && a.time).map(a => `${a.date} ${a.time}`))
  for (const c of Array.isArray(seen) ? seen : []) {
    if (!c || !c.date || !c.time || !c.title) continue
    const key = `${c.date} ${c.time}`
    if (have.has(key)) continue
    have.add(key)
    const t = normTitle(c.title)
    const sibling = out.find(a => a && a.kind === 'create' && a.date === c.date && t
      && (normTitle(a.title).includes(t) || t.includes(normTitle(a.title))))
    const task = sibling
      ? { ...sibling, time: c.time }
      : { kind: 'create', title: c.title, date: c.date, dateFrom: '', time: c.time, durationMins: 60,
          categoryIds: [], description: '', subtasks: [], reminders: [], repeat: null }
    // Sit it next to that day's other items rather than at the end.
    let at = out.length
    for (let i = out.length - 1; i >= 0; i--) if (out[i] && out[i].kind === 'create' && out[i].date === c.date) { at = i + 1; break }
    out.splice(at, 0, task)
    added++
  }
  return { actions: out, added }
}

// A task saved with no reminders of its own follows Settings → Reminders. The
// model kept picking reminders nobody asked for ("1 day & 90 min before"),
// which overrode those defaults, so its reminders are kept only when the
// instruction actually asked for some.
const ASKED_FOR_REMINDERS = /\b(remind|reminders?|alerts?|alarms?|notif(y|ication)s?|ping me|heads.?up)\b/i
export function keepAskedReminders(actions, command = '') {
  if (ASKED_FOR_REMINDERS.test(String(command || ''))) return actions
  return (actions || []).map(a => (a && Array.isArray(a.reminders) && a.reminders.length ? { ...a, reminders: [] } : a))
}

// How many photos one request may carry, matching the function's own cap.
// Ten covers a long appointment list screenshotted while scrolling.
export const MAX_ASSISTANT_IMAGES = 10

// Ask the assistant to plan actions for `command`, given the user's categories
// and a snapshot of their current tasks (so it can act on existing ones).
// `images` are downscaled photos as { data (base64, no data: prefix), mimeType }
// `documents` come from readDocument(): { name, mimeType, data } for a PDF
// sent whole, or { name, text } for a document sent as its text.
// — the command is optional when at least one photo or document is attached.
// Returns { summary, actions }. Throws an Error with a readable message on
// failure. A valid-but-empty plan comes back as { summary, actions: [], error }.
export async function runAssistant(command, opts = {}) {
  const { body, ctx } = buildRequest(command, opts)
  const headers = await requestHeaders()
  let res
  try {
    res = await fetch(ENDPOINT, { method: 'POST', headers, body: JSON.stringify(body) })
  } catch {
    throw networkError()
  }
  let data = null
  try { data = await res.json() } catch { /* handled below */ }
  return readPlan(res.status, data, ctx)
}

function networkError() {
  // No answer at all: the phone went offline, or put the app to sleep
  // mid-request. Tagged so the queue knows asking again is worth it.
  const err = new Error('Couldn’t reach the AI service. Check your connection, then tap Try again.')
  err.network = true
  return err
}

async function requestHeaders() {
  const headers = { 'Content-Type': 'application/json' }
  if (SUPABASE_KEY) { headers['apikey'] = SUPABASE_KEY; headers['Authorization'] = `Bearer ${await authToken()}` }
  return headers
}

// The assistant can only see 150 of your tasks, so which 150 matters. They
// used to go in database order, oldest first: with 271 tasks, this week's
// "Coffee at Bravo" was #232 and never sent, so "switch the Thursday coffee to
// Friday" had nothing to reschedule and added a second coffee instead. Send the
// ones a request is likely to be about: undone tasks from the last week on,
// soonest first; then everything else, most recent first.
export const MAX_ASSISTANT_TASKS = 300
export function pickAssistantTasks(tasks, today = todayStr(), max = MAX_ASSISTANT_TASKS) {
  const list = (tasks || []).filter(Boolean)
  if (list.length <= max) return list
  const [y, m, d] = String(today).split('-').map(Number)
  const weekAgo = new Date(Date.UTC(y, m - 1, d - 7)).toISOString().slice(0, 10)
  const key = t => `${t.date || ''} ${t.time || ''}`
  const upcoming = [], undated = [], rest = []
  for (const t of list) {
    if (!t.date) (t.done ? rest : undated).push(t)
    else if (!t.done && t.date >= weekAgo) upcoming.push(t)
    else rest.push(t)
  }
  upcoming.sort((a, b) => key(a).localeCompare(key(b)))
  rest.sort((a, b) => key(b).localeCompare(key(a)))
  return [...upcoming, ...undated, ...rest].slice(0, max)
}

const hhmm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

// What gets sent, plus what reading the answer needs to know about it.
function buildRequest(command, { categories = [], tasks = [], images = [], documents = [], today = null, askedAt = null } = {}) {
  // A queued request answers relative to the day it was asked, not the day it ran.
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(today || '')) ? today : todayStr()
  if (!ENDPOINT) throw new Error('The AI assistant needs your Supabase URL configured.')
  const photos = (images || [])
    .map(im => (typeof im === 'string' ? { data: im, mimeType: 'image/jpeg' } : { data: im?.data || '', mimeType: im?.mimeType || 'image/jpeg' }))
    .filter(im => im.data)
    .slice(0, MAX_ASSISTANT_IMAGES)
  const docs = (documents || [])
    .filter(d => d && (d.data || d.text))
    .map(d => (d.data ? { name: d.name || 'document', mimeType: d.mimeType, data: d.data } : { name: d.name || 'document', text: d.text }))
  if (!String(command || '').trim() && !photos.length && !docs.length) throw new Error('Type an instruction or add a photo or document first.')
  const body = {
    command,
    today: day,
    // The clock time it was asked, so "today" said at 1 AM can mean the day
    // that's just ending (the person hasn't slept yet).
    ...(Number.isFinite(askedAt) ? { nowTime: hhmm(askedAt) } : {}),
    categories: (categories || []).map(c => ({ id: c.id, label: c.label })),
    tasks: pickAssistantTasks(tasks, day),
    images: photos,
    ...(docs.length ? { documents: docs } : {}),
  }
  return { body, ctx: { command, day, photos: photos.length, docs: docs.length } }
}

// Turn the function's answer (status + JSON) into { summary, actions }, or throw.
export function readPlan(status, data, { command = '', day = todayStr(), photos = 0, docs = 0 } = {}) {
  if (status < 200 || status >= 300) {
    if (status === 404) throw new Error('The parse-event function isn’t deployed yet (see AI_SETUP.md).')
    // A photo the gateway rejected before the function saw it has no JSON body.
    if (status === 413 && !(data && data.error)) throw new Error(docs
      ? 'That file is too big to send — try a smaller copy, or just the schedule pages.'
      : 'That photo is too big — try a smaller one, or fewer at once.')
    throw new Error((data && data.error) || `AI service error (${status}).`)
  }
  if (!data) throw new Error('The AI service returned an unexpected response.')
  // A 200 with an error field + no actions = the model couldn't form a plan.
  const filled = fillMissedCards(Array.isArray(data.actions) ? data.actions : [], photos ? data.seen : [])
  if (!filled.actions.length && data.error) throw new Error(data.error)
  let actions = applyRepeatDefaults(markInboxAsks(keepAskedReminders(filled.actions, command), command, day))
  let summary = data.summary || ''
  if (filled.added) summary += ` (+${filled.added} more appointment${filled.added > 1 ? 's' : ''} found on the screenshots.)`
  if (photos || docs) actions = flagGuessedDates(mergeDuplicateItems(actions), { today: day, command })
  return { summary, actions }
}

// ── Send it and close the app ──────────────────────────────────
// A phone freezes a closed app, and a request still waiting on the AI dies
// with it. So the request goes to the function as a job — { jobId, job } in a
// single upload — and the function answers at once and does the reading on
// the server, whatever the phone does next. The answer waits in Supabase
// (assistant_jobs) until the app is open to collect it, and a push says it's
// ready.
//
// `job.id` is the id already given to this request, if any; `job.save(id)`
// remembers a new one before anything is sent, so a request picked up again
// after the app was closed collects its answer instead of being asked twice.
// Without the jobs table (supabase_assistant_jobs.sql not run yet) or with a
// function that predates jobs, it asks directly, as before.
const POLL_MS = 3000
const STALE_MS = 5 * 60_000
const sleep = ms => new Promise(r => setTimeout(r, ms))
const missingTable = e => !!e && (e.code === '42P01' || e.code === 'PGRST205' || /assistant_jobs/.test(String(e.message || '')))
const newJobId = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16) }))

export async function runAssistantJob(command, opts = {}, job = {}) {
  const { body, ctx } = buildRequest(command, opts)
  let supabase = null
  try { ({ supabase } = await import('./storage.js')) } catch {}
  if (!supabase) return runAssistant(command, opts)

  let id = job.id || null
  if (!id) { id = newJobId(); if (job.save) job.save(id) }

  // Returns 'ok', or 'direct' when this server can't take jobs.
  const send = async (payload) => {
    let res
    try { res = await fetch(ENDPOINT, { method: 'POST', headers: await requestHeaders(), body: JSON.stringify(payload) }) }
    catch { throw networkError() }
    const data = await res.json().catch(() => null)
    // An older parse-event reads { jobId } as an empty request (400).
    if (res.status === 400 && !(data && data.status)) return 'direct'
    if (data && data.status === 'unsupported') return 'direct'
    if (!res.ok && res.status !== 202) throw new Error((data && data.error) || `AI service error (${res.status}).`)
    return 'ok'
  }
  const drop = () => { supabase.from('assistant_jobs').delete().eq('id', id).then(() => {}, () => {}) }

  let sent = false, kicks = 0
  for (;;) {
    const { data: row, error } = await supabase.from('assistant_jobs')
      .select('status, result, http_status, started_at').eq('id', id).maybeSingle()
    if (error) {
      if (missingTable(error)) return runAssistant(command, opts)
      throw networkError()
    }
    if (!row) {
      // Never arrived (or answered so long ago it was cleared): send it now.
      if (sent) throw new Error('That request didn’t go through — tap Try again.')
      sent = true
      if (await send({ jobId: id, job: body, notify: job.notify || null }) === 'direct') return runAssistant(command, opts)
      continue
    }
    if (row.status === 'done' || row.status === 'error') {
      drop()
      return readPlan(row.http_status || (row.status === 'done' ? 200 : 500), row.result, ctx)
    }
    // Filed but never started, or started and went quiet: nudge it (the
    // function leaves one that's genuinely being read alone).
    const quiet = row.status === 'queued'
      || (row.started_at && Date.now() - new Date(row.started_at).getTime() > STALE_MS)
    if (quiet && kicks < 3) {
      kicks++
      if (await send({ jobId: id }) === 'direct') return runAssistant(command, opts)
    }
    await sleep(POLL_MS)
  }
}
