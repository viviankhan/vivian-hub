// supabase/functions/parse-event/index.ts
// ─────────────────────────────────────────────────────────────
// The planner's AI assistant. The app posts a natural-language command and/or
// photos (a screenshot of an email, a syllabus page, a flyer, a handwritten
// list) and/or documents (a syllabus or event agenda as a PDF or Word file)
// plus a snapshot of the user's current tasks; this asks an open AI model to
// return a PLAN of actions (create a task, add/check subtasks on an existing
// one, mark a task done, reschedule). The app shows the plan for confirmation,
// then applies it. The plan itself never touches your tasks; the only writes
// are to `assistant_jobs`, for requests sent to be read in the background.
//
// The same call reads pictures: they ride along next to the prompt. Either a
// command or at least one photo is required; with a photo alone, the
// instruction is simply "schedule what this describes". A PDF or Word file
// arrives as text the app already pulled out of it on the phone.
//
// Needs the ai_door table (below), then:
//     supabase functions deploy parse-event
//
// Runs on Supabase Edge Functions (Deno). verify_jwt is off (see config.toml)
// so the browser's CORS preflight isn't rejected before the function runs.
// ─────────────────────────────────────────────────────────────

import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const ANON = Deno.env.get('SUPABASE_ANON_KEY') || ''

// Photo limits. The app downscales to a ~2000px JPEG (a few hundred KB of
// base64 each). Ten covers someone scrolling a long appointment list and
// screenshotting as they go; the byte cap keeps a full-res upload from
// stalling the request.
// A scanned PDF's pages come as pictures too, up to twenty more.
const MAX_IMAGES = 30
const MAX_IMAGE_BYTES = 12_000_000
const MONTHS = [
  ['jan'], ['feb'], ['mar'], ['apr'], ['may'], ['jun'], ['jul'], ['aug'], ['sep'], ['oct'], ['nov'], ['dec'],
]
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
// Documents: up to three, as text.
const MAX_DOCS = 3
const MAX_DOC_TEXT = 200_000

