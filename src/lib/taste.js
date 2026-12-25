// src/lib/taste.js
// ─────────────────────────────────────────────────────────────
// How to show someone their own profile. Vivian, Dec 25: "it should figure out
// what kind of presentation would appeal to me, whether [I] even want an MBTI."
// The rules were tightened with ChatGPT's review (comms #47).
//
//   FORM   quick facts, charts or short summaries. It starts with a guess from
//          how they write and whether they add photos, and says it's a guess.
//          A form viewed on four days and never used makes way for the next.
//          Once each has had a turn, the one used most often per view stays.
//   TYPE   a closed, optional row. It leads only once they opened it on two
//          days, answered it or asked for it. Writing about it or visiting a
//          site isn't asking. If the row itself was in view on five days and
//          never opened, it's put away.
//   ORDER  the parts they open and ask about come first.
//
// What they choose by hand always wins, until they pick "Let Bloom adapt".
//
//   seen (synced blob you_seen) = { [date]: {
//     forms: { [form]: { s: seconds in view, o: { [part]: 1 opened } } },
//     v: { [part]: 1 } rows that were in view themselves } }
//
// Pure: tests/taste.test.mjs.
// ─────────────────────────────────────────────────────────────
export const TASTE = { stale: 4, passed: 5, view: 3, dwell: 15, keep: 60 }
export const FORMS = ['short', 'pictures', 'words']
export const FORM_NAMES = { short: 'Quick facts', pictures: 'Charts', words: 'Short summaries' }
const say = (f) => FORM_NAMES[f].toLowerCase()
const TOPICS = {
  body: /\b(sleep\w*|slept|tired|exhaust\w*|pain\w*|headaches?|migraines?|sick|meds?|body|workout|exercise|health)\b/i,
  capacity: /\b(energy|focus\w*|attention|overwhelm\w*|stress\w*|anxi\w*|mood|productiv\w*|capacity|feelings?)\b/i,
  habits: /\b(habits?|routines?|schedules?|mornings?|phone|bedtime|wak(?:e|ing)|procrastinat\w*)\b/i,
  likes: /\b(music|songs?|friends?|fun|favou?rites?|hobb(?:y|ies)|shows?|movies?|places?|people)\b/i,
}
export const topicsOf = (text) => Object.keys(TOPICS).filter(k => TOPICS[k].test(String(text || '')))
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)] }
const used = (v) => Object.keys(v.o || {}).length > 0 || (v.s || 0) >= TASTE.dwell

function firstForm(texts, checkins) {
  const photos = checkins.filter(c => c?.photos?.length).length
  if (checkins.length >= 10 && photos / checkins.length >= 0.25) return { form: 'pictures', why: `You added photos to ${photos} of ${checkins.length} check-ins, so I’m trying charts first.` }
  const n = texts.map(t => t.text.trim().split(/\s+/).length)
  if (n.length < 10) return { form: 'short', why: 'I’m starting with quick facts. You can change this anytime.' }
  const m = median(n), form = m <= 15 ? 'short' : 'words'
  return { form, why: `Your notes tend to be ${form === 'short' ? 'short' : 'longer'} (median ${m} words), so I’m trying ${say(form)} first.` }
}

// What Bloom would do by itself.
export function tasteOf({ texts = [], checkins = [], seen = {}, told = {}, parts = [] } = {}) {
  const days = Object.keys(seen || {}).sort().map(k => seen[k]).filter(d => d?.forms)
  // One view a day for each form that was really looked at.
  const views = days.flatMap(d => FORMS.filter(f => (d.forms[f]?.s || 0) >= TASTE.view || Object.keys(d.forms[f]?.o || {}).length).map(f => ({ f, ...d.forms[f] })))
  const tally = (f) => { const v = views.filter(x => x.f === f), n = v.filter(used).length; return { f, n, of: v.length, rate: v.length ? n / v.length : 0 } }
  const first = firstForm(texts, checkins)
  let form = views[0]?.f || first.form, formWhy = form === first.form ? first.why : `I started with ${say(form)}.`
  const tried = [form]
  for (;;) {
    const v = views.filter(x => x.f === form)
    if (v.length < TASTE.stale || v.some(used)) break
    const next = FORMS.find(f => !tried.includes(f))
    if (!next) break
    formWhy = `I’m trying ${say(next)} for a change. ${FORM_NAMES[form]} have been on screen on ${v.length} days. Same things, shown another way. Switch back whenever you like.`
    form = next; tried.push(next)
  }
  // Each had a fair turn: keep the one used most often per view.
  const all = FORMS.map(tally)
  if (all.every(t => t.of >= TASTE.stale)) {
    const [best, second] = [...all].sort((a, b) => b.rate - a.rate)
    if (best.rate > second.rate) { form = best.f; formWhy = `You spent time with ${say(form)} on ${best.n} of the ${best.of} days you saw them, more than the others, so I’ve kept them.` }
    else { form = first.form; formWhy = 'None of them stood out, so I’ve kept this view.' }
  }
  const opens = (p) => days.filter(d => FORMS.some(f => d.forms[f]?.o?.[p])).length
  const typeOpened = opens('type'), passed = days.filter(d => d.v?.type).length
  const did = Object.values(told.picks || {}).some(Boolean) || Object.values(told.answers || {}).some(v => v === 'a' || v === 'b')
  const type = did || typeOpened >= 2 ? 'lead' : !typeOpened && passed >= TASTE.passed ? 'off' : 'fold'
  return { form, formWhy, type, order: [...parts].sort((a, b) => opens(b) - opens(a) || parts.indexOf(a) - parts.indexOf(b)) }
}

// Their own choices on top.
export const withChoice = (t, told = {}) => ({ ...t,
  ...(FORMS.includes(told.form) ? { form: told.form, formWhy: `You chose ${say(told.form)}.` } : {}),
  ...(told.type === 'off' || told.type === 'lead' ? { type: told.type } : {}) })

// Add one stretch of use, under the form that was on screen at the time.
export function noteSeen(seen, date, { form, seconds = 0, open = [], inView = [] }) {
  const was = seen?.[date]?.forms ? seen[date] : { forms: {}, v: {} }, f = was.forms[form] || {}
  const ones = (a) => Object.fromEntries(a.map(k => [k, 1]))
  const next = { ...seen, [date]: { forms: { ...was.forms, [form]: { s: Math.round(((f.s || 0) + seconds) * 10) / 10, o: { ...f.o, ...ones(open) } } }, v: { ...was.v, ...ones(inView) } } }
  return Object.fromEntries(Object.entries(next).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-TASTE.keep))
}
