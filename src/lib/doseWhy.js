// src/lib/doseWhy.js
// A missed dose, and something you wrote lately that may be why. Vivian
// (2026-12-26): Bloom could look at "notes on negative emotions related to
// health care... to find I hadn't gotten a renewed dose".
//
// It only finds your own words, for the card to show with their date. Whether
// they are the reason is yours to say (components/MedCare.jsx).
//
//   doseClue({ texts, title, dueMs, now }) → { at, text } or null
//     texts   [{ at, text, mood }], mood 1 (low) to 5
//
// Counts, from the three weeks before the dose until now:
//   • getting the medication: a refill, the pharmacy, insurance, running out of
//     it, or its name beside a word for trouble;
//   • or care in general (a doctor, a clinic, an appointment), but only with
//     trouble in the same words or a low mood, since most visits are no reason.
// The strongest, then the newest. Pure: tests/doseWhy.test.mjs.

const DAYS = 21
const SUPPLY = /\b(refill\w*|renew(?:al|ed|ing)?|pharmac\w+|prescri\w+|prior auth\w*|insurance|copay|(?:ran|run|running) (?:out|low)|out of (?:my )?(?:meds?|medication|pills?))\b/i
const ABOUT_MEDS = /\b(meds?|medications?|medicines?|pills?|dos(?:e|es|age)|refill\w*|prescri\w+|pharmac\w+|prior auth\w*|\d+ ?mg)\b/i
const CARE = /\b(doctors?|dr|clinic|nurse|appointments?|hospital|specialist|rheumatolog\w+|health ?care|medical)\b/i
const TROUBLE = /\b(den(?:y|ied)|delay\w*|wait(?:ing|ed)|still (?:no|not|haven.?t|hasn.?t)|haven.?t|hasn.?t|can.?t|couldn.?t|won.?t|never|cancel\w*|resched\w*|frustrat\w*|annoy\w*|angry|mad|upset|stress\w*|anxious|worried|scared|dread\w*|hate|cry\w*|cried|tired of|sick of|fed up|expensive|ignored|dismiss\w*)\b/i

export function doseClue({ texts = [], title = '', dueMs, now = Date.now() } = {}) {
  const from = (Number.isFinite(dueMs) ? dueMs : now) - DAYS * 86400000
  const name = String(title).trim().toLowerCase()
  const found = []
  for (const x of texts || []) {
    const at = Date.parse(x?.at || ''), text = String(x?.text || '').trim().replace(/\s+/g, ' ')
    if (!text || !Number.isFinite(at) || at < from || at > now) continue
    const named = name.length > 3 && text.toLowerCase().includes(name), trouble = TROUBLE.test(text), low = Number.isFinite(x.mood) && x.mood <= 2
    const supply = SUPPLY.test(text) && (named || ABOUT_MEDS.test(text))
    const score = supply ? 3 + (named ? 1 : 0) + (trouble ? 1 : 0) : named && trouble ? 3 : CARE.test(text) && (trouble || low) ? 1 : 0
    if (score) found.push({ at, text, score })
  }
  found.sort((a, b) => b.score - a.score || b.at - a.at)
  return found[0] ? { at: found[0].at, text: found[0].text } : null
}
