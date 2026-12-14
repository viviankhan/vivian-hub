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
  'moderator', 'chair', 'contact', 'email', 'registration', 'register', 'sign[- ]up', 'rsvp', 'parking', 'when', 'time', 'date', 'cost', 'price', 'dress code', 'note', 'notes',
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
  const { place, join, instructions } = venueFromNotes(notes, title)
  return !place && !join && !instructions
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
        return !match || !isNotAVenue(match[2].trim(), a.title) || !!venueFromNotes(line, a.title).registration
      })
      if (kept.length !== lines.length) a = { ...a, description: kept.join('\n').trim() }
    }
    if (!a || !Array.isArray(a.subtasks) || !a.subtasks.length) { out.push(a); continue }
    const { steps, details } = splitDetails(a.subtasks)
    if (!details.length) { out.push(a); continue }
    if (a.kind === 'create') {
      const genuine = details.filter(line => {
        const match = line.match(VENUE_LINE)
        return !match || !isNotAVenue(match[2].trim(), a.title) || !!venueFromNotes(line, a.title).registration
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

// One interpretation of event notes for both the import warning and task sheet.
const PLACE_LINE = /^\s*(?:[-•]\s*)?(?:(?:[a-z]+\s+)?(?:locations?|where|room|venue|address|building)|in[- ]person)\s*:\s*(.*)$/i
const ANY_LABEL = /^\s*(?:[-•]\s*)?([A-Za-z][A-Za-z ./-]{0,30}):\s*/
const REGISTRATION_LABEL = /^(?:registration|register|sign[- ]up|rsvp)(?: (?:url|link))?$/i
const ONLINE_LABEL = /^(?:virtual|online|join|zoom|teams|google meet|webex|meet|dial[- ]in|meeting (?:id|number))(?: (?:url|link))?$/i
const GENERIC_LABEL = /^(?:url|link)$/i
const PLACEHOLDER = /^(?:(?:virtual|online|in[- ]person|hybrid|zoom|teams|google meet|webex)(?:\s+(?:only|event|meeting))?)[.!]?$/i
const REGISTRATION_PATH = /(?:^|\/)(?:register|registration|sign[-_]?up|rsvp)(?:\/|$|\.)/i
const hasHost = (host, domain) => host === domain || host.endsWith('.' + domain)

function linkType(url) {
  if (/[\u2026]|\.\.\./.test(url)) return ''
  try {
    const { hostname, pathname, protocol, username, password } = new URL(url)
    if (protocol !== 'https:' || username || password) return ''
    if (REGISTRATION_PATH.test(decodeURIComponent(pathname))) return 'registration'
    if (hasHost(hostname, 'zoom.us') || hasHost(hostname, 'zoomgov.com'))
      return /^\/(?:j\/\d+|s\/\d+|my\/[a-z0-9._-]+|wc\/(?:join\/)?\d+(?:\/join)?|(?:w|webinar\/join)\/\S+)(?:\/|$)/i.test(pathname) ? 'join' : 'other'
    if (hostname === 'teams.microsoft.com' || hostname === 'teams.live.com')
      return /^\/(?:l\/meetup-join\/|meet\/)[^/]+/i.test(pathname) ? 'join' : 'other'
    if (hostname === 'meet.google.com')
      return /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?$/i.test(pathname) ? 'join' : 'other'
    if (hasHost(hostname, 'webex.com'))
      return /^\/(?:meet|join|j)\/[^/]+/i.test(pathname) || (pathname === '/webappng/sites/' && /[?&]MTID=/i.test(url)) || /\/j\.php\?MTID=/i.test(url) ? 'join' : 'other'
    return 'other'
  } catch { return '' }
}

export function venueFromNotes(notes, title = '') {
  const lines = String(notes || '').split(/\r?\n/)
  let place = '', join = '', registration = '', instructions = ''
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const pm = line.match(PLACE_LINE)
    if (pm && !place) {
      let body = pm[1].trim()
      if (!body) {
        const under = []
        for (let j = i + 1; j < lines.length; j++) {
          const l = lines[j].trim().replace(/^[-•]\s*/, '')
          if (!l || ANY_LABEL.test(l) || /https?:\/\//i.test(l) || UNKNOWN_VENUE.test(l) || PLACEHOLDER.test(l) || isNotAVenue(l, title)) break
          under.push(l)
        }
        body = under.join(', ')
      }
      if (body && !UNKNOWN_VENUE.test(body) && !PLACEHOLDER.test(body) && !isNotAVenue(body, title) && !/https?:\/\/|www\./i.test(body)) place = body.slice(0, 160)
    }
    const lm = line.match(ANY_LABEL)
    const label = (lm?.[1] || '').trim()
    const body = lm ? line.slice(lm[0].length) : line.trim()
    const explicitRegistration = REGISTRATION_LABEL.test(label) || /^(?:register|rsvp|sign up)\s+(?:at|here|via)\b/i.test(body)
    for (const matched of body.match(/https:\/\/[^\s<>"')\];]+/gi) || []) {
      if (/\.\.\.|…/.test(matched)) continue
      const url = matched.replace(/[.,]+$/, '')
      const type = linkType(url)
      if (!type) continue
      if (!registration && (explicitRegistration || (type === 'registration' && (!label || pm || ONLINE_LABEL.test(label) || GENERIC_LABEL.test(label))))) registration = url
      if (!join && !explicitRegistration && type === 'join' && (!label || ONLINE_LABEL.test(label) || GENERIC_LABEL.test(label))) join = url
    }
    // Some organizers supply a platform and a meeting ID, or a dial-in number, but no URL.
    if (!instructions && ONLINE_LABEL.test(label) && !explicitRegistration && !/https?:\/\//i.test(body)) {
      const id = /^(?:\d[ -]*){4,}(?:\s*[;#].*)?$/
      const platformAndId = /^(?:teams|zoom|webex|google meet)\s*[-–/:]\s*(?:meeting (?:id|number)\s*:\s*)?(?:\d[ -]*){4,}(?:\s*;.*)?$/i
      if ((/^(?:dial[- ]in)$/i.test(label) && /^\+?[\d(). -]{7,}(?:\s*[;#].*)?$/.test(body) && /\d/.test(body)) ||
          (/^(?:zoom|teams|webex|meeting (?:id|number))$/i.test(label) && id.test(body)) ||
          platformAndId.test(body)) instructions = (label + ': ' + body).slice(0, 160)
    }
  }
  return { place, join, registration, instructions }
}
