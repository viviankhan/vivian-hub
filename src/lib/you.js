// src/lib/you.js
// ─────────────────────────────────────────────────────────────
// Who you are, as far as Bloom can tell from what you've recorded. Vivian,
// Dec 24: "My MBTI should be evident, my preferences, my physical health, my
// habits, mental capacity, etc. every little thing." The app works it out by
// itself, on this device, with no AI, every time Insights → You opens.
//
//   TYPE      the four MBTI letters. Each comes from several clues, and every
//             clue is shown. It is a guess from records, not the test. What you
//             do counts, what you write counts when there is enough of it, and
//             what you answer or pick counts most. A letter the clues can't
//             settle stays open, and Bloom asks about it: one question, inside
//             the profile, answered once.
//   SECTIONS  what you go for, your body, your habits, and how much a day
//             holds. Each line says what was recorded and what it rests on.
//             "Usual" is always your own usual.
//
//   youProfile(input) → { type, sections }
//   ask answers are saved as { [question id]: 'a' | 'b' }, picks as { EI: 'I' }
//
// Pure: tests/you.test.mjs.
// ─────────────────────────────────────────────────────────────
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
  { id: 'TF1', axis: 'TF', text: 'With a hard choice, what goes first?', a: 'What makes the most sense', b: 'How it lands on the people in it' },
  { id: 'JP1', axis: 'JP', text: 'Which feels better?', a: 'A plan that’s settled', b: 'Room to change my mind' },
  { id: 'EI2', axis: 'EI', text: 'Something big happens. What first?', a: 'Talk it through with someone', b: 'Think it through alone' },
  { id: 'SN2', axis: 'SN', text: 'Learning something new, where do you start?', a: 'Steps and examples', b: 'The big idea' },
  { id: 'TF2', axis: 'TF', text: 'A friend brings you a problem. What do they get first?', a: 'Ways to fix it', b: 'Someone who gets it' },
  { id: 'JP2', axis: 'JP', text: 'A free Saturday. Which is better?', a: 'Knowing the plan by Friday', b: 'Seeing what happens' },
]
const WORDS = {
  EI: [/\b(lonely|hang(?:ing)? ?out|part(?:y|ies)|miss(?:ed)? (?:my )?(?:friends?|people)|extrover\w*)\b/i, /\b(alone time|by myself|need (?:some )?space|too many people|drained|introver\w*|peopled out)\b/i, 'company', 'time alone'],
  SN: [/\b(practical\w*|details?|facts?|routine|step by step|hands[- ]on|realistic\w*|specific\w*)\b/i, /\b(ideas?|theor(?:y|ies)|imagin\w*|what if|meaning\w*|patterns?|concepts?|possibilit\w*|future|metaphor\w*|curious|wonder(?:ing)?)\b/i, 'details and practical things', 'ideas and meaning'],
  TF: [/\b(logic\w*|rational\w*|efficien\w*|evidence|analy[sz]\w*|objective\w*|proof|accura\w*|reasons?|makes? sense|data)\b/i, /\b(love[ds]?|cares?|cared|caring|hurt\w*|kindness|empath\w*|heart|compassion\w*|appreciat\w*|sorry)\b/i, 'reasons and evidence', 'care and hurt'],
}
const STATED = /\b(?:I\W?m|I am|my (?:mbti|type|personality type|personality) is)\s+(?:an?\s+)?([EI][NS][TF][JP])(?:-[AT])?\b/i

// Two sides of days, compared on one value: { a, b, na, nb } or null.
function sides(table, key, value) {
  const yes = table.filter(r => r[key] === 1 && has(r[value])).map(r => r[value]), no = table.filter(r => r[key] === 0 && has(r[value])).map(r => r[value])
  return yes.length >= YOU.side && no.length >= YOU.side ? { yes: mean(yes), no: mean(no), nYes: yes.length, nNo: no.length } : null
}

