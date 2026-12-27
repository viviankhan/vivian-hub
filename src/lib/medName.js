// src/lib/medName.js
// Is a task taking medication, going by its name? Vivian (2026-12-27): "that
// should just be figured out by bloom lowk like by its name though it can be
// toggled as well". What the Medication switch was set to always wins; this is
// only for a task nobody has said (App.jsx, AddItemModal.jsx).
//
// It means taking them, so an errand about them ("Refill meds", "Pick up pills")
// isn't one, and neither is a word that only looks alike ("Thaw media").
// Pure: tests/medName.test.mjs.
const MEDS = /\b(meds?|medications?|medicines?|pills?|vitamins?|supplements?|antibiotics?|antidepressants?|birth control|insulin|inhaler)$/
// A word that looks like a medicine's name: the endings drug names share
// (prednisone, lisinopril, novaline, ibuprofen…), or any word right before
// a dose in mg. It is a guess from spelling, so it is only ever shown as a
// word you wrote, with the days you wrote it.
const DRUG_END = /^[a-z]{4,}(sone|solone|olone|pril|sartan|olol|statin|mab|nib|azole|prazole|tidine|cillin|mycin|cycline|floxacin|oxetine|aline|ipramine|azepam|zolam|triptan|profen|fenac|coxib|dronate|gliptin|xaban|parin|lukast|terol|tadine|trexate|salazine|quine|tonin|codone|morphone|adol|pentin|gabalin|formin|thyroxine|amphetamine|phenidate)$/i
export const NOT_DRUG = /^(someone|anyone|everyone|ozone|cologne|telephone|microphone|headphone|baseline|airline|deadline|online|outline|discipline|machine|routine|medicine|caffeine|vaccine|nicotine|protein|define|decline|guideline|streamline|pipeline|timeline|hairline|landline|skyline|gasoline|feline|saline|alkaline|trampoline|masculine|feminine|adrenaline)$/i
export const drugLike = (w) => DRUG_END.test(w) && !NOT_DRUG.test(w)
// Supplements and others by name, which no ending gives away.
const DRUG = /^(?:ibuprofen|naproxen|metformin|advil|tylenol|acetaminophen|aspirin|aleve|melatonin|iron|zinc|magnesium|calcium|potassium|biotin|probiotics?|fish oil|omega 3|folic acid|folate|vitamin \w+|b12|d3)$/
const AMOUNT = /\b\d+(?:\.\d+)?\s?(?:mg|mcg|iu)\b|\b\d*\s*(?:tablets?|capsules?)\b/g
const TAKEN = /^(?:take|taking|took|inject)\s+(?:my\s+)?/
const ERRAND = /\b(refill|renew|pick|order|buy|get|call|ask|email|sort|organi[sz]e|pack|bring|find|check|count|research|read|study|learn|write|review|return|no|stop|about|for|dog|cat)\b/

const plain = (text) => String(text || '').toLowerCase().replace(/[^\p{L}\p{N}.\s]/gu, ' ').replace(/\s+/g, ' ').trim()
const drug = (t) => { const n = t.replace(AMOUNT, ' ').replace(/\s+/g, ' ').trim(); return DRUG.test(n) || drugLike(n) }
export function namesMeds(text) {
  const t = plain(text)
  if (!t || ERRAND.test(t)) return false
  if (MEDS.test(t) && t.split(' ').length <= 4) return true
  const what = t.replace(TAKEN, '')
  return what !== t && (drug(what) || new RegExp(AMOUNT.source).test(what))
}
// One thing in a list: a med by its own name, or a line that says to take one.
export const isMedItem = (text) => drug(plain(text)) || namesMeds(text)

// Tasks to turn it on for: still to come, named so, and never answered.
export function medsToMark({ recurring = [], commitments = [], medIds = {}, today }) {
  const open = (t) => t?.id && !t.block && !(t.id in medIds) && !String(t.id).startsWith('occ-')
  return [
    ...recurring.filter(t => open(t) && !(t.endDate && t.endDate < today)).map(t => ({ id: t.id, title: String(t.label ?? t.text ?? '').replace(/^\d{1,2}:\d{2}\s*(?:[AP]M)?\s*[—–-]\s*/i, '').trim() })),
    ...commitments.filter(t => open(t) && !t.done && t.date >= today).map(t => ({ id: t.id, title: String(t.text || '').trim() })),
  ].filter(t => namesMeds(t.title))
}
