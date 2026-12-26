// "How did your qualifying exam go?" Vivian (2026-12-26): "naturally seeing
// salient stuff like that could prompt a follow up question about how I
// performed on the exam intermittently until an answer is given", and then:
// "don't manufacture that sort of thing, bloom should be sensing when it's good
// to ask and organically asking".
//
// So there is no timetable. What to ask about comes from what she recorded: an
// exam or an interview, or a one-off she had feelings about beforehand, that day or the next. Before asking
// it looks for the answer in everything written since. When to ask comes from
// the moment: she just checked in or wrote, she brought it up again, her mood
// has moved since, another one is coming, or she's free. Never in the middle of
// something, late at night, or just after a rough mood. Each time it goes
// unanswered it takes more of an opening to ask again.
//
//   nextFollowUp({ events, texts, notes, asked, checkins, plan, now }) → { key, id, date, title, from, quote } | null
//     events: [{ id, date, title, end (ms), off }]
//     repeats: the names of what repeats
//     texts:  [{ date, at, text }]     everything you wrote
//     notes:  the day notes, by `${date}_${id}`
//     asked:  { [key]: { at, asks, answered, closed } }   closed: she put it away with ×
//     checkins: [{ ts, mood }]   plan: today's [{ s, e, done, block }]
//     from:   'calendar', or 'wrote' with `date` the last day you wrote about it
//     quote:  { date, text } what you wrote about it before
//
// Pure: no clock, no storage. tests/followUp.test.mjs.
// Vivian (2026-12-26), of a quiz: "look at the date and like, I don't even remember that". So it's asked while it's
// fresh (days: first, or quiz for a quiz), and only words from that week (quote) are shown with it.
export const FOLLOW = { first: 7, quiz: 2, quote: 7, small: 1, usual: 4, wrote: 2, after: 60 * 60000, just: 45 * 60000, open: 60 * 60000, need: 2, from: 8, to: 23 }