// A clue: { text, v } where v runs from -1 (first letter) to 1 (second).
function cluesFor(axis, { table, texts, planned, answers }) {
  const out = []
  const add = (text, v, w = 1) => { if (Math.abs(v) >= 0.1) out.push({ text, v: clamp(v), w }) }
  for (const q of QUESTIONS) if (q.axis === axis.id && answers[q.id]) out.push({ text: `You answered “${answers[q.id] === 'a' ? q.a : q.b}”.`, v: answers[q.id] === 'a' ? -1 : 1, w: 3, q: q.id })
  if (WORDS[axis.id]) {
    const [ra, rb, na, nb] = WORDS[axis.id], a = texts.filter(t => ra.test(t.text)).length, b = texts.filter(t => rb.test(t.text)).length
    if (a + b >= YOU.words) add(`You wrote about ${nb} in ${plural(b, 'entry').replace('entrys', 'entries')} and about ${na} in ${a}.`, (b - a) / (a + b))
  }
  const rate = (key) => { const d = table.filter(r => has(r[key])); return d.length >= 10 ? { n: d.filter(r => r[key] === 1).length, of: d.length } : null }
  if (axis.id === 'EI') {
    for (const [value, name] of [['energy', 'energy'], ['mood', 'mood']]) {
      const s = sides(table, 'people', value)
      if (s && Math.abs(s.yes - s.no) >= 0.3) add(`Your logged ${name} averaged ${one(s.yes)} of 5 on ${s.nYes} days with someone named and ${one(s.no)} on ${s.nNo} days without.`, (s.no - s.yes) / 0.8, 2)
    }
    const p = rate('people')
    if (p && p.n >= 3) add(`Someone was named in what you logged on ${p.n} of ${p.of} days.`, (0.4 - p.n / p.of) * 1.5, 0.7)
  }
  if (axis.id === 'SN') {
    // Ideas, learning and stories against hands-on things.
    const a = rate('handsOn'), b = rate('ideas')
    if (a && b && a.n + b.n >= 10) add(`Learning, writing or making things came up on ${b.n} of ${b.of} days, and hands-on things like cooking, cleaning or fixing on ${a.n}.`, (b.n - a.n) / (a.n + b.n), 0.6)
  }
  if (axis.id === 'TF') {
    const a = rate('did:learning'), p = texts.filter(t => /\b(help\w*|unfair|fair(?:ness)?|kind(?:ness)?|respect\w*|friends?|family)\b/i.test(t.text)).length, w = texts.filter(t => /\b(goals?|achiev\w+|productive|efficien\w*|results?|solve[ds]?|figure[ds]? out)\b/i.test(t.text)).length
    if (a && p + w >= YOU.words) add(`You wrote about people and fairness in ${p} entries, and about goals and solving things in ${w}.`, (p - w) / (p + w))
  }
  if (axis.id === 'JP') {
    if (planned.of >= 20) { const s = planned.ahead / planned.of; add(`Of ${planned.of} finished things you added yourself, ${planned.ahead} were in Bloom before they started.`, (0.5 - s) * 1.6, 0.6) }
    for (const [key, say] of [['wake', 'first used your phone'], ['bed', 'last used your phone']]) {
      const v = table.map(r => r[key]).filter(has)
      if (v.length < 14) continue
      const lo = quant(v, 0.25), hi = quant(v, 0.75)
      add(`Half your days, you ${say} between ${clock(lo)} and ${clock(hi)}, a ${dur(hi - lo)} spread.`, (hi - lo - 105) / 90, 0.7)
    }
  }
  return out
}