// ── The AI: Gemma 4, an open model, run by Cloudflare (Workers AI) ──
// Chosen because Cloudflare says it doesn't train on what is sent:
// https://developers.cloudflare.com/workers-ai/platform/data-usage/
// Free up to a daily allowance, then it stops. Nothing falls back to a service
// that trains on what it's sent. It is reached through a small private Worker
// (cloudflare/bloom-ai.js); its address and key sit in the ai_door table, which
// only these functions can read (supabase_ai_door.sql).
// The same block is in parse-event, parse-receipt and parse-meal.
let door: { url: string; key: string } | null = null
async function aiDoor() {
  if (door || !SERVICE_KEY) return door
  const headers: Record<string, string> = { apikey: SERVICE_KEY }
  if (SERVICE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SERVICE_KEY}`
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/ai_door?select=url,key`, { headers })
    const row = r.ok ? (await r.json())?.[0] : null
    if (row?.key && /^https:/.test(row?.url || '')) door = { url: row.url, key: row.key }
  } catch { /* not reachable just now: asked again next time */ }
  return door
}
type Picture = { data: string; mimeType: string }
// → what it said, whether it was cut short, and a status: 504 too slow, 0 no answer.
async function askAi(prompt: string, pictures: Picture[], { temperature = 0.1, maxTokens = 2000, ms = 60_000 } = {}): Promise<{ text: string; cut: boolean; status: number }> {
  try {
    const at = await aiDoor()
    if (!at) return { text: '', cut: false, status: 0 }
    const r = await fetch(at.url, {
      method: 'POST', signal: AbortSignal.timeout(ms), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${at.key}` },
      body: JSON.stringify({
        temperature, max_completion_tokens: maxTokens,
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, ...pictures.map(p => ({ type: 'image_url', image_url: { url: `data:${p.mimeType};base64,${p.data}` } }))] }],
        chat_template_kwargs: { enable_thinking: false }, response_format: { type: 'json_object' },
      }),
    })
    // Only the number is logged, never what was sent or said.
    if (!r.ok) { console.error('[ai] status', r.status); return { text: '', cut: false, status: r.status } }
    const c = (await r.json())?.choices?.[0]
    return { text: typeof c?.message?.content === 'string' ? c.message.content : '', cut: c?.finish_reason === 'length', status: 200 }
  } catch (e) {
    const slow = /Timeout|Abort/.test((e as Error)?.name || '')
    console.error('[ai]', slow ? 'too slow' : 'unreachable')
    return { text: '', cut: false, status: slow ? 504 : 0 }
  }
}

type Task = { id: string; title: string; date?: string; time?: string; done?: boolean; subtasks?: { text: string; done: boolean }[]; categoryIds?: string[]; durationMins?: number; fixed?: boolean; note?: string; repeats?: boolean }

// The platform ends a request at 150s with a bare error that has no CORS
// headers — the app can't read it and just sees "couldn't reach". So the AI gets
// a time limit well inside that, and a slow one ends in an answer it can show.
const AI_MS = 110_000

// The words people use for a day, and the date each means when `now` is today.
// "Friday" is the first one after today; "next Friday" is the one in the
// Monday-to-Sunday week after this one. The model gets some of these wrong.
const DAY_WORDS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const addDays = (day: string, n: number) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const weekday = (day: string) => new Date(day + 'T12:00:00Z').getUTCDay()
function daysSaid(now: string): Record<string, string> {
  const out: Record<string, string> = { today: now, tomorrow: addDays(now, 1), yesterday: addDays(now, -1) }
  for (let n = 1; n <= 7; n++) out[DAY_WORDS[weekday(addDays(now, n))]] = addDays(now, n)
  const monday = addDays(now, 7 - ((weekday(now) + 6) % 7))
  for (let n = 0; n < 7; n++) out['next ' + DAY_WORDS[weekday(addDays(monday, n))]] = addDays(monday, n)
  return out
}
// "on Fri at noon" → "friday"; "" for anything with a date in it, or not plain.
function plainDay(words: string): string {
  const w = String(words || '').toLowerCase().replace(/\b(at|by|from)? ?\d{1,2}(:\d\d)? ?(am|pm|o.?clock)\b/g, ' ').replace(/\bat \d{1,2}(:\d\d)?\b/g, ' ')
  if (/\d/.test(w)) return ''
  const day = w.replace(/\btonight\b/g, 'today').replace(/\b(tmrw|tmr)\b/g, 'tomorrow').replace(/[^a-z ]/g, ' ')
    .replace(/\b(on|by|at|this|coming|the|due|from|until|till|to|through|morning|afternoon|evening|night|noon|midnight|early|late|first thing)\b/g, ' ').trim().replace(/\s+/g, ' ')
    .replace(/\b(sun|mon|tue|tues|wed|weds|thu|thur|thurs|fri|sat)\b/g, a => DAY_WORDS.find(d => d.startsWith(a.slice(0, 3))) || a)
  return /^(today|tomorrow|yesterday|(next )?(sun|mon|tues|wednes|thurs|fri|satur)day)$/.test(day) ? day : ''
}

// The date typed words give: worked out when they're plain ("friday", "in three
// days"). Otherwise the AI's own date, moved to the nearest day of the weekday
// it was named with ("in two weeks on wednesday"). '' leaves it as it is.
const COUNTS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
function typedDay(words: string, said: Record<string, string>, guess: string): string {
  const plain = said[plainDay(words)]
  if (plain) return plain
  const w = words.toLowerCase(), ahead = w.match(/^in (an?|\w+) (day|week)s?( time)?$/)
  const n = !ahead ? 0 : /^an?$/.test(ahead[1]) ? 1 : COUNTS.indexOf(ahead[1]) > 0 ? COUNTS.indexOf(ahead[1]) : Number(ahead[1]) || 0
  if (n > 0 && n < 100) return addDays(said.today, n * (ahead![2] === 'week' ? 7 : 1))
  const named = DAY_WORDS.filter(d => new RegExp(`\\b${d}\\b`).test(w))
  if (named.length !== 1 || /\d/.test(w) || !guess) return ''
  return [0, -1, 1, -2, 2, -3, 3].map(k => addDays(guess, k)).find(d => DAY_WORDS[weekday(d)] === named[0]) || ''
}

// A long file is read a few pages at a time. This reads one part and copies out
// what a planner needs, so the plan is then made from all of those notes at once.
async function readPart(which: string, command: string, doc: { name: string; text: string } | undefined, images: Picture[]): Promise<Response> {
  const prompt = `This is ${which} of a longer file${doc ? ` called "${doc.name}"` : ''}. Someone else will plan from your notes and will never see the file, so copy out everything here that belongs on a planner:
- every item with a date, a weekday, a week number or a deadline: what it is, its exact date and time, place or link, how long, weight or points, and what to bring or hand in
- what the whole file is about, when it says: the course or event name and code, the year or term, first and last day, and the days, time and room it regularly meets
- holidays and days with no class
${command ? `- anything else the person needs for what they asked: "${command.slice(0, 2000)}"\n` : ''}Copy dates, times, names, buildings and rooms letter by letter, exactly as printed, even when a more common name looks close. Never add a date, time or year that isn't printed. In a table, keep each row's cells together in one note. Leave out everything else. Nothing for a planner here means an empty list.
${images.length ? 'The pictures are the pages in order, named below. The two halves of a page overlap a little: note a line once.\n' : ''}${doc ? `<<<\n${doc.text}\n>>>\n` : ''}Respond with ONLY this JSON: {"notes": ["p. 12: Quiz 1, Wed Jan 20", ...]}, each starting with its page when you know it.`
  const { text, cut, status } = await askAi(prompt, images, { temperature: 0.1, maxTokens: 6000, ms: AI_MS })
  if (status === 429) return json({ error: 'Today’s free AI allowance is used up, or it’s busy. Try again in a minute; the allowance is back at midnight UTC.' }, 503)
  if (status !== 200 || !text) return json({ error: 'Part of that file couldn’t be read just now. Tap Try again; it carries on from where it stopped.' }, 502)
  let notes: string[] | null = null
  try { notes = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')).notes } catch {
    // Cut short: keep the notes that are whole.
    if (cut) notes = [...text.slice(text.indexOf('[')).matchAll(/"((?:[^"\\]|\\.)*)"\s*,/g)].map(m => m[1])
  }
  if (!Array.isArray(notes)) return json({ error: 'Part of that file couldn’t be read just now. Tap Try again; it carries on from where it stopped.' }, 502)
  return json({ notes: notes.map(n => String(n).trim().slice(0, 600)).filter(Boolean).slice(0, 200) })
}

// Reads one request and answers with the plan. Called directly for the app's
// direct request, and from a background job (see runJob below).
async function plan(req: Request): Promise<Response> {
 try {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  if (!(await aiDoor())) return json({ error: 'The assistant isn’t switched on yet.' }, 503)

  // verify_jwt is off (for the CORS preflight), and every call spends the
  // free allowance, so only a signed-in Bloom user may make one.
  const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON, Authorization: req.headers.get('authorization') || '' } })
  if (!who.ok) return json({ error: 'Sign in first.' }, 401)
  const caller = await who.json().catch(() => null)
  let body: {
    read?: string
    command?: string; text?: string; today?: string; nowTime?: string
    categories?: { id: string; label: string }[]; tasks?: Task[]
    images?: (string | { data?: string; mimeType?: string })[]
    documents?: { name?: string; mimeType?: string; data?: string; text?: string }[]
  }
  try { body = await req.json() } catch { return json({ error: 'Bad JSON body' }, 400) }
  // Part of a long file counts apart from requests: one file can be twenty parts.
  if (!(await underQuota(caller?.id, body.read ? 'assistant_parts' : 'assistant', body.read ? dailyLimit('AI_DAILY_PARTS', 120) : dailyLimit('AI_DAILY_ASSISTANT', 30)))) return quotaError('the assistant')

  // `command` is the field; `text` is accepted for backward-compat.
  const command = (body.command || body.text || '').trim()
  if (command.length > 12000) return json({ error: 'That’s a lot of text — trim it down a bit.' }, 400)

  // Photos of a task: base64 bytes, either bare or as { data, mimeType }. The
  // app downscales before sending, so anything huge here is a mistake — reject
  // it with a readable message rather than letting it time out.
  const images = (Array.isArray(body.images) ? body.images : [])
    .slice(0, MAX_IMAGES)
    .map(im => (typeof im === 'string' ? { data: im, mimeType: '' } : { data: String(im?.data || ''), mimeType: String(im?.mimeType || '') }))
    .map(im => ({
      // Tolerate a full data: URL — strip the prefix so we always send raw base64.
      data: im.data.replace(/^data:[^,]*,/, '').trim(),
      mimeType: ALLOWED_IMAGE_TYPES.includes(im.mimeType) ? im.mimeType : 'image/jpeg',
    }))
    .filter(im => im.data)

  // Documents, as text the app pulled out. A PDF still sent as a file is from an
  // older copy of Bloom, open since before that.
  const sent = Array.isArray(body.documents) ? body.documents.slice(0, MAX_DOCS) : []
  if (sent.some(d => d?.data && !String(d?.text || '').trim())) return json({ error: 'Close Bloom and open it again, then add that PDF once more.' }, 400)
  const docs = sent
    .map(d => ({ name: String(d?.name || 'document').replace(/[\r\n"]/g, ' ').slice(0, 120), text: typeof d?.text === 'string' ? d.text : '' }))
    .filter(d => d.text.trim())
  const textDocs = docs
  const docText = textDocs.reduce((n, d) => n + d.text.length, 0)
  if (docText > MAX_DOC_TEXT) return json({ error: 'Those documents are too long — try one at a time, or just the schedule pages.' }, 413)

  if (!command && !images.length && !docs.length) return json({ error: 'Nothing to do — type an instruction, paste an event, or add a photo or document.' }, 400)
  const imageBytes = images.reduce((n, im) => n + im.data.length, 0)
  if (imageBytes > MAX_IMAGE_BYTES) return json({ error: 'Those photos are too large — try fewer, or smaller ones.' }, 413)

  if (body.read) return await readPart(String(body.read).slice(0, 80), command, docs[0], images)

  const today = (body.today || new Date().toISOString().slice(0, 10)).slice(0, 10)
  // The clock time it was asked. Between midnight and 5 AM people still mean
  // the day that's ending by "today" — "the flow machine was booked today"
  // said at 12:40 AM Wednesday is about Tuesday.
  const nowTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(body.nowTime || '')) ? String(body.nowTime) : ''
  const lateNight = !!nowTime && Number(nowTime.slice(0, 2)) < 5
  const yesterday = (() => { const d = new Date(today + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10) })()
  // What each word for a day means right now. The model is told, and what it
  // answers is checked against the same thing below.
  const said = daysSaid(lateNight ? yesterday : today)
  // What the user is called, and their pronouns, when they have filled them in.
  const plain = (v: unknown, n: number) => String(v ?? '').replace(/[\s"{}<>`]+/g, ' ').trim().slice(0, n)
  const nick = plain(body.you?.nick, 24), pronouns = plain(body.you?.pronouns, 30)
  const cats = Array.isArray(body.categories) ? body.categories.slice(0, 40) : []
  const tasks = Array.isArray(body.tasks) ? body.tasks.slice(0, 300) : []

  const catLabel = new Map(cats.map(c => [c.id, c.label]))
  const catList = cats.length ? cats.map(c => `- id "${c.id}": ${c.label}`).join('\n') : '(none)'
  const taskList = tasks.length
    ? tasks.map(t => {
        const subs = (t.subtasks || []).map(s => `${s.done ? '[x]' : '[ ]'} ${s.text}`).join('; ')
        // The weekday is spelled out so "the Thursday coffee" matches without date math.
        const wd = /^\d{4}-\d{2}-\d{2}$/.test(t.date || '') ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(t.date + 'T12:00:00Z').getUTCDay()] + ' ' : ''
        // Category, length and note let "my experiments" or "anything on the
        // flow" find tasks whose titles don't say so.
        const catNames = (Array.isArray(t.categoryIds) ? t.categoryIds : []).map(id => catLabel.get(id)).filter(Boolean)
        const mins = Number.isFinite(t.durationMins) && (t.durationMins as number) > 0 ? ` ${t.durationMins}min` : ''
        const note = typeof t.note === 'string' && t.note.trim() ? ` — note: ${t.note.trim().replace(/\s+/g, ' ').slice(0, 160)}` : ''
        return `- id "${t.id}": "${t.title}"${t.date ? ` (${wd}${t.date}${t.time ? ' ' + t.time : ''}${mins})` : ''}${catNames.length ? ` [${catNames.join(', ')}]` : ''}${t.fixed ? ' [fixed]' : ''}${t.repeats ? ' [one day of a repeating task]' : ''}${t.done ? ' [DONE]' : ''}${subs ? ` — subtasks: ${subs}` : ''}${note}`
      }).join('\n')
    : '(the user has no existing tasks)'

  // Reading a photo needs its own rules — what to name the thing, which of the
  // times printed on it to believe, and what belongs in the description. Only
  // added when a photo is actually attached, so text-only commands are unchanged.
  const photoNote = images.length ? `
ATTACHED PHOTO${images.length > 1 ? `S (${images.length})` : ''}: the user photographed or screenshotted something they need on their planner — an email or message about a meeting, a syllabus or assignment sheet, a flyer, a poster, a whiteboard, a paper schedule, a handwritten list. Read ${images.length > 1 ? 'them' : 'it'} and schedule what ${images.length > 1 ? 'they describe' : 'it describes'}:
${images.length > 1 ? `- The ${images.length} photos were sent TOGETHER because they belong together — read them as ONE set before planning anything (a flyer and its agenda, an invitation and a schedule, two pages of one email, a screenshot and its follow-up). A date, event name, place, or year shown on one photo applies to the items on the others. An agenda or list of times with no date of its own takes its date from the photo that has one.
- Don't produce duplicates: when two photos show the same event, make one action that combines what each adds.
` : ''}- Title it after the thing itself ("Immunology WIP Seminar", "BIO 210 midterm") — not after the app, the sender, or the subject line's boilerplate. If the image names a specific talk, class, or appointment, that name is the title.
- Copy the names of people, buildings and rooms letter by letter, exactly as printed, even when a more common name looks close to it.
- Use the date and time printed in the image${images.length > 1 ? 's' : ''}. Look through ${images.length > 1 ? 'every photo' : 'the whole image'} for the date before deciding there isn't one. A weekday paired with a date ("Next Wednesday (9/9)") means that calendar date — trust the number over the weekday word.
- "Tomorrow", "tonight", "today" or a bare weekday INSIDE a photographed message counts from the day that message was SENT, not from now. Find when it was sent: a "Today 8:37 PM" / "Yesterday" divider, the time beside the message, an email's date line, or the phone's clock in the status bar. A screenshot's "Today" is the day it was taken; if the status-bar clock reads later in the day than it is now${nowTime ? ` (${nowTime})` : ''}, it was taken on an earlier day, most likely yesterday. Coffee "tomorrow" in a message sent yesterday is TODAY. Put the day the message was sent in "sentOn" (YYYY-MM-DD) on that create or event, or "" if you can't tell. With no sign it was sent earlier, resolve against today's date.
- A reply that sets a time for its own meeting with a named person is its own appointment, even inside a thread about another event: "Baustin is coming!" → "when? we can chat about the project" → "3:30-4pm!" is a create titled after that chat (with Baustin, 15:30, 30 min) besides the happy hour itself. Take its date from the same messages. When only a month/day is shown, choose the year that puts it nearest today, upcoming if the wording points forward.
- NEVER fill in today's date as a fallback. Use today's date (${today}) only when the image or instruction actually says "today"/"tonight" or shows that date. If no date appears anywhere (and the instruction doesn't give one), leave "date" as "" — the user will pick it.
- If two time zones are given for the same moment, use the FIRST one listed unless the user says which is theirs.
- Put everything a person needs on the day into "description": room and building, addresses, joining links, meeting IDs and passcodes, dial-ins, the presenter and their topic, what to bring, costs. Copy links, IDs, and codes EXACTLY, character for character — never shorten or tidy them.
- Every create says whether it is fixed. fixed:true for anything at a set time the user cannot move alone: classes, lectures, seminars, meetings, appointments, shifts, interviews, exams, reservations, flights, events other people attend, hard deadlines. fixed:false for what they could do whenever: chores, errands, study, workouts, personal reminders. Bloom moves non-fixed tasks when the day runs late and leaves fixed ones where they are.
- A single-day meeting, class, or appointment is a create with its time and durationMins (default 60 minutes for a seminar or meeting when no end is shown). Use event only for something covering more than one day.
- Several separate items in one image (a list of assignments, a week of classes, a page of due dates) means one action for each. If the user names an existing task the items belong to, use addSubtasks on that task instead.
- Ignore phone status bars, app chrome, toolbars, buttons, and navigation — they are not the task.
- A text or email that MOVES, cancels, or changes a plan the user already has ("something came up tomorrow, could we do Friday at 10 instead?", "pushing our call to 3") is about an EXISTING task, not a new one. Find it in THE USER'S CURRENT TASKS — by the person it's with first, then the day and time it was on — and reschedule it to the new date and time both sides settled on (the last agreed time in the thread wins). Never also create a copy at the new time.
- APPOINTMENT LISTS (a patient portal like MyChart or the Mayo Clinic app, a booking app, a list of upcoming visits): every appointment card is its own create action — never merge two cards, and never stop after the first few.
  - People scroll and screenshot as they go, so the screenshots OVERLAP: the same card appears on two or three of them, often cut off at the top or bottom, or blurred behind a floating header or tab bar. Make exactly ONE action per distinct appointment. The same date AND the same time is the same appointment, wherever it appears; combine what each copy shows.
  - Two cards on the same day at DIFFERENT times are two different appointments — keep both, even when their titles match. Example: "Wed, Oct 7 · Arrive by 1:45 PM · OBG Procedure" and "Wed, Oct 7 · Arrive by 2:15 PM · OBG Procedure" are TWO actions.
  - Before planning, fill "seen": go through every photo, top to bottom, and list every appointment card whose date and time you can read — {"date":"YYYY-MM-DD","time":"HH:MM","title":"what the card calls it"}. Repeats across overlapping photos are fine there. Then make one action for each distinct date + time in "seen".
  - A partly hidden card still counts when its date and time can be read; skip it only if its date or time can't be read on any screenshot.
  - "Arrive by", "Check in by", or "Arrival time" is when the user must be there: that is the task's time. Ignore countdowns like "PreCheck-In available in 28 days" when choosing the date.
  - Title it after the visit itself plus who or what it's with: "Ultrasound Pelvis Exam", "OB/GYN consult with Megan Weinhold, APRN", "Rheumatology consultation", "Video visit with Dr. Jissy Cyriac". Use the department when no provider is named.
  - description: department, building, floor, and desk exactly as written; the provider; whether it's a video visit; the PreCheck-In status. durationMins 60 unless a length is shown.
- A time-zone label printed beside a time (CST, CDT, EST, PT…) is just the clock reading — use the time exactly as printed and don't convert it.
${command ? "- The user's instruction below says what to do with the photo; where they disagree, the instruction wins." : '- The user sent the photo with no instruction: just schedule what it describes.'}
` : ''

  // Reading a document — a syllabus or an event agenda, usually — has rules of
  // its own: what counts as an item, how to title it, which year a bare
  // "Sep 15" means, and how to handle a class that meets every week.
  const docNames = docs.map(d => `"${d.name}"`).join(', ')
  const docNote = docs.length ? `
ATTACHED DOCUMENT${docs.length > 1 ? `S (${docs.length})` : ''}: ${docNames}. Usually a course syllabus or an event agenda/program; sometimes a schedule, itinerary, or assignment sheet. Read ${docs.length > 1 ? 'them' : 'it'} in full — tables included — and plan what belongs on the user's planner:
- SYLLABUS: make one create for each dated deliverable or assessment — assignments, problem sets, papers, projects, presentations, quizzes, labs due, midterms, finals, and any reading the syllabus says is DUE on a date. Title each with the course code or short name first ("BIO 210 — Quiz 1", "ENG 101 — Essay 2 draft due"). Put what it covers, its weight or points, and submission details in "description". Due-by times ("11:59 PM") go in "time" with durationMins 0. Exams take their stated time and length.
- Don't turn every lecture topic or weekly reading into a task — only things that are due or happen on a date. A regular class meeting ("Mon & Wed 10:00–11:15", a weekly lab or discussion section) is ONE create with a weekly "repeat" (those weekdays), its time and durationMins, date = the first meeting on or after the term start (or today, whichever is later), and repeat.endDate = the last day of classes when the syllabus gives it. Room and building go in its description. Office hours are not tasks unless the user asks.
- Holidays and no-class days are not tasks; skip them. A reading week or break that spans days is not a task either.
- A schedule given by week ("Week 3: Quiz 1") takes its date from the term's start date and the weekday the course meets, when the document gives them. When it can't be worked out, leave "date" as "" — never guess.
- A date with no year takes the academic year the document names (a Fall term's Sep–Dec dates are that year; a Spring term's Jan–May dates are the year that spring falls in), else the year that puts it nearest today.
- AGENDA or PROGRAM for an event: one create per session, talk, or activity the user would attend, with its own start time and durationMins (the gap to the next item when no end is given; skip breaks, coffee, and "lunch on your own" unless the user asks for them). Title it with the session's name; speaker, room, and track go in "description". Every session takes the event's date (each day's sessions take that day's date for a multi-day event). For a multi-day conference, also add one event for the whole span.
- If the user names an existing task the items belong to, use addSubtasks on that task instead of separate creates.
- On each create, "dateFrom" quotes the words in the document that gave the date ("Oct 20", "Week 8 Wednesday", "Day 2").
${command ? "- The user's instruction below says what to do with the document; where they disagree, the instruction wins (e.g. \"just the exams\")." : '- The user sent the document with no instruction: schedule what it describes, following the rules above.'}
` : ''
  const docTextBlock = textDocs.length ? '\n' + textDocs.map(d =>
    `DOCUMENT "${d.name}" (text extracted from the file; table rows read as cells separated by " | "):\n<<<\n${d.text}\n>>>`).join('\n\n') + '\n' : ''
  const attached = [images.length ? 'attached photo' + (images.length > 1 ? 's' : '') : '', docs.length ? 'attached document' + (docs.length > 1 ? 's' : '') : '']
    .filter(Boolean).join(' and ')
  const fallbackCommand = docs.length && !images.length ? 'Schedule what the attached document describes.'
    : docs.length ? 'Schedule what the attached document and photos describe.'
    : 'Schedule what the attached photo shows.'

  const prompt =
`You are the assistant for a personal planner. Turn the user's instruction${attached ? ' and ' + attached : ''} into a PLAN of concrete actions the app will carry out after they confirm.

Today is ${today} (the user's local date)${nowTime ? `, and it is ${nowTime} there` : ''}. Resolve relative dates against it.
Days, already worked out: ${Object.entries(said).map(([w, d]) => `${w} = ${d}`).join('; ')}.${lateNight ? `
It is the middle of the night, so the user has very likely not slept yet and is still living ${yesterday}: when they say "today" or "tonight" they mean ${yesterday}, "tomorrow" means ${today}, and "yesterday" means the day before ${yesterday}. A weekday name still means that weekday's date. ` : ''}
${photoNote}${docNote}${docTextBlock}
CATEGORIES (use ids only where a category applies):
${catList}

THE USER'S CURRENT TASKS (only reference these ids; NEVER invent an id):
${taskList}

Respond with ONLY a JSON object (no prose, no markdown, no code fences) of this exact shape:
{"summary": "one sentence", ${images.length ? '"seen": [ ...every appointment card read off the photos, if they show a list of appointments, else [] ... ], ' : ''}"actions": [ ...action objects... ]}

Each action object is one of these shapes. COPY the shape and fill in EVERY field that applies — never leave out the dates on a create or event:
- create — a new single-day TASK (something to do on one day):
  {"kind":"create","title":"Dentist","date":"2026-08-25","dateFrom":"Tues Aug 25","time":"15:00","durationMins":60,"categoryIds":[],"description":"Bring insurance card","icon":"tooth","subtasks":[{"text":"call to confirm","done":false}],"reminders":[]}
- event — a multi-day calendar EVENT spanning a range of days (a trip, a vacation, someone away/out, a conference — anything covering more than one day or phrased as an absence/trip/period). date is the START day, endDate the END day:
  {"kind":"event","title":"Danya trip to Mexico","date":"2026-08-14","dateFrom":"14–18th","endDate":"2026-08-18","endFrom":"18th","allDay":true}
- create in the INBOX — a task with no day yet, waiting until the user gives it one. inbox:true, date "", time "", and keep its length:
  {"kind":"create","title":"Refill LN2","inbox":true,"date":"","dateFrom":"","time":"","durationMins":20,"categoryIds":[],"description":"","icon":"flask","subtasks":[],"reminders":[]}
- create that REPEATS — add a "repeat" object. Birthdays and anniversaries are ALWAYS yearly; "every Monday and Wednesday" is weekly with those days; "every day"/"daily" is daily; "on the 1st of every month" is monthly; "every other week" is interval 2. date is the FIRST occurrence on or after today (for a birthday, its next date). endDate only when an end is stated:
  {"kind":"create","title":"Mom's birthday","date":"2027-03-14","dateFrom":"March 14","time":"","durationMins":0,"categoryIds":[],"description":"","subtasks":[],"reminders":[],"repeat":{"freq":"yearly","interval":1,"days":[],"endDate":""}}
  {"kind":"create","title":"Gym","date":"2026-08-24","dateFrom":"Mondays","time":"07:00","durationMins":60,"categoryIds":[],"description":"","subtasks":[],"reminders":[],"repeat":{"freq":"weekly","interval":1,"days":["monday","thursday"],"endDate":""}}
- repeat — make an EXISTING one-off task recur (use a taskId from the list above):
  {"kind":"repeat","taskId":"<existing id>","repeat":{"freq":"yearly","interval":1,"days":[],"endDate":""}}
- addSubtasks — add subtasks to an EXISTING task (use a taskId from the list above):
  {"kind":"addSubtasks","taskId":"<existing id>","subtasks":[{"text":"read chapter 4","done":true}]}
- addDetails — add details to an EXISTING task's notes (where, how to join, who's presenting/hosting, IDs, passcodes, contact):
  {"kind":"addDetails","taskId":"<existing id>","details":["In person: IERB Auditorium","Teams: https://…; Meeting ID 223 086; Passcode 5Jv9","Presenter: James Han, Ph.D.","Host: Dr. Kita"]}
