// "How did your qualifying exam go?" Vivian (2026-12-26): "naturally seeing
// salient stuff like that could prompt a follow up question about how I
// performed on the exam intermittently until an answer is given".
//
// One question at a time, for one-off things people come out of with a result:
// an exam, an interview, a talk. It finds them on the calendar, and in what you
// write about. Before asking it looks for the answer in everything you wrote
// since. It asks on the day, then 1, 2, 4 and 7 days on, then weekly, and stops
// when it's answered or you say not to ask.
//
//   nextFollowUp({ events, texts, notes, asked, now }) → { key, id, date, title, from } | null
//     events: [{ id, date, title, end (ms), done, off }]
//     texts:  [{ date, ts, text }]     everything you wrote
//     notes:  the day notes, by `${date}_${id}`
//     asked:  { [key]: { seen: [dates], later, notYet, never, answered } }
//     from:   'calendar', or 'wrote' with `date` the last day you wrote about it
//
// Pure: no clock, no storage. tests/followUp.test.mjs.
export const FOLLOW = { gaps: [1, 2, 4, 7], first: 21, wrote: 2, notYet: 7, after: 60 * 60000 }

const NAMED = 'exams?|midterms?|finals|quiz(?:zes)?|quals?|orals?|mcat|gre|lsat|interviews?|presentations?|defen[cs]e|viva|auditions?|recitals?|talk|poster session|competitions?|tournaments?|race|marathon|(?:road|driving|chem\\w*|math|biology|physics|history) test'
const BIG = new RegExp(`\\b(?:${NAMED})\\b`, 'i')
// Getting ready for one, or a different thing with the same word in it.
const NOT = /\b(study(ing)?|prep\w*|practi[cs]e|practicing|review\w*|revis\w*|register\w*|registration|schedul\w*|sign up|apply|book|buy|email|call|pay|cards?|anki|notes?|eye exam|physical exam|breast exam|pelvic exam|blood|slides|draft|rehears\w*|small talk|race (?:to|against)|talk (?:to|with|about))\b/i
const RESULT = /\b(went|passed|failed|bombed|aced|nailed|scored?|results?|done|over|finished|finally|survived|got (?:an?|the|through|in)|didn[’']t go|did (?:well|badly|bad|ok|okay|great|good|fine|terrible))\b/i
const AHEAD = /\b(tomorrow|tonight|next|upcoming|before|until|will|going to|gonna|worried|nervous|if i|hope|soon|studying|prep\w*|can[’']?t wait|when (?:it|this)[’']?s)\b/i
export const isBig = (title) => BIG.test(title || '') && !NOT.test(title || '')

const key = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const gap = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000)
const plain = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim()
const word = (title) => (title.match(BIG) || [''])[0].toLowerCase()
// A sentence at a time: "worried about the exam. dinner went well" isn't an answer.
const told = (texts, title, since) => texts.some(t => t.date >= since && String(t.text || '').split(/[.!?\n]+/).some(s => new RegExp(`\\b${word(title)}\\b`, 'i').test(s) && RESULT.test(s) && !AHEAD.test(s)))
// Is it one of the days to ask on? A day it was already shown stays one.
export function dueOn(rec, today) {
  if (!rec) return true
  if (rec.never || rec.answered || rec.later === today || (rec.notYet && gap(rec.notYet, today) < FOLLOW.notYet)) return false
  const seen = (rec.seen || []).filter(d => d < today)
  return !seen.length || (rec.seen || []).includes(today) || gap(seen.at(-1), today) >= FOLLOW.gaps[Math.min(seen.length, FOLLOW.gaps.length) - 1]
}
export function nextFollowUp({ events = [], texts = [], notes = {}, asked = {}, now }) {
  const today = key(now), found = []
  const big = events.filter(e => e && e.title && isBig(e.title) && !e.off)
  for (const e of big) {
    const k = `went:${e.date}_${plain(e.title)}`, n = notes[`${e.date}_${e.id}`]
    if (!(e.end + FOLLOW.after <= now) || (!asked[k]?.seen && gap(e.date, today) > FOLLOW.first)) continue
    if (n && ((n.text || '').trim() || n.mood || n.notDone || n.skipped) || told(texts, e.title, e.date)) continue
    found.push({ key: k, id: e.id, date: e.date, title: e.title.trim(), from: 'calendar' })
  }
  // Ones only written about: named the same way on two days or more, and none on
  // the calendar for it. When it is isn't known, so the question says so.
  const said = new Map()
  for (const t of texts) if (t.date <= today && gap(t.date, today) <= FOLLOW.first * 2) for (const m of String(t.text || '').matchAll(new RegExp(`(?:\\b(?:my|the|a|an|for|about)\\s+)?((?:[\\p{L}]+\\s)?)\\b(${NAMED})\\b`, 'giu'))) {
    const lead = plain(m[1]), skip = !lead || /^(my|the|a|an|this|that|for|about|of|to|and|with|in|on|at|after|before|next|big|first|second|last|final|is|was|had|have|today|tomorrow|its|no|another|some|good|bad|our|his|her|their|your)$/.test(lead)
    const name = plain(`${skip ? '' : lead} ${m[2]}`)
    if (NOT.test(name) || (skip && !/mcat|gre|lsat|midterm|quals?|orals?|viva|recital|marathon/.test(name))) continue
    if (!said.has(name)) said.set(name, new Set())
    said.get(name).add(t.date)
  }
  for (const [name, days] of said) {
    const last = [...days].sort().at(-1), k = `went:wrote_${name}`
    if (days.size < FOLLOW.wrote || (gap(last, today) < 1) || (!asked[k]?.seen && gap(last, today) > FOLLOW.first)) continue
    if (events.some(e => BIG.test(e.title || '') && word(e.title).slice(0, 4) === word(name).slice(0, 4) && !NOT.test(e.title) && gap(last, e.date) >= -FOLLOW.first)) continue
    if (told(texts, name, [...days].sort()[0]) || Object.values(notes).some(n => plain(n?.title) === name && ((n.text || '').trim() || n.mood))) continue
    found.push({ key: k, id: 'asked-' + name.replace(/ /g, '-'), date: last, title: name, from: 'wrote' })
  }
  return found.filter(f => dueOn(asked[f.key], today)).sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key))[0] || null
}