export function typeOf(input) {
  const { texts = [], picks = {}, answers = {} } = input
  const said = [...texts].sort((x, y) => y.at - x.at).map(t => STATED.exec(t.text)?.[1]?.toUpperCase()).find(Boolean) || ''
  const axes = AXES.map((axis, i) => {
    const clues = cluesFor(axis, { ...input, answers })
    if (said) clues.unshift({ text: `You described yourself as ${said}.`, v: said[i] === axis.a ? -1 : 1, w: 5 })
    const w = clues.reduce((n, c) => n + c.w, 0)
    let lean = w ? clamp(clues.reduce((n, c) => n + c.v * c.w, 0) / Math.max(w, 2)) : 0
    const picked = picks[axis.id] === axis.a || picks[axis.id] === axis.b ? picks[axis.id] : ''
    const guess = Math.abs(lean) >= YOU.settle ? (lean < 0 ? axis.a : axis.b) : ''
    if (picked) lean = picked === axis.a ? -1 : 1
    const letter = picked || guess
    const with_ = clues.filter(c => (c.v < 0 ? axis.a : axis.b) === letter).length
    const sure = picked ? 'your pick' : !letter ? 'not settled' : Math.abs(lean) >= 0.5 && with_ >= 2 ? 'clear lean' : Math.abs(lean) >= 0.3 ? 'lean' : 'slight lean'
    return { ...axis, lean, letter, name: letter ? (letter === axis.a ? axis.nameA : axis.nameB) : `${axis.nameA} or ${axis.nameB}`, guess, picked, sure,
      clues: [...clues].sort((x, y) => y.w * Math.abs(y.v) - x.w * Math.abs(x.v)).map(c => ({ text: c.text, side: c.v < 0 ? axis.a : axis.b })) }
  })
  // One question at a time, about the letter Bloom knows least. None once every
  // letter is a pick or at least a lean.
  const open = axes.filter(x => !x.picked && Math.abs(x.lean) < 0.3).sort((x, y) => Math.abs(x.lean) - Math.abs(y.lean))
  let question = null
  for (const x of open) { question = QUESTIONS.find(q => q.axis === x.id && !answers[q.id]) || null; if (question) break }
  return { letters: axes.map(x => x.letter || '?').join(''), known: axes.filter(x => x.letter).length, axes, question }
}

// ── Everything else ───────────────────────────────────────────
const line = (id, text, basis) => ({ id: 'me:' + id, text, basis })
const top = (m, n, min) => [...m].filter(([, c]) => c >= min).sort((x, y) => y[1] - x[1] || String(x[0]).localeCompare(String(y[0]))).slice(0, n)
const HANDS = /\b(cook\w*|bak(?:e|ing)|clean\w*|laundry|dishes|fix(?:ed|ing)?|repair\w*|organi[sz]\w*|garden\w*|groceries|assembl\w*)\b/i

function goesFor({ genres, plays, sessions, entries, stops, from, now }) {
  const out = [], days = Object.entries(genres || {}).filter(([k, d]) => k >= from && d?.total)
  const g = new Map()
  for (const [, d] of days) for (const [name, n] of Object.entries(d.by || {})) if (n >= 2) g.set(name, (g.get(name) || 0) + 1)
  const gs = top(g, 3, 3)
  if (gs.length) out.push(line('music', `Music: ${list(gs.map(x => x[0]))}.`, `The genres that came up on the most days, of ${plural(days.length, 'day')} with music recorded.`))
  const artists = new Map(), recent = (plays || []).filter(p => p?.at >= now - YOU.days * DAY)
  for (const p of recent) if (p.artist) artists.set(p.artist, (artists.get(p.artist) || 0) + 1)
  const as = top(artists, 3, 5)
  if (as.length) out.push(line('artists', `Most played: ${list(as.map(([n, c]) => `${n} (${c})`))}.`, `${plural(recent.length, 'play')} recorded. The number is plays.`))
  const did = new Map(), names = new Map(), people = new Map()
  for (const e of entries) {
    for (const p of new Set(e.people || [])) people.set(p, (people.get(p) || new Set()).add(e.date))
    const t = nameOf(e.title), k = t.toLowerCase()
    if (!t || NOT_CHOSEN.test(e.title)) continue
    names.set(k, names.get(k) || t); did.set(k, (did.get(k) || new Set()).add(e.date))
  }
  const count = (m) => new Map([...m].map(([k, s]) => [k, s.size]))
  const ds = top(count(did), 4, 3)
  if (ds.length) out.push(line('did', `What you keep coming back to: ${list(ds.map(([k, n]) => `${names.get(k)} (${n})`))}.`, 'Finished or logged most often. The number is days. Rides, doses and Work are left out.'))
  const ps = top(count(people), 3, 2)
  if (ps.length) out.push(line('people', `Named most in what you do: ${list(ps.map(([n, c]) => `${n} (${c})`))}.`, 'The number is days. Only people named in a task or log count.'))
  const at = new Map()
  for (const s of stops) { const n = String(s?.name || '').split(',')[0].trim(); if (n && !s.trip && !/^(home|work|somewhere else)$/i.test(n) && s.start >= now - YOU.days * DAY) at.set(n, (at.get(n) || new Set()).add(dayKey(s.start))) }
  const hs = top(count(at), 3, 3)
  if (hs.length) out.push(line('places', `Where you are most, besides home: ${list(hs.map(([n, c]) => `${n} (${c})`))}.`, 'From your phone’s check-ins. The number is days.'))
  const watch = new Map(); let mins = 0
  for (const x of sessions) if (x.s >= now - 28 * DAY && isVideoApp(x.app)) { const m = (x.e - x.s) / 60000; watch.set(x.app, (watch.get(x.app) || 0) + m); mins += m }
  const ws = top(watch, 2, 60)
  if (ws.length) out.push(line('watch', `For shows and videos: ${list(ws.map(([n, m]) => `${n}, about ${dur(m)}`))}.`, 'Phone use over the last 28 days.'))
  return out
}