const NAMED = 'exams?|midterms?|finals|quiz(?:zes)?|quals?|orals?|mcat|gre|lsat|interviews?|presentations?|defen[cs]e|viva|auditions?|recitals?|talk|poster session|competitions?|tournaments?|race|marathon|(?:road|driving|chem\\w*|math|biology|physics|history) test'
const BIG = new RegExp(`\\b(?:${NAMED})\\b`, 'i')
// Getting ready for one, or a different thing with the same word in it.
const NOT = /\b(study(ing)?|prep\w*|practi[cs]e|practicing|review\w*|revis\w*|register\w*|registration|schedul\w*|sign up|apply|book|buy|email|call|pay|cards?|anki|notes?|eye exam|physical exam|breast exam|pelvic exam|blood|slides|draft|rehears\w*|small talk|race (?:to|against)|talk (?:to|with|about))\b/i
const RESULT = /\b(went|passed|failed|bombed|aced|nailed|scored?|results?|done|over|finished|finally|survived|got (?:an?|the|through|in)|didn[’']t go|did (?:well|badly|bad|ok|okay|great|good|fine|terrible))\b/i
const AHEAD = /\b(tomorrow|tonight|next|upcoming|before|until|will|going to|gonna|worried|nervous|if i|hope|soon|studying|prep\w*|can[’']?t wait|when (?:it|this)[’']?s)\b/i
// Vivian (2026-12-26), asked "What score did you get on your Dinner + MCAT dinner quiz?": "What". A meal, a walk or a
// tutor session with "quiz" or "MCAT" in its name is studying. The MCAT itself is a title that says only that.
const DAILY = /\b(breakfast|brunch|lunch|dinner|supper|snack|meal|walk\w*|session|tutor\w*|homework|reading)\b/i
const TEST = /\b(mcat|gre|lsat)\b/i
const itself = (title) => !plain(title.split(/\s(?:at|@|in|-|–|—)\s|[:,(]/i)[0]).replace(/\b(mcat|gre|lsat|my|the|take|taking|sit|real|official|actual|exam|test|day|\d+(?:am|pm)?|am|pm)\b/g, '').trim()
export const isBig = (title) => { const t = String(title || ''); return BIG.test(t) && !NOT.test(t) && !DAILY.test(t) && (!TEST.test(t) || itself(t)) }
// Months of getting ready are written about too, so one of those was only taken if she says so.
const TOOK = /\b(took|taken|sat|had|finished|done with|after|survived)\b[^.!?]{0,20}\b(mcat|gre|lsat)\b(?! \w*(?:study|prep|quiz|practi|review|session|tutor|class|walk|reading))/i

const FEEL = /\b(worried|worry|nervous|anxious|scared|afraid|dread\w*|stressed|excited|can[’']?t wait|looking forward|big day|hop(?:e|ing)|important)\b/i
const COMMON = /^(with|from|the|and|for|call|meet|meeting|work|time|group|lunch|dinner|appointment|session|class|home|back|new|first|last|make|clean|pick|drop|send|email|check|house|room|week|today|before|after)$/

const key = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const gap = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000)
const plain = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim()
const word = (title) => (title.match(BIG) || [''])[0].toLowerCase()
const wordsOf = (title) => word(title) ? [word(title)] : plain(title).split(' ').filter(w => w.length > 3 && !COMMON.test(w))
export const names = (text, title) => { const w = wordsOf(title), s = ` ${plain(text)} `; return w.length > 0 && w.every(x => s.includes(` ${x} `)) }
const parts = (text) => String(text || '').split(/(?<=[.!?])\s+|\n+/)
// A sentence at a time: "worried about the exam. dinner went well" isn't an answer.
const GOT = /\b(passed|failed|scored?|got (?:an?|the) \w+|\d{2,3} ?(?:%|percent|\/|out of|th)|[1-9]\d{2})\b/i
export const isScored = (title) => /\b(exams?|midterms?|finals|quiz(?:zes)?|quals?|orals?|mcat|gre|lsat|test|viva)\b/i.test(title || '')
const told = (texts, title, since) => texts.some(t => t.date >= since && parts(t.text).some(s => names(s, title) && (isScored(title) ? GOT : RESULT).test(s) && !AHEAD.test(s)))
// Something you do regularly isn't an event. Vivian (2026-12-26), asked how her "Bloom dev" went: "I do bloom dev
// regularly that's nothing unique or impactful." It's regular when it repeats, when it's on another day too under
// about the same name, or when you write about it all the time.
export function regular(e, { events = [], texts = [], repeats = [] }) {
  const same = (t) => plain(t) === plain(e.title) || names(t, e.title)
  return repeats.some(same) || events.some(x => x?.title && x.date !== e.date && Math.abs(gap(x.date, e.date)) <= 60 && same(x.title))
    || new Set(texts.filter(t => Math.abs(gap(t.date, e.date)) <= 30 && names(t.text, e.title)).map(t => t.date)).size >= FOLLOW.usual
}
// Did it matter to you? An exam does. Anything else, only a one-off you said you were nervous or excited about that week.
export function mattered(e, texts, events, repeats) {
  // One that repeats, or was on two other days under the same name, is a habit whatever it's called.
  if (isBig(e.title)) { const same = (t) => plain(t) === plain(e.title)
    return !(repeats || []).some(same) && new Set((events || []).filter(x => x?.title && x.date !== e.date && Math.abs(gap(x.date, e.date)) <= 60 && same(x.title)).map(x => x.date)).size < 2 }
  if (NOT.test(e.title) || regular(e, { events, texts, repeats })) return false
  return texts.some(t => t.date <= e.date && t.at < e.end && gap(t.date, e.date) <= 7 && parts(t.text).some(s => names(s, e.title) && FEEL.test(s)))
}
// How good a moment this is. Enough of an opening, less what it has already asked.
export function opening(it, rec, { texts = [], checkins = [], plan = [], events = [], now }) {
  if (rec?.answered || rec?.closed) return -1
  if (rec?.at && now - rec.at >= 0 && now - rec.at < FOLLOW.open) return 99   // it's up now: it stays a while
  if (rec?.at && key(rec.at) === key(now)) return -1
  const h = new Date(now).getHours(), lately = (ms) => now - ms >= 0 && now - ms < FOLLOW.just
  const here = checkins.map(c => ({ at: Date.parse(c.ts), mood: c.mood })).filter(c => Number.isFinite(c.at) && c.at <= now).sort((a, b) => a.at - b.at)
  if (h < FOLLOW.from || h >= FOLLOW.to || here.some(c => lately(c.at) && c.mood <= 2)) return -1
  if (plan.some(p => !p.block && !p.done && p.s <= now && p.e > now)) return -1
  const again = texts.some(t => t.at > Math.max(rec?.at || 0, it.end || 0) && t.at <= now && names(t.text, it.title))
  const free = !plan.some(p => !p.done && p.e > now && p.s < now + 30 * 60000), mean = (l) => l.reduce((n, c) => n + c.mood, 0) / l.length
  const since = here.filter(c => c.mood && c.at >= it.end), usual = here.filter(c => c.mood && c.at < it.end && c.at > it.end - 14 * 86400000)
  return (texts.some(t => lately(t.at)) || here.some(c => lately(c.at)) ? 2 : 0) + (again ? 2 : 0) + (free ? 1 : 0) + (gap(it.date, key(now)) <= 1 ? 1 : 0)
    + (since.length && usual.length > 3 && Math.abs(mean(since) - mean(usual)) >= 1 ? 1 : 0)
    + (word(it.title) && events.some(e => e.end > now && e.end < now + 14 * 86400000 && isBig(e.title) && word(e.title) === word(it.title)) ? 1 : 0) - Math.min(2, rec?.asks || 0)
}
export function nextFollowUp({ events = [], texts = [], notes = {}, asked = {}, checkins = [], plan = [], repeats = [], now }) {
  const today = key(now), found = []
  // She closed one today: another doesn't take its place.
  if (Object.values(asked).some(r => r?.closed && key(r.closed) === today)) return null
  const big = events.filter(e => e && e.title && !e.off && e.end + FOLLOW.after <= now && (/\bquiz/i.test(e.title) ? gap(e.date, today) <= FOLLOW.quiz : isBig(e.title) ? asked[`went:${e.date}_${plain(e.title)}`] || gap(e.date, today) <= FOLLOW.first : gap(e.date, today) <= FOLLOW.small) && mattered(e, texts, events, repeats))
  for (const e of big) {
    const k = `went:${e.date}_${plain(e.title)}`, n = notes[`${e.date}_${e.id}`]
    if (n && (n.score || n.notDone || n.skipped || (isScored(e.title) ? GOT.test(n.text || '') : (n.text || '').trim() || n.mood)) || told(texts, e.title, e.date)) continue
    found.push({ key: k, id: e.id, date: e.date, end: e.end, title: e.title.trim(), from: 'calendar' })
  }
  // Ones only written about: named the same way on two days or more, and none on
  // the calendar for it. When it is isn't known, so the question says so.
  const said = new Map()
  for (const t of texts) if (t.date <= today && gap(t.date, today) <= 42) for (const s of parts(t.text)) if (!NOT.test(s)) for (const m of s.matchAll(new RegExp(`(?:\\b(?:my|the|a|an|for|about)\\s+)?((?:[\\p{L}]+\\s)?)\\b(${NAMED})\\b`, 'giu'))) {
    const lead = plain(m[1]), skip = !lead || /^(my|the|a|an|this|that|for|about|of|to|and|with|in|on|at|after|before|next|big|first|second|last|final|is|was|had|have|today|tomorrow|its|no|another|some|good|bad|our|his|her|their|your)$/.test(lead)
    const name = plain(`${skip || TEST.test(m[2]) ? '' : lead} ${m[2]}`)
    if (!isBig(name) || (TEST.test(name) && !TOOK.test(s)) || (skip && !/mcat|gre|lsat|midterm|quals?|orals?|viva|recital|marathon/.test(name))) continue
    if (!said.has(name)) said.set(name, new Set())
    said.get(name).add(t.date)
  }
  for (const [name, days] of said) {
    const last = [...days].sort().at(-1), k = `went:wrote_${name}`
    if (days.size < (TEST.test(name) ? 1 : FOLLOW.wrote) || (/\bquiz/.test(name) && gap(last, today) > FOLLOW.quiz) || (gap(last, today) < 1) || (!asked[k] && gap(last, today) > FOLLOW.first)) continue
    if (events.some(e => BIG.test(e.title || '') && word(e.title).slice(0, 4) === word(name).slice(0, 4) && !NOT.test(e.title) && gap(last, e.date) >= -21)) continue
    if (told(texts, name, [...days].sort()[0]) || Object.values(notes).some(n => plain(n?.title) === name && (n.score || (n.text || '').trim()))) continue
    found.push({ key: k, id: 'asked-' + name.replace(/ /g, '-'), date: last, end: Math.max(...texts.filter(t => t.date === last).map(t => t.at)), title: name, from: 'wrote' })
  }
  const ctx = { texts, checkins, plan, events, now }
  const it = found.map(f => ({ f, s: opening(f, asked[f.key], ctx) })).filter(x => x.s >= FOLLOW.need).sort((a, b) => b.s - a.s || b.f.date.localeCompare(a.f.date) || a.f.key.localeCompare(b.f.key))[0]?.f
  if (!it) return null
  // Your own words about it from before, to start from.
  const said0 = texts.filter(t => t.at <= it.end && gap(t.date, it.date) <= FOLLOW.quote).sort((a, b) => b.at - a.at).flatMap(t => parts(t.text).filter(s => names(s, it.title) && s.trim().length <= 110).map(s => ({ date: t.date, text: s.trim() })))
  return { ...it, quote: said0[0] || null }
}