- setDone — mark an existing task complete/incomplete:
  {"kind":"setDone","taskId":"<existing id>","done":true}
- reschedule — change an existing task's date/time:
  {"kind":"reschedule","taskId":"<existing id>","date":"2026-08-26","dateFrom":"Wednesday","time":"09:00","durationMins":30}
- skip — cancel an existing task (one day of a repeating task, or a one-off) that isn't happening and doesn't move anywhere:
  {"kind":"skip","taskId":"<existing id>"}

Rules:
- ALWAYS return at least one action whenever the instruction describes anything to schedule, add, or change. Never return an empty "actions" array in that case — the summary alone is not enough; the app can only act on the actions.
- To act on an existing task, find the best match in the list by name and use its exact id. If nothing matches what the user names, prefer a create action or leave it out — do not guess a random id.
- "Move", "switch", "push", "change", "reschedule", or "instead" about something the user already has means reschedule — never create. Match on WHO it's with first (the sender of a screenshotted message, or the person the user names), then the day and time it was on, then the kind of thing ("coffee", "call"). Keep its title; only the date/time change. The user often has several similar plans — two coffees on the same day can be with different people — so never move a task just because it's the same kind of thing on the same day: if it doesn't name that person and another plan might, leave it alone. (This person-matching is for plans WITH someone; when the move is about a kind of work or a blocked instrument/day, follow BLOCKED DAY OR RESOURCE below.) If no task clearly fits, don't move anything and don't add a new one silently — create it, and say in the summary that you couldn't find the original to move, so the user can check.
- BLOCKED DAY OR RESOURCE: the user may say a shared instrument, room, or person is unavailable ("the flow machine is booked today", "the scope is down until Thursday", "the lab is closed Friday", "my PI is away this week") and that the work depending on it has to move. Then:
  - Find EVERY not-done task in the stated window that depends on it — by title, category, note, or subtasks (an instrument's experiments, runs, acquisitions, sorts, stains, and their prep), not just the first match. "This week" / "the rest of the week" means from today through Sunday of this week. Leave tasks that don't need the blocked thing exactly where they are.
  - Reschedule each one (kind reschedule, never create) to a day the blocker no longer applies. Never move a task ONTO a day or time the user said is blocked.
  - Unless the user says where to put them, keep their order: push the whole chain later by the smallest shift that clears the blocked day(s), so the first affected task takes the first open day and each later one keeps its place after it (multi-day protocols stay in sequence; the gap between steps holds). Keep each task's time of day and length. Skip Saturday and Sunday unless the user already has work tasks on weekends.
  - Don't stack a moved task on a [fixed] task at the same time on its new day; shift it to the nearest free time that day instead.
  - The summary lists every move as "title: old day → new day", and says which tasks were left alone if any could have been affected — the user checks it before accepting.
- REPEATING TASKS: a task marked [one day of a repeating task] is that series on that one date; its id names the day. reschedule or skip on it changes that day only — the rest of the series stays as it is. To move "this week's" or "Friday's" part of a series, act on those days' ids. Never create a new task in place of moving one of these, and never turn it into a new series. Only reschedule, skip, and setDone work on these; never addSubtasks, addDetails, or repeat.
- WORK THAT DEPENDS ON EARLIER STEPS (lab experiments, protocols, prep → run → analyze): read the titles and times as a pipeline. A prep step (thaw, block, stain, prepare, set up) feeds the run that follows it; a run feeds its export or analysis. When the user says when they will now do each step ("I'll run them Wednesday, prep Thursday, run Friday"), place every affected task on the day of its step and keep each one's time unless a time is given, rather than shifting everything by the same amount. A booking or slot the user names ("I booked the Cytek 12–5 Friday") is when that day's instrument steps happen: move those tasks into the slot, keeping their order and the gaps between them, and leave tasks already inside it alone.
- Choosing create vs event: if it happens on ONE day, use create (a task). If it covers MORE THAN ONE day, or reads as a trip / vacation / absence / stretch of days, use event and set date=start, endDate=end. Resolve durations like "6 weeks" into an actual endDate from today. When only a start is given for a clearly multi-day thing and no end is stated, make a sensible endDate rather than collapsing it to one day.
- INBOX: when the user calls it an inbox task or a saved task, says to put it in their inbox, or says it has no day yet, make each such create with inbox:true, date "" and time "" — it goes in their Inbox, not on a day. Keep the length they gave in durationMins. If they also named a day ("tomorrow"), still leave date "" and start the description with that day as a date ("For Thu, Dec 10."), so they can see when they meant it. "No time yet" alone, with a day and no mention of the inbox, is a create on that day with time "" (not inbox).
- On every create, event and reschedule, "dateFrom" is the exact words in the instruction or photo that gave you the date ("Sat Oct 12", "tomorrow", "9/9"). If nothing stated a date, dateFrom is "" and so is date. On an event, "endFrom" is the same for the end day ("the following Tuesday", "18th"). When the date came from a photographed message, also give "sentOn": the day that message was sent (YYYY-MM-DD), else "".
- Every date MUST be a literal YYYY-MM-DD string (e.g. "2026-08-14"), never words like "August 14th".
- The instruction may describe SEVERAL things at once — produce one action for each. Two people/plans mentioned means (at least) two actions.
- Anything that recurs gets a "repeat" object — never create it as a one-off and never make separate copies for each date. Leave "repeat" out only for something that happens once.
- Subtasks are steps the user does and ticks off. Details about an event — location/room, a video link, meeting ID, passcode, presenter, speaker, host, contact — are NEVER subtasks: put them in "description" on a create, or use addDetails for an existing task.
- For any single-day meeting, class, appointment, conference session, or talk, set "isMeeting":true on its create. Before returning it, scan the full source again for its room/building/address and online join instructions, even if the source splits those details across pages or puts them in a header or footer. Use a shared venue only when the source clearly applies it to that session. Put the exact in-person details on their own "Location: ..." line and the exact online details on their own "Join: ..." line in description, before speaker bios or other background. Preserve both for a hybrid meeting. A speaker's affiliation, organizer's office, and prior session's room are not evidence of this venue. Leave either line out if the source does not provide it or it is unreadable; do not guess.
- Only use information present or clearly implied. Never fabricate specifics.
- "reminders" is [] unless the user's instruction asks for specific reminders. When it does, list each as whole minutes before the start: "remind me 2 hours before" is [120], "the day before and 10 minutes before" is [1440,10]. An empty list means the user's own default reminders from their settings apply — never choose reminders for them.
- Write "summary" as one plain-language sentence a person can confirm at a glance.${nick ? ` The user goes by "${nick}". Use that name for them only where a name is needed.` : ''}${pronouns ? ` The user's pronouns are ${pronouns}; use them whenever you write about the user in the third person.` : ''}

EXAMPLE (for a day where today is 2026-08-19):
Instruction: "Danya 14–18th has a trip to Mexico. Kay is out 23rd and 6 weeks after for a hip replacement."
Correct output:
{"summary":"Add Danya's Mexico trip (Aug 14–18) and Kay's hip-replacement absence (Aug 23 – Oct 4).","actions":[
  {"kind":"event","title":"Danya trip to Mexico","date":"2026-08-14","endDate":"2026-08-18","allDay":true},
  {"kind":"event","title":"Kay out for hip replacement","date":"2026-08-23","endDate":"2026-10-04","allDay":true}
]}

INSTRUCTION:
"""
${command || fallbackCommand}
"""`

  // NB: no schema is sent. A schema this size had fields left out of the answer
  // (event dates went missing); the shapes in the prompt get complete ones.
  const { text: raw, cut, status } = await askAi(prompt, images, { temperature: 0.2, maxTokens: 12_000, ms: AI_MS })
  if (status === 504) return json({ error: 'The AI took too long to read this — tap Try again. If it keeps happening, send fewer photos at once.' }, 504)
  if (status === 429) return json({ error: 'Today’s free AI allowance is used up, or it’s busy. Try again in a minute; the allowance is back at midnight UTC.' }, 503)
  if (status !== 200) return json({ error: 'The assistant couldn’t be reached — please try again in a minute.', detail: `status ${status}` }, 502)
  if (!raw) return json({ error: 'The AI returned nothing usable.' }, 502)

  // Without responseSchema the model almost always returns bare JSON, but strip
  // a stray ```json fence or leading prose just in case, and fall back to the
  // first {...} block, so a tidy plan isn't lost to a formatting quirk.
  let parsed: any
  const cleaned = String(raw).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  try {
    parsed = JSON.parse(cleaned)
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/)
    try { parsed = m ? JSON.parse(m[0]) : null } catch { parsed = null }
    // A long syllabus can hold more items than one reply has room for; the
    // plan is then cut off mid-JSON. Say so, and how to get it in parts.
    if (!parsed && cut) {
      return json({ error: 'That has more items than I can plan in one go. Ask for part of it — e.g. “just the exams and assignments”, or “September and October”.' }, 422)
    }
    if (!parsed) return json({ error: 'AI returned unparseable JSON.' }, 502)
  }

  const validCats = new Set(cats.map(c => c.id))
  const validTaskIds = new Set(tasks.map(t => t.id))
  // One day of a repeating task ("occ:<series id>@<date>"): it can be moved,
  // cancelled, or ticked off, but has no notes or checklist of its own to add to.
  const isSeriesDay = (id: string) => /^occ:.+@\d{4}-\d{2}-\d{2}$/.test(String(id || ''))
  const clampTime = (t: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(t || '') ? String(t).padStart(5, '0') : ''
  // Accept a date the model wrote strictly (2026-08-14) OR loosely (single
  // digits, US M/D/Y, or plain "August 14, 2026") and normalize to YYYY-MM-DD.
  // Structured output pins the field's TYPE to string but not its FORMAT, so the
  // model sometimes hands back a human date — salvage it instead of dropping the
  // whole action.
  const clampDate = (d: any): string => {
    if (!d) return ''
    const s = String(d).trim()
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)          // US M/D/Y
    if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
    const t = Date.parse(s)                                  // "August 14, 2026"
    if (!Number.isNaN(t)) {
      const dt = new Date(t)
      return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
    }
    return ''
  }
  const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  const cleanRepeat = (r: any) => {
    if (!r || typeof r !== 'object') return null
    const freq = String(r.freq || '').toLowerCase()
    if (!['daily', 'weekly', 'monthly', 'yearly'].includes(freq)) return null
    const interval = Math.max(1, Math.min(99, Math.round(Number(r.interval) || 1)))
    const days = Array.isArray(r.days)
      ? [...new Set(r.days.map((d: any) => String(d || '').toLowerCase().trim())
          .map((d: string) => WEEKDAYS.find(w => w.startsWith(d.slice(0, 3)) && d.length >= 2) || '')
          .filter(Boolean))]
      : []
    return { freq, interval, days: freq === 'weekly' ? days : [], endDate: clampDate(r.endDate) }
  }
  const cleanSubs = (arr: any): { text: string; done: boolean }[] =>
    Array.isArray(arr) ? arr.map((s: any) => ({ text: String(s?.text || '').trim(), done: !!s?.done })).filter(s => s.text).slice(0, 30) : []

  // Normalize + drop anything referencing an unknown task id (the model is told
  // never to invent ids, but we enforce it here so a bad guess can't act on a
  // real task).
  const actions: any[] = []
  for (const a of Array.isArray(parsed.actions) ? parsed.actions : []) {
    const kind = a?.kind
    if (kind === 'create') {
      const title = String(a.title || '').trim().slice(0, 200)
      if (!title) continue
      // An Inbox task has no day and no time: it waits until the user gives it one.
      const inbox = a.inbox === true && !cleanRepeat(a.repeat)
      actions.push({
        kind, title,
        ...(inbox ? { inbox: true } : {}),
        date: inbox ? '' : clampDate(a.date), dateFrom: String(a.dateFrom || '').trim().slice(0, 120), sentOn: clampDate(a.sentOn), time: inbox ? '' : clampTime(a.time),
        durationMins: Number.isFinite(a.durationMins) ? Math.max(0, Math.min(1440, Math.round(a.durationMins))) : 0,
        ...(typeof a.fixed === 'boolean' ? { fixed: a.fixed } : {}),
        ...(a.isMeeting === true ? { isMeeting: true } : {}),
        categoryIds: Array.isArray(a.categoryIds) ? a.categoryIds.filter((id: string) => validCats.has(id)).slice(0, 4) : [],
        description: String(a.description || '').trim().slice(0, 4000),
        icon: String(a.icon || '').trim().toLowerCase().slice(0, 40),
        subtasks: cleanSubs(a.subtasks),
        reminders: Array.isArray(a.reminders) ? a.reminders.map((n: any) => Math.round(Number(n))).filter((n: number) => Number.isFinite(n) && n >= 0 && n <= 40320).slice(0, 6) : [],
        repeat: inbox ? null : cleanRepeat(a.repeat),
      })
    } else if (kind === 'event') {
      const title = String(a.title || '').trim().slice(0, 200)
      const start = clampDate(a.date)
      if (!title || !start) continue
      let end = clampDate(a.endDate) || start
      if (end < start) end = start            // never let the range invert
      const allDay = a.allDay !== false
      actions.push({
        kind, title, startDate: start, endDate: end, allDay, endFrom: String(a.endFrom || '').trim().slice(0, 120), dateFrom: String(a.dateFrom || '').trim().slice(0, 120), sentOn: clampDate(a.sentOn),
        startTime: allDay ? '' : clampTime(a.startTime),
        endTime:   allDay ? '' : clampTime(a.endTime),
      })
    } else if (kind === 'skip') {
      if (!validTaskIds.has(a.taskId)) continue
      actions.push({ kind, taskId: a.taskId })
    } else if (kind === 'repeat') {
      const repeat = cleanRepeat(a.repeat)
      if (!validTaskIds.has(a.taskId) || isSeriesDay(a.taskId) || !repeat) continue
      actions.push({ kind, taskId: a.taskId, repeat })
    } else if (kind === 'addSubtasks') {
      const subs = cleanSubs(a.subtasks)
      if (!validTaskIds.has(a.taskId) || isSeriesDay(a.taskId) || !subs.length) continue
      actions.push({ kind, taskId: a.taskId, subtasks: subs })
    } else if (kind === 'addDetails') {
      const details = (Array.isArray(a.details) ? a.details : []).map((x: unknown) => String(x || '').trim().slice(0, 600)).filter(Boolean).slice(0, 20)
      if (!validTaskIds.has(a.taskId) || isSeriesDay(a.taskId) || !details.length) continue
      actions.push({ kind, taskId: a.taskId, details })
    } else if (kind === 'setDone') {
      if (!validTaskIds.has(a.taskId)) continue
      actions.push({ kind, taskId: a.taskId, done: a.done !== false })
    } else if (kind === 'reschedule') {
      if (!validTaskIds.has(a.taskId)) continue
      const date = clampDate(a.date), time = clampTime(a.time)
      if (!date && !time) continue
      actions.push({ kind, taskId: a.taskId, date, dateFrom: date ? String(a.dateFrom || '').trim().slice(0, 120) : '', time, durationMins: Number.isFinite(a.durationMins) ? Math.max(0, Math.min(1440, Math.round(a.durationMins))) : 0 })
    }
  }

  // A day the person typed in plain words is worked out here, whatever the model
  // made of it. Words read off a photo or a document count from another day, so
  // those are left alone.
  const typed = command.toLowerCase()
  let corrected = false
  const dayTyped = (a: any) => (a.dateFrom && !a.sentOn && !a.inbox && typed.includes(a.dateFrom.toLowerCase()) ? typedDay(a.dateFrom, said, a.date || a.startDate || '') : '')
  for (const a of actions) {
    if (a.kind === 'create') {
      const day = a.repeat ? '' : dayTyped(a)
      if (day && day !== a.date) { a.date = day; corrected = true }
      // A weekly one starts on one of its own days.
      if (a.repeat?.days?.length && a.date) {
        for (let n = 0; n < 7 && !a.repeat.days.includes(DAY_WORDS[weekday(a.date)]); n++) { a.date = addDays(a.date, 1); corrected = true }
      }
    } else if (a.kind === 'event') {
      const day = dayTyped(a), was = a.startDate + a.endDate
      const long = Math.round((Date.parse(a.endDate) - Date.parse(a.startDate)) / 864e5)
      if (day) { a.startDate = day; a.endDate = addDays(day, long) }
      // "to the following Tuesday" is the first Tuesday from the start on.
      const last = typed.includes(a.endFrom.toLowerCase()) ? plainDay(a.endFrom.replace(/\bfollowing\b/gi, '')) : ''
      if (/day$/.test(last) && !/^(next|to|yes)/.test(last)) {
        for (let n = 0; n < 7; n++) if (DAY_WORDS[weekday(addDays(a.startDate, n))] === last) a.endDate = addDays(a.startDate, n)
      } else if (said[last] >= a.startDate) a.endDate = said[last]
      if (was !== a.startDate + a.endDate) corrected = true
    } else if (a.kind === 'reschedule') {
      const day = dayTyped(a)
      if (day && day !== a.date) { a.date = day; corrected = true }
      delete a.dateFrom
    }
    delete a.endFrom
  }

  // Read off a photo or a file, midnight with no length is how the model writes
  // "no time given". Left in, a quiz would sit at 12 AM.
  if (images.length || docs.length) for (const a of actions) if (a.kind === 'create' && a.time === '00:00' && !a.durationMins) a.time = ''

  // A photo with no readable date — or a date that lives on a different photo
  // than the item — used to come back as TODAY: the model's fallback, and a
  // silent one, so a whole event plan landed on the wrong day. With photos
  // attached, a date of today has to be backed by words that actually said so
  // ("today", "tonight", or that calendar date); otherwise it's cleared and the
  // action is flagged so the app asks the user for the date instead of guessing.
  if (images.length || docs.length) {
    const [, tm, td] = today.split('-').map(Number)
    const saysToday = (from: string, sentOn = '') => {
      const f = from.toLowerCase()
      if (!f) return false
      if (/\b(today|tonight|this (morning|afternoon|evening))\b/.test(f)) return true
      // "Tomorrow" in a message sent yesterday is today. At 12:05 AM a
      // screenshot from last evening was almost always sent yesterday, so the
      // small hours count too. Without this the guard below wiped the date of
      // every "tomorrow" read after midnight and asked for it again.
      if (/\b(tomorrow|tmrw|tmr)\b/.test(f) && (lateNight || sentOn === yesterday)) return true
      const nums = (f.match(/\d+/g) || []).map(Number)
      return nums.includes(td) && (nums.includes(tm) || MONTHS[tm - 1].some(m => f.includes(m)))
    }
    for (const a of actions) {
      if (a.kind === 'create' && a.date === today && !saysToday(a.dateFrom, a.sentOn)) { a.date = ''; a.needsDate = true }
      else if (a.kind === 'create' && !a.date && !a.inbox) a.needsDate = true
      else if (a.kind === 'event' && a.startDate === today && !saysToday(a.dateFrom, a.sentOn)) {
        a.needsDate = true
        a.startDate = ''
        a.endDate = a.endDate === today ? '' : a.endDate
      }
    }
  }

  // The cards the model read off an appointment list, passed through so the
  // app can add any it read but then left out of the plan.
  const seen = (images.length && Array.isArray(parsed.seen) ? parsed.seen : [])
    .map((c: any) => ({ date: clampDate(c?.date), time: clampTime(String(c?.time || '')), title: String(c?.title || '').trim().slice(0, 200) }))
    .filter((c: { date: string; time: string; title: string }) => c.date && c.time && c.title)
    .slice(0, 60)

  // The model's own sentence would still name the day it got wrong.
  const nice = (d: string) => (d ? ' ' + new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '')
  const summary = (corrected
    ? actions.map(a => (a.title || tasks.find(t => t.id === a.taskId)?.title || '') + nice(a.date || a.startDate)).filter(Boolean).join('; ')
    : String(parsed.summary || '').trim()).slice(0, 300)
  if (!actions.length && !seen.length) {
    // The model gave a summary but no action we could use. Echo what it actually
    // returned so the failure is diagnosable instead of a mystery empty plan.
    const rawActions = JSON.stringify(parsed.actions ?? parsed).slice(0, 600)
    return json({ summary, actions: [], error: `I understood it but couldn't turn it into an action. The AI returned: ${rawActions}` })
  }
  return json({ summary, actions, ...(seen.length ? { seen } : {}) })
 } catch (e) {
  // Anything we didn't foresee returns a readable message instead of an opaque
  // 500, so a failure is never invisible again.
  return json({ error: `The assistant hit an unexpected error: ${(e as Error)?.message || e}`, stack: String((e as Error)?.stack || '').slice(0, 600) }, 500)
 }
}

