// src/lib/assistantDetails.js
// ─────────────────────────────────────────────────────────────
// Details are not subtasks.
//
// Given a seminar flyer, the assistant listed "In person: Phoenix – IERB
// Auditorium", "Virtual: Teams – https://…", "Presenter: James Han…" and
// "Host: Dr. Hirohito Kita" as SUBTASKS — four checkboxes for things nobody
// does. Where, how to join, who's speaking, IDs and passcodes belong in the
// task's notes. A subtask is a step you do and tick off.
//
// normalizeActions() moves detail lines out of subtasks:
//   • create      → appended to the task's description
//   • addSubtasks → an { kind: 'addDetails', taskId, details } action that
//                   adds them to the existing task's notes (the subtask
//                   action is dropped if nothing step-like is left)
//
// Pure: tested in tests/assistantDetails.test.mjs.
// ─────────────────────────────────────────────────────────────

const LABELS = [
  'in[- ]person', 'virtual', 'online', 'hybrid', 'location', 'where', 'room', 'venue', 'address', 'building', 'floor', 'desk',
  'zoom', 'teams', 'webex', 'google meet', 'meet', 'link', 'join', 'url', 'meeting id', 'meeting number', 'passcode', 'password', 'pin',
  'dial[- ]in', 'phone', 'call[- ]in', 'presenter', 'presented by', 'speaker', 'speakers', 'host', 'hosted by', 'organizer', 'organiser',
  'moderator', 'chair', 'contact', 'email', 'rsvp', 'parking', 'when', 'time', 'date', 'cost', 'price', 'dress code', 'note', 'notes',
]
const LABELED = new RegExp(`^\\s*(${LABELS.join('|')})\\b[^:]{0,30}:`, 'i')

export function isDetailLine(text) {
  const t = String(text || '').trim()
  if (!t) return false
  if (LABELED.test(t)) return true
  if (/https?:\/\/|www\.\S+/i.test(t)) return true
  if (/\b(meeting id|passcode|password)\b/i.test(t)) return true
  return false
}