function bodyLines({ table, health }) {
  const out = [], q = table.map(r => r.quiet).filter(has)
  if (q.length >= 7) out.push(line('quiet', `Your phone is usually quiet overnight for ${dur(quant(q, 0.5))}.`, `${plural(q.length, 'night')}. Half fell between ${dur(quant(q, 0.25))} and ${dur(quant(q, 0.75))}. It’s the most sleep there was room for, not sleep itself.`))
  for (const c of (health?.physical || []).filter(x => !x.good && x.days >= 2).slice(0, 3))
    out.push(line('fx-' + slug(c.id), `${c.name}: logged on ${plural(c.days, 'day')}${c.usual ? `, mostly ${inPart(c.usual)}` : ''}.`, [c.intensity ? `Rated ${c.intensity.avg} on average, ${c.intensity.peak} at most.` : '', ...c.with.map(w => w.line)].filter(Boolean).join(' ') || 'From the symptoms you logged. Other days are unknown.'))
  const moved = table.filter(r => has(r.moved)), on = moved.filter(r => r.moved === 1).length
  if (moved.length >= 14 && on >= 2) out.push(line('moved', `Exercise was logged on ${on} of ${plural(moved.length, 'day')}, about ${one(on / moved.length * 7)} a week.`, 'Days with nothing logged at all are left out.'))
  for (const [k, n] of [['energy', 'energy'], ['body', 'physical health']]) { const v = table.map(r => r[k]).filter(has); if (v.length >= 5) out.push(line('avg-' + k, `Your logged ${n} averages ${one(mean(v))} of 5.`, `${plural(v.length, 'day')} with it logged.`)) }
  const due = (health?.meds || []).reduce((n, m) => n + m.due, 0), taken = (health?.meds || []).reduce((n, m) => n + m.taken, 0)
  if (due >= 7) out.push(line('meds', `Meds: ${taken} of ${due} doses marked taken.`, 'The rest were marked skipped or never answered, so some may have been taken.'))
  return out
}