// ── Background jobs: send it and close the app ──────────────────
// A phone freezes a closed app, and a request that was waiting on the AI dies
// with it. So the app can instead file its request in `assistant_jobs`
// (supabase_assistant_jobs.sql) as { jobId, job }: this answers at once
// and reads the request in the background, writing the answer back to the row
// and queuing a "ready" push. The app collects the answer whenever it's next
// open. Asking about a job again is safe — one that's already being read or
// answered is left alone; one that stalled is started over.
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const STALE_MS = 4 * 60_000
const KEEP_JOBS_MS = 3 * 24 * 60 * 60_000

// Daily AI allowance per account (see use_ai_quota in supabase_security_fixes.sql).
// Counts this call and says whether it fits; set the AI_DAILY_* secrets to
// change a limit. Without the service key or the database function (an older
// project), calls aren't limited, so the AI keeps working.
async function underQuota(userId: string, kind: string, limit: number): Promise<boolean> {
  if (!SERVICE_KEY || !userId || !(limit > 0)) return true
  const headers: Record<string, string> = { apikey: SERVICE_KEY, 'Content-Type': 'application/json' }
  if (SERVICE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SERVICE_KEY}`
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/use_ai_quota`, {
      method: 'POST', headers, body: JSON.stringify({ p_user: userId, p_kind: kind, p_limit: limit }),
    })
    if (!r.ok) { console.error('[quota] check failed:', r.status, (await r.text()).slice(0, 200)); return true }
    return (await r.json()) === true
  } catch (e) { console.error('[quota] check failed:', e); return true }
}
const dailyLimit = (name: string, fallback: number) => {
  const n = Number(Deno.env.get(name))
  return Number.isFinite(n) && n > 0 ? n : fallback
}
const quotaError = (what: string) =>
  json({ error: `You’ve reached today’s limit for ${what}. It resets at midnight (UTC).`, status: 'quota' }, 429)

