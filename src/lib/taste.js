// src/lib/taste.js
// ─────────────────────────────────────────────────────────────
// How to show someone their own profile. Vivian, Dec 25: "it should figure out
// what kind of presentation would appeal to me, whether [I] even want an MBTI."
//
//   FORM   short facts, pictures or sentences. The first guess comes from how
//          they write and whether they add photos. After that, what they use
//          decides: a form that goes unused on four days it was seen is
//          swapped for the next.
//   TYPE   personality type leads only for someone who has shown interest: they
//          wrote about it, looked it up, opened it on two days, or answered it.
//          Otherwise it's a closed row at the end, and it goes away after five
//          days of being passed over.
//   ORDER  the parts they open, ask about and write about come first.
//
// What they choose by hand always wins. Every choice says why.
//
//   seen (synced blob you_seen) = { [date]: { f: form, s: seconds, o: { [part]: 1 } } }
//
// Pure: tests/taste.test.mjs.
// ─────────────────────────────────────────────────────────────
export const TASTE = { stale: 4, passed: 5, dwell: 15, keep: 60 }
export const FORMS = ['short', 'pictures', 'words']
export const FORM_NAMES = { short: 'short facts', pictures: 'pictures', words: 'sentences' }
const TYPE_TALK = /\b(mbti|myers[ -]briggs|enneagram|16 ?personalities|personality (types?|tests?|quiz(?:zes)?))\b/i
const TYPE_CODE = /\b[EI][NS][TF][JP]\b/
const TYPE_SITE = /16personalities|enneagram|truity|mbti|personality-database/i
const TOPICS = {
  body: /\b(sleep\w*|slept|tired|exhaust\w*|pain\w*|hurt\w*|ach(?:e|es|ing)|headaches?|migraines?|nause\w*|sick|meds?|body|workout|exercise|health)\b/i,
  capacity: /\b(energy|focus\w*|attention|overwhelm\w*|stress\w*|anxi\w*|mood|burn(?:ed|t)? ?out|productiv\w*|capacity|feelings?)\b/i,
  habits: /\b(habits?|routines?|schedules?|mornings?|phone|bedtime|wak(?:e|ing)|late|procrastinat\w*)\b/i,
  likes: /\b(music|songs?|friends?|fun|favou?rites?|hobb(?:y|ies)|shows?|movies?|places?|people|like to|love)\b/i,
}
export const topicsOf = (text) => Object.keys(TOPICS).filter(k => TOPICS[k].test(String(text || '')))
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)] }
const used = (d) => Object.keys(d.o || {}).length > 0 || (d.s || 0) >= TASTE.dwell
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

// The first guess at a form, before there is any use to go by.
function firstForm(texts, checkins) {
  const withPhoto = checkins.filter(c => c?.photos?.length).length
  if (checkins.length >= 10 && withPhoto / checkins.length >= 0.25) return { form: 'pictures', why: `you added photos to ${withPhoto} of ${checkins.length} check-ins` }
  const n = texts.map(t => t.text.trim().split(/\s+/).length)
  if (n.length < 10) return { form: 'short', why: 'there isn’t much to go on yet' }
  const m = median(n)
  return m <= 15 ? { form: 'short', why: `half of what you write is ${m} words or fewer` } : { form: 'words', why: `half of what you write is over ${m} words` }
}

export function tasteOf({ texts = [], checkins = [], webRows = [], seen = {}, told = {}, parts = [] } = {}) {
  const days = Object.keys(seen || {}).sort().map(k => seen[k]).filter(Boolean)
  // ── form ──
  const first = firstForm(texts, checkins)
  let form = days.find(d => FORMS.includes(d.f))?.f || first.form, why = form === first.form ? first.why : 'it’s the one you started with', idle = 0
  const tried = [form]
  for (const d of days) {
    if (d.f !== form) continue
    idle = used(d) ? 0 : idle + 1
    if (idle < TASTE.stale) continue
    const next = [...FORMS.slice(FORMS.indexOf(form) + 1), ...FORMS].find(f => !tried.includes(f))
    if (!next) break
    why = `you didn’t use the ${FORM_NAMES[form]}`; form = next; tried.push(next); idle = 0
  }
  // All three went unused: settle on whichever was used the most.
  if (idle >= TASTE.stale) {
    const by = FORMS.map(f => ({ f, n: days.filter(d => d.f === f && used(d)).length })).sort((a, b) => b.n - a.n)[0]
    if (by.n) { form = by.f; why = `you used it on ${plural(by.n, 'day')}, the most of the three` }
  }
  if (FORMS.includes(told.form)) { form = told.form; why = 'you chose it' }
  // ── personality type ──
  const wrote = texts.filter(t => TYPE_TALK.test(t.text) || TYPE_CODE.test(t.text)).length
  const looked = new Set(webRows.filter(r => TYPE_SITE.test(r?.root || '')).map(r => String(r.bucket).slice(0, 10))).size
  const opened = days.filter(d => d.o?.type).length
  const did = Object.values(told.answers || {}).filter(v => v && v !== 's').length + Object.values(told.picks || {}).filter(Boolean).length
  let type = 'fold', typeWhy = 'Nothing you’ve written or looked up mentions personality types, so this stays at the end.'
  if (wrote) { type = 'lead'; typeWhy = `It’s at the top because you wrote about personality types ${wrote === 1 ? 'once' : wrote + ' times'}.` }
  else if (looked) { type = 'lead'; typeWhy = `It’s at the top because you looked at personality sites on ${plural(looked, 'day')}.` }
  else if (did) { type = 'lead'; typeWhy = 'It’s at the top because you answered it.' }
  else if (opened >= 2) { type = 'lead'; typeWhy = `It’s at the top because you opened it on ${plural(opened, 'day')}.` }
  else if (opened) typeWhy = 'You’ve opened this on one day. If you come back to it, it moves to the top.'
  else if (days.length >= TASTE.passed) { type = 'off'; typeWhy = 'You passed it by, so it’s put away.' }
  if (told.type === 'off') { type = 'off'; typeWhy = 'You put it away.' }
  if (told.type === 'lead' && type !== 'lead') { type = 'lead'; typeWhy = 'It’s at the top because you brought it back.' }
  // ── order: opening a part counts most, writing about it some ──
  const score = Object.fromEntries(parts.map(p => [p, days.filter(d => d.o?.[p]).length * 3]))
  if (texts.length >= 10) for (const p of parts) if (TOPICS[p]) score[p] += 6 * texts.filter(t => TOPICS[p].test(t.text)).length / texts.length
  return { form, formWhy: why, type, typeWhy, order: [...parts].sort((a, b) => score[b] - score[a] || parts.indexOf(a) - parts.indexOf(b)) }
}

// Add one visit's use to the record, keeping the last 60 days of visits.
export function noteSeen(seen, date, { form, seconds = 0, open = [] }) {
  const was = seen?.[date] || {}
  const next = { ...seen, [date]: { ...was, f: form || was.f, s: Math.round((was.s || 0) + seconds), o: { ...was.o, ...Object.fromEntries(open.map(k => [k, 1])) } } }
  return Object.fromEntries(Object.entries(next).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-TASTE.keep))
}
export const nextForm = (f) => FORMS[(FORMS.indexOf(f) + 1) % FORMS.length]