// Require a real venue/join instruction, not a speaker's affiliation or a
// placeholder. Notes are the source of truth; this never turns on geofencing.
const VENUE_LINE = /^\s*(?:[-•]\s*)?(location|where|room|venue|address|building|in[- ]person|join(?: link)?|virtual|online|zoom|teams|google meet|webex|dial[- ]in|meeting (?:id|number))\s*:\s*(.+)$/i
const UNKNOWN_VENUE = /^(?:\(?\s*)?(?:tbd|tba|unknown|n\/a|none|not (?:provided|stated|listed|specified|known)|to be (?:announced|confirmed|determined)|see (?:the )?invite)\b/i
const JOIN_URL = /https:\/\/(?:[a-z0-9-]+\.)*(?:zoom\.us|zoomgov\.com|teams\.microsoft\.com|teams\.live\.com|meet\.google\.com|webex\.com)\//i
const MEETING_WORD = /\b(?:meetings?|seminars?|conferences?|webinars?|appointments?|lectures?|workshops?|study sections?|training sessions?|colloqui(?:um|a)|grand rounds)\b/i

const venueWords = text => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
function isNotAVenue(body, title) {
  const text = venueWords(body)
  const titleText = venueWords(title)
  const headline = text.replace(/\s+(?:(?:next|this)\s+(?:month|week)|(?:in\s+)?(?:january|february|march|april|may|june|july|august|september|october|november|december))$/, '')
  return (!!titleText && (text === titleText || headline === titleText)) ||
    /^(?:registration\b|register\b|sign up\b|rsvp\b|see (?:event|registration) page\b)/.test(text)
}

export function needsMeetingVenue(action, categories = []) {
  if (action?.kind !== 'create' || action.inbox) return false
  const title = String(action.title || '')
  const notes = String(action.description || '')
  const tagged = (action.categoryIds || []).some(id => MEETING_WORD.test(categories.find(c => c.id === id)?.label || ''))
  if (action.isMeeting !== true && !tagged && !MEETING_WORD.test(title)) return false
  return !notes.split(/\r?\n/).some(line => {
    const match = line.match(VENUE_LINE)
    if (!match) return JOIN_URL.test(line)
    const body = match[2].trim()
    return !!body && !isNotAVenue(body, title) && !UNKNOWN_VENUE.test(body) && !/^(?:virtual|online|in[- ]person|hybrid|zoom|teams|google meet|webex)[.!]?$/i.test(body)
  })
}

export function splitDetails(subtasks) {
  const steps = [], details = []
  for (const s of subtasks || []) (isDetailLine(s?.text) ? details : steps).push(s)
  return { steps, details: details.map(s => String(s.text).trim()) }
}

export function normalizeActions(actions) {
  const out = []
  for (const original of actions || []) {
    let a = original
    if (a?.kind === 'create' && a.description) {
      // An event headline or a registration CTA isn't a place or join method.
      const lines = String(a.description).split(/\r?\n/)
      const kept = lines.filter(line => {
        const match = line.match(VENUE_LINE)
        return !match || !isNotAVenue(match[2].trim(), a.title)
      })
      if (kept.length !== lines.length) a = { ...a, description: kept.join('\n').trim() }
    }
    if (!a || !Array.isArray(a.subtasks) || !a.subtasks.length) { out.push(a); continue }
    const { steps, details } = splitDetails(a.subtasks)
    if (!details.length) { out.push(a); continue }
    if (a.kind === 'create') {
      const genuine = details.filter(line => {
        const match = line.match(VENUE_LINE)
        return !match || !isNotAVenue(match[2].trim(), a.title)
      })
      out.push({ ...a, subtasks: steps, description: [a.description, ...genuine].filter(Boolean).join('\n') })
    } else if (a.kind === 'addSubtasks') {
      out.push({ kind: 'addDetails', taskId: a.taskId, details })
      if (steps.length) out.push({ ...a, subtasks: steps })
    } else out.push(a)
  }
  return out
}

export function normalizePlan(plan) {
  if (!plan || !Array.isArray(plan.actions)) return plan
  const actions = normalizeActions(plan.actions)
  return actions.length === plan.actions.length && actions.every((a, i) => a === plan.actions[i]) ? plan : { ...plan, actions }
}

// Where a task happens, read from its notes, for the top of the task sheet.
// Vivian (2026-12-14), at the door of a talk whose room sat on the fourth line
// of its notes: "Where tf am I supposed to go??". A "Location: …" line gives
// the place; a "Locations:" line with the rooms on the lines under it gives
// them joined. The first full video link (Zoom, Teams, Meet, Webex) is the
// way to join. Returns { place, join }, either one '' when the notes don't say.
const PLACE_LINE = /^\s*(?:[-•]\s*)?((?:[a-z]+\s+)?(?:locations?|where|room|venue|address|building))\s*:\s*(.*)$/i
const ANY_LABEL = /^\s*[A-Za-z][A-Za-z ./-]{0,30}:\s*/
export function venueFromNotes(notes, title = '') {
  const lines = String(notes || '').split(/\r?\n/)
  let place = ''
  for (let i = 0; i < lines.length && !place; i++) {
    const m = lines[i].match(PLACE_LINE)
    if (!m) continue
    let body = m[2].trim()
    if (!body) {
      const under = []
      for (let j = i + 1; j < lines.length; j++) {
        const l = lines[j].trim()
        if (!l || ANY_LABEL.test(l) || /^https?:\/\//i.test(l)) break
        under.push(l)
      }
      body = under.join(', ')
    }
    if (body && !UNKNOWN_VENUE.test(body) && !isNotAVenue(body, title)) place = body.slice(0, 160)
  }
  let join = ''
  for (const url of String(notes || '').match(/https:\/\/[^\s<>"')]+/g) || []) {
    if (JOIN_URL.test(url) && !/\.\.\./.test(url) && !/…/.test(url)) { join = url; break }
  }
  return { place, join }
}