// deno-lint-ignore no-explicit-any
async function startJob(req: Request, userId: string, jobId: string, filed: any): Promise<Response> {
  if (!SERVICE_KEY) return json({ error: 'Background requests aren’t set up on the server.', status: 'unsupported' }, 501)
  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })
  // The app sends the request itself along with its id, in one upload — so
  // once it's here it gets read, however soon the phone sleeps. Sent twice
  // (the app didn't hear back), the first copy stands.
  if (filed?.job && typeof filed.job === 'object') {
    const { error } = await db.from('assistant_jobs')
      .upsert({ id: jobId, user_id: userId, request: filed.job, notify: filed.notify || null }, { onConflict: 'id', ignoreDuplicates: true })
    if (error) return json({ error: `Couldn’t file that request: ${error.message}`, status: /assistant_jobs/.test(error.message) ? 'unsupported' : 'failed' }, 500)
  }
  const { data: job, error } = await db.from('assistant_jobs')
    .select('id, user_id, status, request, notify, started_at').eq('id', jobId).eq('user_id', userId).maybeSingle()
  if (error) return json({ error: `Couldn’t open that request: ${error.message}` }, 500)
  if (!job) return json({ error: 'That request has expired — tap Try again.', status: 'missing' }, 404)
  if (job.status === 'done' || job.status === 'error') return json({ status: job.status })
  const fresh = job.started_at && Date.now() - new Date(job.started_at).getTime() < STALE_MS
  if (job.status === 'running' && fresh) return json({ status: 'running' }, 202)
  if (!job.request) return json({ error: 'That request has expired — tap Try again.', status: 'missing' }, 404)

  // Claim it; if another call claimed it first, leave it to that one.
  const { data: claimed } = await db.from('assistant_jobs')
    .update({ status: 'running', started_at: new Date().toISOString() })
    .eq('id', jobId).eq('status', job.status).select('id')
  if (!claimed || !claimed.length) return json({ status: 'running' }, 202)

  const work = runJob(db, req, job)
  if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil) { EdgeRuntime.waitUntil(work); return json({ status: 'running' }, 202) }
  await work
  return json({ status: 'done' })
}

