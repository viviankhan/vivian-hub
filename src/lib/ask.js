// src/lib/ask.js
// ─────────────────────────────────────────────────────────────
// Answer a question about anything recorded in Bloom, from the records
// themselves. No outside service: it reads the question for WHEN (a time
// window), WHAT KIND of answer is wanted (how many, how long, when last, when
// first, how was my mood, what did I do), and WHAT ABOUT (the remaining
// words), then counts through the same index search uses.
//
//   answer(question, { rows, records, findings, now })
//     rows:     lib/searchIndex.js buildIndex() output (each may carry `mins`)
//     records:  lib/study.js dayRecords()
//     findings: lib/study.js findings()
//   → { text, rows, window }   text is a sentence; rows are what it rests on
//
// Pure: tests/ask.test.mjs.
// ─────────────────────────────────────────────────────────────
import { rated } from './ratingWords.js'
import { searchIndex } from './searchIndex.js'

const DAY = 86400000
const key = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const nice = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const dur = (m) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)}h ${Math.round(m % 60)}m`)

// The time window a question names → { from, to, label, rest } (rest: the question without it).
export function timeWindow(q, now = Date.now()) {
  let s = ' ' + String(q || '').toLowerCase().replace(/[?!.,]/g, ' ') + ' '
  const today = key(now), back = (n) => key(now - n * DAY)
  const take = (re, w) => { if (re.test(s)) { s = s.replace(re, ' '); return w } return null }
  const dow = new Date(now).getDay(), monday = back((dow + 6) % 7)
  const w = take(/\btoday\b/, { from: today, to: today, label: 'today' })
    || take(/\byesterday\b/, { from: back(1), to: back(1), label: 'yesterday' })
    || take(/\bthis week\b/, { from: monday, to: today, label: 'this week' })
    || take(/\blast week\b/, { from: key(new Date(monday + 'T12:00:00').getTime() - 7 * DAY), to: key(new Date(monday + 'T12:00:00').getTime() - DAY), label: 'last week' })
    || take(/\bthis month\b/, { from: today.slice(0, 8) + '01', to: today, label: 'this month' })
    || (() => { const m = /\b(?:last|past) (\d{1,3}) days?\b/.exec(s); if (!m) return null; s = s.replace(m[0], ' '); return { from: back(Number(m[1]) - 1), to: today, label: `the last ${m[1]} days` } })()
    || (() => { const m = new RegExp(`\\b(?:in |during )?(${MONTHS.join('|')})\\b`).exec(s); if (!m) return null; s = s.replace(m[0], ' '); const mi = MONTHS.indexOf(m[1]); let y = new Date(now).getFullYear(); if (mi > new Date(now).getMonth()) y--; const mm = String(mi + 1).padStart(2, '0'); return { from: `${y}-${mm}-01`, to: `${y}-${mm}-31`, label: m[1][0].toUpperCase() + m[1].slice(1) } })()
  return { ...(w || { from: null, to: null, label: '' }), rest: s.trim() }
}

const STOP = new Set(('a an the i me my mine did do does was were is are am be been have has had it its to of in on at for with and or but not no so that this these those there here what when where which who whom whose why how many much long often times time last first ever any about tell show give list find all every each day days week weeks did i you your yours bloom please can could would should will just really total spent spend take took get got go went mention mentioned said say wrote write noted note logged log recorded record appear appears come came up had having').split(' '))
export function keywords(text) { return String(text || '').toLowerCase().replace(/[^a-z0-9γβα' -]+/g, ' ').split(/\s+/).map(w => w.replace(/^'+|'+$/g, '')).filter(w => w.length > 1 && !STOP.has(w)) }

// ── Who, or what, affects you ─────────────────────────────────
// "Who affects me badly", "what helps my mood", "does Sam bring me down". It's the same look at
// your days that tapping a mood on Insights gives (lib/around.js), with only the people, or only the
// one named, when that's what is asked. It says what goes together, never that someone caused it, and
// one that shuffled days would give about as often is said to be that.
//   around(what, only) → lib/around.js around()   → the answer, or null when it's another question
const ACTS = /\b(affect(?:s|ed|ing)?|impact(?:s|ed|ing)?|influenc(?:e|es|ed|ing)|mak(?:e|es|ing)|made|bring(?:s|ing)?|brought|get(?:s|ting)?|put(?:s|ting)?|drain(?:s|ed|ing)?|upset(?:s|ting)?|hurt(?:s|ing)?|stress(?:es|ed|ing)?|help(?:s|ed|ing)?|cheer(?:s|ed|ing)?|lift(?:s|ed|ing)?|lower(?:s|ed|ing)?|rais(?:e|es|ed|ing)|improv(?:e|es|ed|ing)|worsen(?:s|ed|ing)?|ruin(?:s|ed|ing)?|calm(?:s|ed|ing)?|good|bad|go(?:es)? with)\b/
const DOWNS = /\b(bad|badly|worse|worst|negative(?:ly)?|down|sad(?:der)?|low(?:er|ers|ered|ering|est)?|unhappy|upset(?:s|ting)?|anxious|angry|mad|miserable|awful|terrible|horrible|like shit|drain(?:s|ed|ing)?|tired|hurt(?:s|ing)?|stress(?:es|ed|ing)?|worsen(?:s|ed|ing)?|ruin(?:s|ed|ing)?)\b/
const UPS = /\b(good|well|better|best|positive(?:ly)?|up|happy|happier|happiest|high(?:er|est)?|great|calm(?:s|er|ed|ing)?|help(?:s|ed|ing)?|cheer(?:s|ed|ing)?|lift(?:s|ed|ing)?|rais(?:e|es|ed|ing)|improv(?:e|es|ed|ing))\b/
const AFFECT_WORDS = /^(people|person|anyone|anybody|someone|somebody|everyone|thing|things|stuff|does|most|more|less|really|usually|actually|tend|tends|like|shit|moods?|energy|body|physically|mentally|emotionally|feel|feeling|life|day|days|days'|way|around|being|hanging|out|spend|spending)$/
export function affectAnswer(question, around) {
  const low = ' ' + String(question || '').toLowerCase().replace(/[’]/g, "'").replace(/[?!.,]/g, ' ') + ' '
  if (!ACTS.test(low) || !/\b(me|my)\b/.test(low) || !/^\s*(who|whom|what|which|does|do|is|are)\b/.test(low) || /\bwhat (?:did|do|have|should|can|could) i\b/.test(low) || timeWindow(low).from) return null
  const left = keywords(low.replace(new RegExp(ACTS, 'g'), ' ').replace(new RegExp(DOWNS, 'g'), ' ').replace(new RegExp(UPS, 'g'), ' ')).filter(w => !AFFECT_WORDS.test(w))
  const who = /^\s*(who|whom)\b/.test(low) || /\b(which|what) (people|person)\b/.test(low), open = /^\s*(who|whom|what|which)\b/.test(low)
  // Words left over in "who helps me with chemistry" make it a question about something else. In "does Sam bring me down" they're who.
  if (open ? left.length : !left.length) return null
  const what = /\b(energy|tired|drain\w*)\b/.test(low) ? 'energy' : /\b(body|physically)\b/.test(low) ? 'body' : 'mood', word = { mood: 'moods', energy: 'energy', body: 'days your body felt' }[what]
  let looked = 0
  const about = (key, name) => { const n = String(name || key).toLowerCase(), yes = open ? !who || key.startsWith('with:') : left.every(w => n.includes(w)); if (yes) looked++; return yes }
  const found = around(what, about)
  if (!found?.days) return { text: `There aren’t any rated days to go by yet.`, rows: [] }
  const down = DOWNS.test(low), up = !down && UPS.test(low), all = [...found.more, ...found.less].sort((a, b) => b.size - a.size), side = !open || (!down && !up) ? all : down ? found.less : found.more
  // Found by an earlier check, or rare even after counting everyone looked at. The rest could be chance.
  const sure = side.filter(f => f.stage === 'held' || f.stage === 'checking' || f.p * Math.max(1, found.compared) <= .1), loose = side.filter(f => !sure.includes(f))
  const rows = [...sure, ...loose].slice(0, 5).map(f => ({ title: f.name, date: '', kind: sure.includes(f) ? (f.stage === 'held' ? 'Keeps showing up' : 'Early pattern') : 'Could be chance', body: `${f.text} From ${f.nWith} days with it and ${f.nWithout} without.` }))
  const level = open && (down || up) ? `${down ? 'lower' : 'better'} ` : '', known = ' Bloom only knows who and what you log or write about.'
  if (sure.length) return { text: `${sure.slice(0, 2).map(f => f.text).join(' ')} They go together in your records. That doesn’t show why.`, rows }
  if (!open) return { text: !looked || !found.compared ? `“${left.join(' ')}” hasn’t come up on enough rated days to say.${known}` : loose.length ? `Nothing clear. ${loose[0].text} That could still be chance.` : `No clear difference in your ${what === 'body' ? 'body ratings' : what} either way.`, rows }
  if (!found.compared) return { text: `No ${who ? 'one has' : 'thing has'} come up on enough rated days to say.${known}`, rows: [] }
  return { text: `${who ? 'No one' : 'Nothing'} clearly goes with ${level}${word} in your records.${rows.length ? ' These lean that way, but could still be chance.' : ''}${known}`, rows }
}

export function answer(question, { rows = [], records = [], findings = [], now = Date.now() } = {}) {
  const q = String(question || '').trim()
  if (!q) return { text: '', rows: [] }
  const low = ' ' + q.toLowerCase() + ' '
  const win = timeWindow(q, now)
  const inWin = (date) => (!win.from ? true : !!date && date >= win.from && date <= win.to)
  const when = win.label ? ` ${/^(today|yesterday|this|last|the)/.test(win.label) ? '' : 'in '}${win.label}` : ''

  // How was my mood / how did I feel.
  if (/\b(mood|feel|feeling|felt)\b/.test(low) && !/\bwhen did\b/.test(low)) {
    const days = records.filter(r => inWin(r.date) && r.mood != null)
    if (!days.length) return { text: `No mood was logged${when}.`, rows: [] }
    const vals = days.map(r => r.mood), avg = vals.reduce((a, b) => a + b, 0) / vals.length
    const lo = days.reduce((a, r) => (r.mood < a.mood ? r : a)), hi = days.reduce((a, r) => (r.mood > a.mood ? r : a))
    return { text: `Your mood${when} was ${rated(avg)} on average over ${days.length} day${days.length === 1 ? '' : 's'} with a check-in. ${hi.mood - lo.mood >= 0.5 ? `Lowest on ${nice(lo.date)} (${rated(lo.mood)}), highest on ${nice(hi.date)} (${rated(hi.mood)}).` : 'It stayed about the same.'}`, rows: rows.filter(r => r.kind === 'Check-in' && inWin(r.date)).slice(0, 8) }
  }
  // What Bloom has found, by topic.
  const topic = [[/\b(wake|woke|get up|got up|morning)\b/, ['wake', 'wake-week', 'night-wake', 'morning-slip']], [/\b(sleep|slept|bed|bedtime)\b/, ['sleep', 'bed']], [/\b(phone|screen)\b/, ['phone', 'low-phone']], [/\b(arrive|arrived|get to work|got to work)\b/, ['arrive']], [/\b(skip|miss|missed|slip|follow through)\b/, ['skip', 'follow', 'morning-slip', 'night-miss']]]
  const kw = keywords(win.rest)
  if (/\b(usually|normally|typically|tend|on average|average|pattern)\b/.test(low) || (kw.length <= 2 && !win.from && /^\s*(when|how much|how long|how often) do i\b/.test(low))) {
    const hit = topic.find(([re]) => re.test(low))
    const fs = hit ? findings.filter(f => hit[1].includes(f.id)) : []
    if (fs.length) return { text: fs.map(f => `${f.text} That’s from ${f.basis}.`).join(' '), rows: [] }
  }
  // What did I do on a day.
  if (win.from && win.from === win.to && (kw.length === 0 || /\bwhat (did|was|happened)\b/.test(low))) {
    const day = rows.filter(r => r.date === win.from)
    const rec = records.find(r => r.date === win.from)
    const bits = []
    if (rec?.wake != null) bits.push(`first on your phone at ${fmt(rec.wake)}`)
    if (rec?.arrive != null) bits.push(`at work by ${fmt(rec.arrive)}`)
    if (rec?.phone != null) bits.push(`${dur(rec.phone)} on the phone`)
    if (rec?.mood != null) bits.push(`mood ${rated(rec.mood)}`)
    if (rec?.planned) bits.push(`${rec.planned - rec.missed} done${rec.missed ? `, ${rec.missed} you didn’t get to` : ''}`)
    return { text: day.length || bits.length ? `${win.label[0].toUpperCase() + win.label.slice(1)}: ${bits.join(', ') || 'no phone or mood records'}. ${day.length} thing${day.length === 1 ? '' : 's'} recorded that day.` : `Nothing is recorded for ${win.label}.`, rows: day.slice(0, 12) }
  }
  // Everything else is about something: find it, then count the way that was asked.
  if (!kw.length) return { text: 'Ask about something you recorded: a task, a person, a place, a thought, a mood, a condition. Add "last week" or "in November" to narrow it.', rows: [] }
  // "migraines" should find "Migraine": if the words as typed find nothing, try them without a plural s.
  const look = (words) => searchIndex(rows, words.join(' '), { limit: 500 }).filter(r => inWin(r.date) || (!win.from))
  let found = look(kw)
  if (!found.length) { const single = kw.map(w => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)); if (single.join() !== kw.join()) found = look(single) }
  const about = `“${kw.join(' ')}”`
  if (!found.length) return { text: `Nothing recorded matches ${about}${when}.`, rows: [] }
  const dated = found.filter(r => r.date).sort((a, b) => a.date.localeCompare(b.date))
  const show = [...found].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 8)
  if (/\bhow (long|much time)\b|\btotal time\b|\bhours\b/.test(low)) {
    const timed = found.filter(r => r.mins > 0)
    const total = timed.reduce((a, r) => a + r.mins, 0)
    return { text: timed.length ? `${dur(total)} across ${timed.length} recorded time${timed.length === 1 ? '' : 's'} matching ${about}${when}.` : `${found.length} thing${found.length === 1 ? '' : 's'} match ${about}${when}, but none has a length recorded.`, rows: show }
  }
  if (/\b(last time|when did i last|most recent|latest)\b/.test(low) && dated.length) return { text: `The last time ${about} appears is ${nice(dated.at(-1).date)}: ${dated.at(-1).title.replace(/[.\s]+$/, '')}.`, rows: show }
  if (/\b(first time|when did i first|earliest|start(ed)?)\b/.test(low) && dated.length) return { text: `The first time ${about} appears is ${nice(dated[0].date)}: ${dated[0].title.replace(/[.\s]+$/, '')}.`, rows: [...dated].slice(0, 8) }
  const kinds = [...found.reduce((m, r) => m.set(r.kind, (m.get(r.kind) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k.toLowerCase()}${n === 1 ? '' : 's'}`)
  const span = dated.length > 1 ? `, from ${nice(dated[0].date)} to ${nice(dated.at(-1).date)}` : dated.length === 1 ? `, on ${nice(dated[0].date)}` : ''
  return { text: `${about} appears ${found.length} time${found.length === 1 ? '' : 's'}${when} (${kinds.slice(0, 4).join(', ')})${span}.`, rows: show }
}
function fmt(mins) { const m = Math.round(mins), h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }
