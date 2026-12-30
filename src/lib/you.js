// src/lib/you.js
// ─────────────────────────────────────────────────────────────
// Who you are, as far as Bloom can tell from what you've recorded. Vivian,
// Dec 24: "My MBTI should be evident, my preferences, my physical health, my
// habits, mental capacity, etc. every little thing." The app works it out by
// itself, on this device, with no AI, every time Insights → You opens.
//
//   TYPE      the four MBTI letters. Each comes from several clues, and every
//             clue is shown. It is a guess from records, not the test. Only
//             your own answers and picks settle a letter. What's recorded is
//             shown beside it. Bloom asks one question at a time, inside the
//             profile, and each only once. Since Dec 26 none of it is shown;
//             what was answered or picked stays saved.
//   SECTIONS  what you go for, your body, your habits, and how much a day
//             holds. Each line says what was recorded and what it rests on.
//             "Usual" is always your own usual.
//
//   youProfile(input) → { type, sections }
//   ask answers are saved as { [question id]: 'a' | 'b' }, picks as { EI: 'I' }
//
// Pure: tests/you.test.mjs.
// ─────────────────────────────────────────────────────────────
import { rated, beside } from './ratingWords.js'
import { clock, dur, dayKey } from './study.js'
import { isVideoApp } from './usage.js'