// deno-lint-ignore no-explicit-any
async function runJob(db: any, req: Request, job: any) {
  let status = 500
  // deno-lint-ignore no-explicit-any
  let out: any
  try {
    const res = await plan(new Request(req.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: req.headers.get('authorization') || '' },
      body: JSON.stringify(job.request),
    }))
    status = res.status
    out = await res.json().catch(() => ({ error: 'AI returned a malformed response.' }))
  } catch (e) {
    out = { error: `The assistant hit an unexpected error: ${(e as Error)?.message || e}` }
  }
  const ok = status >= 200 && status < 300
  await db.from('assistant_jobs').update({
    status: ok ? 'done' : 'error', result: out, http_status: status, request: null, finished_at: new Date().toISOString(),
  }).eq('id', job.id)

  // "Ready" push, through the reminders queue (send-reminders delivers it; it's
  // nudged now so it doesn't wait for its once-a-minute run).
  const n = job.notify || {}
  if (n.device_id) {
    const count = Array.isArray(out?.actions) ? out.actions.length : 0
    const label = String(n.label || 'your upload').slice(0, 80)
    const { error } = await db.from('scheduled_pushes').upsert({
      // user_id ties the push to the job's owner: the database refuses a device
      // that isn't theirs, so a request can't notify someone else's phone.
      device_id: n.device_id, user_id: job.user_id, tag: String(n.tag || `assistant:${job.id}`).slice(0, 120), at: new Date().toISOString(), sent: false,
      title: ok && count ? 'Suggestions ready' : 'Assistant',
      body: ok && count ? `${count} suggestion${count > 1 ? 's' : ''} for “${label}” — tap to review.` : `“${label}” needs a look — tap to open your queue.`,
      // Only a path inside Bloom — never a link out to another site.
      url: typeof n.url === 'string' && /^\/(?!\/)/.test(n.url) ? n.url.slice(0, 300) : null,
    }, { onConflict: 'device_id,tag' })
    if (!error) await fetch(`${SUPABASE_URL}/functions/v1/send-reminders`, { method: 'POST', headers: { Authorization: `Bearer ${SERVICE_KEY}` } }).catch(() => {})
  }

  // Let answers nobody came back for go after a few days.
  await db.from('assistant_jobs').delete().lt('created_at', new Date(Date.now() - KEEP_JOBS_MS).toISOString())
}

Deno.serve(async (req) => {
  if (req.method === 'POST') {
    // deno-lint-ignore no-explicit-any
    const peek: any = await req.clone().json().catch(() => null)
    if (peek && typeof peek.jobId === 'string' && peek.jobId) {
      try {
        const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON, Authorization: req.headers.get('authorization') || '' } })
        if (!who.ok) return json({ error: 'Sign in first.' }, 401)
        const user = await who.json().catch(() => null)
        if (!user?.id) return json({ error: 'Sign in first.' }, 401)
        return await startJob(req, user.id, peek.jobId, peek)
      } catch (e) {
        return json({ error: `The assistant hit an unexpected error: ${(e as Error)?.message || e}` }, 500)
      }
    }
  }
  return plan(req)
})