function habitLines({ table, sessions, now }) {
  const out = []
  for (const [key, say] of [['wake', 'You usually first pick up your phone around'], ['bed', 'You usually put it down around']]) {
    const v = table.map(r => r[key]).filter(has)
    if (v.length < 7) continue
    const wk = table.filter(r => !r.weekend).map(r => r[key]).filter(has), we = table.filter(r => r.weekend).map(r => r[key]).filter(has)
    const gap = wk.length >= 5 && we.length >= 4 ? quant(we, 0.5) - quant(wk, 0.5) : 0
    out.push(line(key, `${say} ${clock(quant(v, 0.5))}${Math.abs(gap) >= 30 ? `, ${dur(Math.abs(gap))} ${gap > 0 ? 'later' : 'earlier'} on weekends` : ''}.`, `${plural(v.length, 'day')}. Half fell between ${clock(quant(v, 0.25))} and ${clock(quant(v, 0.75))}.`))
  }
  const phone = table.map(r => r.phone).filter(has)
  if (phone.length >= 7) out.push(line('phone', `A usual day has ${dur(quant(phone, 0.5))} on your phone.`, `${plural(phone.length, 'day')} recorded.`))
  // The first app of the morning, by day.
  const first = new Map()
  for (const x of [...sessions].sort((a, b) => a.s - b.s)) { const h = new Date(x.s).getHours(), k = dayKey(x.s); if (x.app && h >= 4 && h < 14 && x.s >= now - 28 * DAY && !first.has(k)) first.set(k, x.app) }
  const c = new Map(); for (const a of first.values()) c.set(a, (c.get(a) || 0) + 1)
  const [f] = top(c, 1, 4)
  if (f && first.size >= 7 && f[1] / first.size >= 0.3) out.push(line('first', `${f[0]} is the app you open first most often.`, `${f[1]} of the last ${first.size} mornings recorded.`))
  const wd = Array.from({ length: 7 }, (_, d) => table.filter(r => has(r.done) && new Date(r.date + 'T12:00:00').getDay() === d).map(r => r.done)).map((a, d) => ({ d, n: a.length, v: a.length ? mean(a) : 0 })).filter(x => x.n >= 3).sort((x, y) => y.v - x.v)
  const day = (d) => new Date(2026, 1, 1 + d, 12).toLocaleDateString('en-US', { weekday: 'long' })
  if (wd.length >= 5 && wd[0].v - wd[wd.length - 1].v >= 1.5) out.push(line('weekday', `${day(wd[0].d)}s are your fullest: about ${Math.round(wd[0].v)} things finished or logged. ${day(wd[wd.length - 1].d)}s are lightest, about ${Math.round(wd[wd.length - 1].v)}.`, 'Averages over days with something logged.'))
  return out
}