const HOUR = 3600000, DAY = 86400000
export const YOU = {
  days: 60,        // how far back it reads
  side: 5,         // days needed on each side of a comparison
  words: 6,        // entries that must hold a clue word before words count
  settle: 0.15,    // a lean smaller than this leaves the letter open
}
const has = (v) => v != null && Number.isFinite(v)
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const quant = (a, q) => { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo) }
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const clamp = (v) => Math.max(-1, Math.min(1, v))
const list = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const one = (v) => v.toFixed(1)
const inPart = (p) => (p === 'night' ? 'at night' : `in the ${p}`)
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)
// Things Bloom or the phone writes down by itself, and doses: not a choice.
// Nor are getting ready, clocking in and email, which every day asks for.
const NOT_CHOSEN = /\b(car|bus|train|bike) (ride|to)\b|^(drive|drove|commute)\b|^logged time$|^untitled$|^photo note$|don.t remember|\bmeds?\b|\bmedication|^take\b|^sleep$|^nap$|^wake|^wind down|rise and shine|^(after )?work( and school)?$|clock ?in|\bemails?\b|shower|teeth|floss|dental|\bdress|make bed|wash face|deodorant|drink water|breakfast|^lunch|^dinner|^feed /i
// "MCAT morning walk: Alcohols" is one thing you do, whatever the topic.
const nameOf = (t) => String(t || '').split(/[:—(]/)[0].trim()

// ── The type ──────────────────────────────────────────────────
// `a` is the first letter of the pair and the negative side of a lean.
export const AXES = [
  { id: 'EI', a: 'E', b: 'I', nameA: 'Extraversion', nameB: 'Introversion', about: 'where your energy comes from' },
  { id: 'SN', a: 'S', b: 'N', nameA: 'Sensing', nameB: 'Intuition', about: 'what you notice first' },
  { id: 'TF', a: 'T', b: 'F', nameA: 'Thinking', nameB: 'Feeling', about: 'how you decide' },
  { id: 'JP', a: 'J', b: 'P', nameA: 'Judging', nameB: 'Perceiving', about: 'how you run your days' },
]
export const QUESTIONS = [
  { id: 'EI1', axis: 'EI', text: 'After a full week, what refills you?', a: 'Time with people', b: 'Time by myself' },
  { id: 'SN1', axis: 'SN', text: 'Which pulls you in more?', a: 'How something works in practice', b: 'What it could mean or become' },
  { id: 'TF1', axis: 'TF', text: 'When two reasonable choices conflict, which do you tend to weigh first?', a: 'A consistent rule or trade-off', b: 'The people and values involved' },
  { id: 'JP1', axis: 'JP', text: 'Which feels better?', a: 'A plan that’s settled', b: 'Room to change my mind' },
  { id: 'EI2', axis: 'EI', text: 'Something big happens. What first?', a: 'Talk it through with someone', b: 'Think it through alone' },
  { id: 'SN2', axis: 'SN', text: 'Learning something new, where do you start?', a: 'Steps and examples', b: 'The big idea' },
  { id: 'TF2', axis: 'TF', text: 'A friend brings you a problem. What do they get first?', a: 'Ways to fix it', b: 'Someone who gets it' },
  { id: 'JP2', axis: 'JP', text: 'A free Saturday. Which is better?', a: 'Knowing the plan by Friday', b: 'Seeing what happens' },
]
const WORDS = {
  EI: [/\b(lonely|hang(?:ing)? ?out|part(?:y|ies)|miss(?:ed)? (?:my )?(?:friends?|people)|extrover\w*)\b/i, /\b(alone time|by myself|need (?:some )?space|too many people|drained|introver\w*|peopled out)\b/i, 'company', 'time alone'],
}
const STATED = /\b(?:I\W?m|I am|my (?:mbti|type|personality type|personality) is)\s+(?:an?\s+)?([EI][NS][TF][JP])(?:-[AT])?\b/i

// A clue: { text, v } where v runs from -1 (first letter) to 1 (second).
function cluesFor(axis, { table, texts, planned, answers }) {
  const out = []
  const add = (text, v, w = 1) => { if (Math.abs(v) >= 0.1) out.push({ text, v: clamp(v), w }) }
  for (const q of QUESTIONS) if (q.axis === axis.id && /^[ab]$/.test(answers[q.id] || '')) out.push({ text: `You answered “${answers[q.id] === 'a' ? q.a : q.b}”.`, v: answers[q.id] === 'a' ? -1 : 1, w: 2, q: q.id })
  if (WORDS[axis.id]) {
    const [ra, rb, na, nb] = WORDS[axis.id], a = texts.filter(t => ra.test(t.text)).length, b = texts.filter(t => rb.test(t.text)).length
    if (a + b >= YOU.words) add(`You wrote about ${nb} in ${plural(b, 'entry').replace('entrys', 'entries')} and about ${na} in ${a}.`, (b - a) / (a + b))
  }
  const rate = (key) => { const d = table.filter(r => has(r[key])); return d.length >= 10 ? { n: d.filter(r => r[key] === 1).length, of: d.length } : null }
  if (axis.id === 'EI') {
    const p = rate('people')
    if (p && p.n >= 3) add(`Someone was named in what you logged on ${p.n} of ${p.of} days.`, (0.4 - p.n / p.of) * 1.5, 0.7)
  }
  if (axis.id === 'SN') {
    // Ideas, learning and stories against hands-on things.
    const a = rate('handsOn'), b = rate('ideas')
    if (a && b && a.n + b.n >= 10) add(`Learning, writing or making things came up on ${b.n} of ${b.of} days, and hands-on things like cooking, cleaning or fixing on ${a.n}.`, (b.n - a.n) / (a.n + b.n), 0.6)
  }
  // How you decide has no clue in what's recorded: only your answers say.
  if (axis.id === 'JP') {
    if (planned.of >= 20) { const s = planned.ahead / planned.of; add(`Of ${planned.of} finished things you added yourself, ${planned.ahead} were in Bloom before they started.`, (0.5 - s) * 1.6, 0.6) }
  }
  return out
}

export function typeOf(input) {
  const { texts = [], picks = {}, answers = {} } = input
  const said = [...texts].sort((x, y) => y.at - x.at).map(t => STATED.exec(t.text)?.[1]?.toUpperCase()).find(Boolean) || ''
  const axes = AXES.map((axis) => {
    const clues = cluesFor(axis, { ...input, answers })
    const w = clues.reduce((n, c) => n + c.w, 0)
    let lean = w ? clamp(clues.reduce((n, c) => n + c.v * c.w, 0) / Math.max(w, 3)) : 0
    const picked = picks[axis.id] === axis.a || picks[axis.id] === axis.b ? picks[axis.id] : ''
    // Only their own answers settle a letter. Records are shown beside it.
    const open = picks[axis.id] === 'open'   // you left it open
    const own = clues.filter(c => c.q).reduce((n, c) => n + c.v, 0)
    const guess = !open && own && own * lean > 0 && Math.abs(lean) >= YOU.settle ? (lean < 0 ? axis.a : axis.b) : ''
    if (picked) lean = picked === axis.a ? -1 : 1
    const letter = picked || guess
    const with_ = clues.filter(c => (c.v < 0 ? axis.a : axis.b) === letter).length
    const sure = picked ? 'your pick' : open ? 'left open by you' : !letter ? 'not settled' : Math.abs(lean) >= 0.5 && with_ >= 2 ? 'clear lean' : Math.abs(lean) >= 0.3 ? 'lean' : 'slight lean'
    return { ...axis, left: open, lean, letter, name: letter ? (letter === axis.a ? axis.nameA : axis.nameB) : `${axis.nameA} or ${axis.nameB}`, guess, picked, sure,
      clues: [...clues].sort((x, y) => y.w * Math.abs(y.v) - x.w * Math.abs(x.v)).map(c => ({ text: c.text, side: c.v < 0 ? axis.a : axis.b })) }
  })
  // One question at a time, about the letter Bloom knows least. None once every
  // letter is a pick or at least a lean.
  const once = (x) => QUESTIONS.filter(q => q.axis === x.id && answers[q.id]).length === 1
  const open = axes.filter(x => !x.picked && !x.left && (!x.letter || Math.abs(x.lean) < 0.3 || once(x))).sort((x, y) => Math.abs(x.lean) - Math.abs(y.lean))
  let question = null
  for (const x of open) { question = QUESTIONS.find(q => q.axis === x.id && !answers[q.id]) || null; if (question) break }
  return { letters: axes.map(x => x.letter || '?').join(''), known: axes.filter(x => x.letter).length, axes, question,
    // A type found in their writing might be a quote, so it's only asked about.
    mentioned: said && !answers.stated && !axes.some(x => x.picked || x.left) ? said : '' }
}

// ── Everything else ───────────────────────────────────────────
// show: the same line as one fact (big, label) and, where there is more than one
// number in it, as bars ([name, value]). lib/taste.js picks which one is seen.
const line = (id, text, basis, show = null) => ({ id: 'me:' + id, text, basis, show })
const bars = (rows, unit = '') => rows.map(([name, v]) => ({ name: String(name), v, say: unit ? `${v} ${unit}` : String(v) }))
const top = (m, n, min) => [...m].filter(([, c]) => c >= min).sort((x, y) => y[1] - x[1] || String(x[0]).localeCompare(String(y[0]))).slice(0, n)
const HANDS = /\b(cook\w*|bak(?:e|ing)|clean\w*|laundry|dishes|fix(?:ed|ing)?|repair\w*|organi[sz]\w*|garden\w*|groceries|assembl\w*)\b/i

function goesFor({ genres, plays, sessions, entries, stops, from, now }) {
  const out = [], days = Object.entries(genres || {}).filter(([k, d]) => k >= from && d?.total)
  const g = new Map()
  for (const [, d] of days) for (const [name, n] of Object.entries(d.by || {})) if (n >= 2) g.set(name, (g.get(name) || 0) + 1)
  const gs = top(g, 3, 3)
  if (gs.length) out.push(line('music', `Music: ${list(gs.map(x => x[0]))}.`, `The genres that came up on the most days, of ${plural(days.length, 'day')} with music recorded.`, { big: gs[0][0], label: 'most common genre', bars: bars(gs, 'days') }))
  const artists = new Map(), recent = (plays || []).filter(p => p?.at >= now - YOU.days * DAY)
  for (const p of recent) if (p.artist) artists.set(p.artist, (artists.get(p.artist) || 0) + 1)
  const as = top(artists, 3, 5)
  if (as.length) out.push(line('artists', `Most played: ${list(as.map(([n, c]) => `${n} (${c})`))}.`, `${plural(recent.length, 'play')} recorded. The number is plays.`, { big: as[0][0], label: 'most played', bars: bars(as, 'plays') }))
  const did = new Map(), names = new Map(), people = new Map()
  for (const e of entries) {
    for (const p of new Set(e.people || [])) people.set(p, (people.get(p) || new Set()).add(e.date))
    const t = nameOf(e.title), k = t.toLowerCase()
    if (!t || NOT_CHOSEN.test(e.title)) continue
    names.set(k, names.get(k) || t); did.set(k, (did.get(k) || new Set()).add(e.date))
  }
  const count = (m) => new Map([...m].map(([k, s]) => [k, s.size]))
  const ds = top(count(did), 4, 3)
  if (ds.length) out.push(line('did', `What you keep coming back to: ${list(ds.map(([k, n]) => `${names.get(k)} (${n})`))}.`, 'Finished or logged most often. The number is days. Rides, doses and Work are left out.', { big: names.get(ds[0][0]), label: `on ${ds[0][1]} days, the most`, bars: bars(ds.map(([k, n]) => [names.get(k), n]), 'days') }))
  const ps = top(count(people), 3, 2)
  if (ps.length) out.push(line('people', `Named most in what you do: ${list(ps.map(([n, c]) => `${n} (${c})`))}.`, 'The number is days. Only people named in a task or log count.', { big: ps[0][0], label: 'named most', bars: bars(ps, 'days') }))
  const at = new Map()
  for (const s of stops) { const n = String(s?.name || '').split(',')[0].trim(); if (n && !s.trip && !/^(home|work|somewhere else)$/i.test(n) && s.start >= now - YOU.days * DAY) at.set(n, (at.get(n) || new Set()).add(dayKey(s.start))) }
  const hs = top(count(at), 3, 3)
  if (hs.length) out.push(line('places', `Where you are most, besides home: ${list(hs.map(([n, c]) => `${n} (${c})`))}.`, 'From your phone’s check-ins. The number is days.', { big: hs[0][0], label: 'where you are most, besides home', bars: bars(hs, 'days') }))
  const watch = new Map(); let mins = 0
  for (const x of sessions) if (x.s >= now - 28 * DAY && isVideoApp(x.app)) { const m = (x.e - x.s) / 60000; watch.set(x.app, (watch.get(x.app) || 0) + m); mins += m }
  const ws = top(watch, 2, 60)
  if (ws.length) out.push(line('watch', `For shows and videos: ${list(ws.map(([n, m]) => `${n}, about ${dur(m)}`))}.`, 'Phone use over the last 28 days.', { big: ws[0][0], label: 'most recorded video time' }))
  return out
}

function bodyLines({ table, health }) {
  const out = [], q = table.map(r => r.quiet).filter(has)
  if (q.length >= 7) out.push(line('quiet', `Your phone tends to go quiet for about ${dur(quant(q, 0.5))} overnight.`, `${plural(q.length, 'night')}. Half fell between ${dur(quant(q, 0.25))} and ${dur(quant(q, 0.75))}. This is phone activity, not a measure of how long you slept.`, { big: dur(quant(q, 0.5)), label: 'phone quiet overnight' }))
  for (const c of [...(health?.physical || []), ...(health?.both || [])].filter(x => x.days >= 2).slice(0, 4))
    out.push(line('fx-' + slug(c.id), `${c.name}: logged on ${plural(c.days, 'day')}${c.usual ? `, mostly ${inPart(c.usual)}` : ''}.`, [c.intensity ? `Rated ${c.intensity.avg} on average, ${c.intensity.peak} at most.` : '', ...c.with.map(w => w.line)].filter(Boolean).join(' ') || 'From the conditions you logged. Other days are unknown.', { big: c.name, label: `logged on ${plural(c.days, 'day')}` }))
  const moved = table.filter(r => has(r.moved)), on = moved.filter(r => r.moved === 1).length
  if (moved.length >= 14 && on >= 2) out.push(line('moved', `Exercise was logged on ${on} of ${plural(moved.length, 'day')}, about ${one(on / moved.length * 7)} a week.`, 'Days with nothing logged at all are left out.', { big: `${on} of ${moved.length}`, label: 'recorded days with exercise' }))
  for (const [k, n] of [['energy', 'energy'], ['body', 'physical health']]) { const v = table.map(r => r[k]).filter(has); if (v.length >= 5) out.push(line('avg-' + k, `You usually rate your ${n} ${rated(mean(v), k)}.`, `${plural(v.length, 'day')} with it logged.`, { big: rated(mean(v), k).replace(/^./, c => c.toUpperCase()), label: `usual ${n}` })) }
  const due = (health?.meds || []).reduce((n, m) => n + m.due, 0), taken = (health?.meds || []).reduce((n, m) => n + m.taken, 0)
  // Counted out of the scheduled doses only when the schedule back then is known.
  const known = (health?.meds || []).every(m => m.known)
  if (due >= 7) out.push(line('meds', known ? `Meds: recorded ${taken} of ${due} scheduled doses as taken.` : `Meds: ${taken} dose${taken === 1 ? '' : 's'} recorded as taken.`, taken === due ? 'From what you recorded.' : 'Others are ones you didn’t get to, couldn’t be taken, weren’t confirmed, or have no answer, so some may have been taken.', { big: known ? `${taken} of ${due}` : String(taken), label: known ? 'scheduled doses recorded as taken' : 'doses recorded as taken' }))
  return out
}

function habitLines({ table, sessions, now }) {
  const out = []
  for (const [key, say] of [['wake', 'Your first recorded phone activity is usually around'], ['bed', 'Your last recorded phone activity is usually around']]) {
    const v = table.map(r => r[key]).filter(has)
    if (v.length < 7) continue
    const wk = table.filter(r => !r.weekend).map(r => r[key]).filter(has), we = table.filter(r => r.weekend).map(r => r[key]).filter(has)
    const gap = wk.length >= 5 && we.length >= 4 ? quant(we, 0.5) - quant(wk, 0.5) : 0
    out.push(line(key, `${say} ${clock(quant(v, 0.5))}${Math.abs(gap) >= 30 ? `, ${dur(Math.abs(gap))} ${gap > 0 ? 'later' : 'earlier'} on weekends` : ''}.`, `${plural(v.length, 'day')}. Half fell between ${clock(quant(v, 0.25))} and ${clock(quant(v, 0.75))}.`, { big: clock(quant(v, 0.5)), label: key === 'wake' ? 'first phone use' : 'phone down' }))
  }
  const phone = table.map(r => r.phone).filter(has)
  if (phone.length >= 7) out.push(line('phone', `A usual day has ${dur(quant(phone, 0.5))} on your phone.`, `${plural(phone.length, 'day')} recorded.`, { big: dur(quant(phone, 0.5)), label: 'phone on a usual day' }))
  // The first app of the morning, by day.
  const first = new Map()
  for (const x of [...sessions].sort((a, b) => a.s - b.s)) { const h = new Date(x.s).getHours(), k = dayKey(x.s); if (x.app && h >= 4 && h < 14 && x.s >= now - 28 * DAY && !first.has(k)) first.set(k, x.app) }
  const c = new Map(); for (const a of first.values()) c.set(a, (c.get(a) || 0) + 1)
  const [f] = top(c, 1, 4)
  if (f && first.size >= 7 && f[1] / first.size >= 0.3) out.push(line('first', `${f[0]} is the app you open first most often.`, `${f[1]} of the last ${first.size} mornings recorded.`, { big: f[0], label: 'app opened first' }))
  const wd = Array.from({ length: 7 }, (_, d) => table.filter(r => has(r.done) && new Date(r.date + 'T12:00:00').getDay() === d).map(r => r.done)).map((a, d) => ({ d, n: a.length, v: a.length ? mean(a) : 0 })).filter(x => x.n >= 3).sort((x, y) => y.v - x.v)
  const day = (d) => new Date(2026, 1, 1 + d, 12).toLocaleDateString('en-US', { weekday: 'long' })
  if (wd.length >= 5 && wd[0].v - wd[wd.length - 1].v >= 1.5) out.push(line('weekday', `${day(wd[0].d)}s are your fullest: about ${Math.round(wd[0].v)} things finished or logged. ${day(wd[wd.length - 1].d)}s are lightest, about ${Math.round(wd[wd.length - 1].v)}.`, `Averages over days with something logged, at least ${Math.min(...wd.map(x => x.n))} of each weekday.`, { big: day(wd[0].d), label: 'most items logged', bars: bars([...wd].sort((x, y) => x.d - y.d).map(x => [day(x.d).slice(0, 3), Math.round(x.v)])) }))
  return out
}

// Energy rated by day: one rated after midnight came before that night's sleep, not after it.
const energyAfter = (r) => (r?.energyDay !== undefined ? r.energyDay : r?.energy)
function capacityLines({ table, health, doneAt, lengths, today }) {
  const out = [], before = table.filter(r => r.date < today)
  // Today first: last night against your own nights, and what followed those.
  const nights = before.map(r => r.quiet).filter(has), last = table.find(r => r.date === today)?.quiet
  if (nights.length >= 12 && has(last)) {
    const cut = quant(nights, 0.33), short = before.filter(r => has(r.quiet) && r.quiet <= cut), rest = before.filter(r => has(r.quiet) && r.quiet > cut)
    const e = [short, rest].map(rs => rs.map(energyAfter).filter(has))
    // Clearly under the usual night, not level with it.
    if (last <= cut && last <= quant(nights, 0.5) * 0.85) {
      const tell = e[0].length >= YOU.side && e[1].length >= YOU.side && mean(e[1]) - mean(e[0]) >= 0.3
      out.push(line('today', tell ? `Your energy has tended to be lower after shorter overnight stretches of phone quiet. Last night your phone was quiet for ${dur(last)}. On ${e[0].length} similar days you rated your energy ${rated(mean(e[0]), 'energy')} on average, compared with ${beside(mean(e[1]), mean(e[0]), 'energy')} on ${e[1].length} days after longer quiet stretches.` : `Your phone was quiet for ${dur(last)} last night, shorter than usual. I don’t yet know what that means for how you’ll feel today.`, tell ? `${e[0].length} days after shorter nights, ${e[1].length} after longer ones.` : 'Your records don’t yet show how this relates to your energy.', { big: dur(last), label: 'phone quiet last night, shorter than usual' }))
    }
  }
  const done = before.map(r => r.done).filter(has)
  const mid = Math.round(quant(done.length ? done : [0], 0.5)), full = Math.round(quant(done.length ? done : [0], 0.75))
  if (done.length >= 10 && full > mid) out.push(line('load', `You usually finish or log around ${plural(mid, 'thing')} on the days you keep track. On your busiest quarter of recorded days, it was ${full} or more.`, `${plural(done.length, 'day')} with something logged. Steps you tick off inside a task count too.`, { big: String(mid), label: 'things on a usual day' }))
  if (done.length >= 20) {
    const cut = quant(done, 0.75), next = new Map(table.map(r => [r.date, r])), a = [], b = []
    for (const r of before) { if (!has(r.done)) continue; const n = next.get(dayKey(new Date(r.date + 'T12:00:00').getTime() + DAY)); const v = energyAfter(n); if (has(v)) (r.done >= cut ? a : b).push(v) }
    if (a.length >= YOU.side && b.length >= YOU.side && Math.abs(mean(a) - mean(b)) >= 0.3) out.push(line('after-full', `After your fullest recorded days, you rated your energy ${mean(a) > mean(b) ? 'higher' : 'lower'}: ${rated(mean(a), 'energy')} on average, compared with ${beside(mean(b), mean(a), 'energy')} after the others.`, `${a.length} days after a busy one, ${b.length} after others.`))
  }
  if (doneAt.length >= 20) {
    const by = Array(24).fill(0); for (const h of doneAt) by[h]++
    let best = 5; for (let h = 5; h <= 21; h++) if (by[h] + by[h + 1] + by[h + 2] > by[best] + by[best + 1] + by[best + 2]) best = h
    const n = by[best] + by[best + 1] + by[best + 2]
    if (n / doneAt.length >= 0.25) out.push(line('hours', `You start the most between ${clock(best * 60)} and ${clock((best + 3) * 60)}.`, `${n} of ${doneAt.length} finished things with a start time.`, { big: `${clock(best * 60).replace(':00', '')} to ${clock((best + 3) * 60).replace(':00', '')}`, label: 'when you start most', bars: bars([[5, 8], [8, 11], [11, 14], [14, 17], [17, 20], [20, 24]].map(([a, b]) => [clock(a * 60).replace(':00', ''), by.slice(a, b).reduce((x, y) => x + y, 0)])) }))
  }
  if (lengths.length >= 12) out.push(line('stretch', `The activities you record tend to last about ${dur(quant(lengths, 0.5))}.${quant(lengths, 0.85) >= quant(lengths, 0.5) * 1.25 ? ` A longer one is around ${dur(quant(lengths, 0.85))} or more.` : ''}`, `${plural(lengths.length, 'finished thing')} with a length. Rides, doses and Work are left out.`, { big: dur(quant(lengths, 0.5)), label: 'how long things usually last' }))
  const parts = Object.entries(health?.mood?.byPart || {}).filter(([, x]) => x.n >= 3).sort((x, y) => y[1].avg - x[1].avg)
  if (parts.length >= 2 && parts[0][1].avg - parts[parts.length - 1][1].avg >= 0.3) out.push(line('part', `Your mood is logged highest ${inPart(parts[0][0])} and lowest ${inPart(parts[parts.length - 1][0])}.`, parts.map(([k, x]) => `${k}: ${x.n}`).join(', ') + ' moods logged.', { big: parts[0][0][0].toUpperCase() + parts[0][0].slice(1), label: 'highest logged mood', bars: ['morning', 'afternoon', 'evening', 'night'].filter(k => parts.some(x => x[0] === k)).map(k => { const v = parts.find(x => x[0] === k)[1].avg; return { name: k, v, say: rated(v), of: 5 } }) }))
  const fs = (health?.mood?.feelings || []).slice(0, 3).filter(f => f.n >= 3)
  if (fs.length) out.push(line('feelings', `The feelings you tag most: ${list(fs.map(f => `${f.name} (${f.n})`))}.`, `${plural(health.mood.count, 'mood')} logged.`, { big: fs[0].name, label: `tagged most, ${fs[0].n} of ${health.mood.count} moods`, bars: bars(fs.map(f => [f.name, f.n]), 'times') }))
  return out
}

//   table: lib/scientist.js dayTable()   texts: writings()   health: healthProfile()
//   answers, picks: what you told it (see the top)
export function youProfile({ table = [], texts = [], health = null, entries = [], plays = [], genres = {}, sessions = [], placeStops = [], data = {}, timeLogs = [], answers = {}, picks = {}, today, now = Date.now() } = {}) {
  const from = dayKey(new Date(today + 'T12:00:00').getTime() - (YOU.days - 1) * DAY)
  const inTime = (k) => k >= from && k <= today
  // Someone you walk or feed ("Walk Prince", never "Walk with Ana") is a pet, so not counted as company.
  const pets = new Set(entries.map(e => /^(?:[Qq]uick |[Mm]orning |[Nn]ight )?(?:[Ww]alk(?:ed|ing)?|[Ff]eed|[Ff]ed|[Ff]eeding) ([A-Z][a-z]+)\s*(?:$|[:,(])/.exec(e?.title || '')?.[1]).filter(Boolean))
  const mine = entries.filter(e => e?.date && inTime(e.date)).map(e => ({ ...e, people: (e.people || []).filter(p => !pets.has(p.split(' ')[0])) })), byDay = new Map()
  for (const e of mine) byDay.set(e.date, [...(byDay.get(e.date) || []), e])
  const rows = table.filter(r => inTime(r.date)).map(r => {
    const es = byDay.get(r.date) || []
    const yes = (v) => (es.length ? (v ? 1 : 0) : null)
    return { ...r, people: yes(es.some(e => e.people.length > 0)), handsOn: yes(es.some(e => HANDS.test(e.title))), ideas: yes(r['did:learning'] === 1 || r['did:making'] === 1) }
  })
  const words = texts.filter(t => inTime(dayKey(t.at)))
  // One-off things you finished: when they started, how long, and whether they
  // were in Bloom beforehand.
  const done = (data.commitments || []).filter(c => c?.done && c.date && c.time && inTime(c.date) && !c.block && !NOT_CHOSEN.test(c.text || ''))
  const startOf = (c) => new Date(`${c.date}T${String(c.time).slice(0, 5)}:00`).getTime()
  const planned = { of: 0, ahead: 0 }, doneAt = [], lengths = []
  for (const c of done) {
    const s = startOf(c), made = Date.parse(c.createdAt)
    if (!Number.isFinite(s)) continue
    doneAt.push(new Date(s).getHours())
    if (c.durationMins >= 5) lengths.push(c.durationMins)
    if (Number.isFinite(made)) { planned.of++; if (made < s - 10 * 60000) planned.ahead++ }
  }
  for (const t of timeLogs) if (t?.date && inTime(t.date) && t.mins >= 5 && !NOT_CHOSEN.test(t.title || '')) {
    lengths.push(t.mins)
    const s = has(t.startMs) ? t.startMs : NaN
    if (has(s)) doneAt.push(new Date(s).getHours())
  }
  return {
    type: typeOf({ table: rows, texts: words, planned, answers, picks }),
    sections: [
      { id: 'capacity', name: 'Your energy and focus', lines: capacityLines({ table: rows, health, doneAt, lengths, today }) },
      { id: 'habits', name: 'The rhythm of your days', lines: habitLines({ table: rows, sessions, now }) },
      { id: 'body', name: 'How your body’s been feeling', lines: bodyLines({ table: rows, health }) },
      { id: 'likes', name: 'Things you come back to', lines: goesFor({ genres, plays, sessions, entries: mine, stops: placeStops, from, now }) },
    ].filter(s => s.lines.length),
  }
}