function capacityLines({ table, health, doneAt, lengths, today }) {
  const out = [], before = table.filter(r => r.date < today)
  // Today first: last night against your own nights, and what followed those.
  const nights = before.map(r => r.quiet).filter(has), last = table.find(r => r.date === today)?.quiet
  if (nights.length >= 12 && has(last)) {
    const cut = quant(nights, 0.33), short = before.filter(r => has(r.quiet) && r.quiet <= cut), rest = before.filter(r => has(r.quiet) && r.quiet > cut)
    const e = [short, rest].map(rs => rs.map(r => r.energy).filter(has))
    if (last <= cut) {
      const tell = e[0].length >= YOU.side && e[1].length >= YOU.side && mean(e[1]) - mean(e[0]) >= 0.3
      out.push(line('today', `Today may hold less than usual. Your phone was quiet for ${dur(last)} last night${tell ? `, and after nights that short your logged energy averaged ${one(mean(e[0]))} of 5, against ${one(mean(e[1]))}` : `, shorter than two thirds of your nights`}.`, tell ? `${e[0].length} days after shorter nights, ${e[1].length} after longer ones.` : 'Your records don’t show yet whether short nights change your energy.'))
    }
  }
  const done = before.map(r => r.done).filter(has)
  const mid = Math.round(quant(done.length ? done : [0], 0.5)), full = Math.round(quant(done.length ? done : [0], 0.85))
  if (done.length >= 10 && full > mid) out.push(line('load', `A usual day holds about ${plural(mid, 'finished or logged thing')}. A full one holds ${full} or more.`, `${plural(done.length, 'day')} with something logged. Steps you tick off inside a task count too.`))
  if (done.length >= 20) {
    const cut = quant(done, 0.75), next = new Map(table.map(r => [r.date, r])), a = [], b = []
    for (const r of before) { if (!has(r.done)) continue; const n = next.get(dayKey(new Date(r.date + 'T12:00:00').getTime() + DAY)); if (has(n?.energy)) (r.done > cut ? a : b).push(n.energy) }
    if (a.length >= YOU.side && b.length >= YOU.side && Math.abs(mean(a) - mean(b)) >= 0.3) out.push(line('after-full', `The day after a full one, your logged energy averages ${one(mean(a))} of 5, against ${one(mean(b))} after other days.`, `${a.length} days after a full one, ${b.length} after others.`))
  }
  if (doneAt.length >= 20) {
    const by = Array(24).fill(0); for (const h of doneAt) by[h]++
    let best = 5; for (let h = 5; h <= 21; h++) if (by[h] + by[h + 1] + by[h + 2] > by[best] + by[best + 1] + by[best + 2]) best = h
    const n = by[best] + by[best + 1] + by[best + 2]
    if (n / doneAt.length >= 0.25) out.push(line('hours', `You start the most between ${clock(best * 60)} and ${clock((best + 3) * 60)}.`, `${n} of ${doneAt.length} finished things with a start time.`))
  }
  if (lengths.length >= 12) out.push(line('stretch', `One thing usually holds you for ${dur(quant(lengths, 0.5))}.${quant(lengths, 0.85) >= quant(lengths, 0.5) * 1.25 ? ` A long stretch is ${dur(quant(lengths, 0.85))} or more.` : ''}`, `${plural(lengths.length, 'finished thing')} with a length. Rides, doses and Work are left out.`))
  const parts = Object.entries(health?.mood?.byPart || {}).filter(([, x]) => x.n >= 3).sort((x, y) => y[1].avg - x[1].avg)
  if (parts.length >= 2 && parts[0][1].avg - parts[parts.length - 1][1].avg >= 0.3) out.push(line('part', `Your mood is logged highest ${inPart(parts[0][0])}, at ${parts[0][1].avg} of 5, and lowest ${inPart(parts[parts.length - 1][0])}, at ${parts[parts.length - 1][1].avg}.`, parts.map(([k, x]) => `${k}: ${x.n}`).join(', ') + ' moods logged.'))
  const fs = (health?.mood?.feelings || []).slice(0, 3).filter(f => f.n >= 3)
  if (fs.length) out.push(line('feelings', `The feelings you tag most: ${list(fs.map(f => `${f.name} (${f.n})`))}.`, `${plural(health.mood.count, 'mood')} logged.`))
  return out
}

//   table: lib/scientist.js dayTable()   texts: writings()   health: healthProfile()
//   answers, picks: what you told it (see the top)
export function youProfile({ table = [], texts = [], health = null, entries = [], plays = [], genres = {}, sessions = [], placeStops = [], data = {}, timeLogs = [], answers = {}, picks = {}, today, now = Date.now() } = {}) {
  const from = dayKey(new Date(today + 'T12:00:00').getTime() - (YOU.days - 1) * DAY)
  const inTime = (k) => k >= from && k <= today
  // Someone you walk or feed is a pet, so not counted as company.
  const pets = new Set(entries.map(e => /^(?:[Qq]uick |[Mm]orning |[Nn]ight )?(?:[Ww]alk(?:ed|ing)?|[Ff]eed|[Ff]ed|[Ff]eeding) (?:with )?([A-Z][a-z]+)/.exec(e?.title || '')?.[1]).filter(Boolean))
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
      { id: 'capacity', name: 'Energy and attention', lines: capacityLines({ table: rows, health, doneAt, lengths, today }) },
      { id: 'habits', name: 'Your habits', lines: habitLines({ table: rows, sessions, now }) },
      { id: 'body', name: 'Your body', lines: bodyLines({ table: rows, health }) },
      { id: 'likes', name: 'What you go for', lines: goesFor({ genres, plays, sessions, entries: mine, stops: placeStops, from, now }) },
    ].filter(s => s.lines.length),
  }
}
