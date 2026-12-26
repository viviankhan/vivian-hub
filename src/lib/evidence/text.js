// What you wrote, read for a few plain facts: an amount with its unit, a
// symptom with where and how bad if you said so, and exercise. Rules only, on
// this device. It would rather miss something than make it up, so a sentence
// is left alone when it
//   says no        "didn't run", "no headache", "skipped"
//   isn't done     "need to", "going to", "should", "if", "maybe", a question
//   is about someone else   "Mom's headache", "she ran", "Priya has a migraine"
//   is about another day    "yesterday", "last week", "on Monday", "in March"
//
//   readText(text, { symptoms, units, done }) → [{ type, span: [from, to], text, … }]
//     amount    n, unit
//     symptom   name, region, value (1 to 10, only from "7/10"), word ("bad")
//     exercise  what
//     around    the sentence it's in, for telling what it was for
//     sure      'stated', or 'likely' when the unit was only recognised by its place
//
// What it can't do: sarcasm, spelled-out numbers past twelve, misspellings,
// pronouns that point to an earlier sentence, a feeling described without its
// name, other languages, and which of two tasks an amount belongs to.
//
// Pure: tests/evidenceText.test.mjs.
import { isMove } from './move.js'

const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 }
const N = `(\\d{1,5}(?:[.,]\\d+)?|${Object.keys(NUM).join('|')})`
const NO = /\b(?:no|not|never|without|none|neither|nor|zero|skipp?(?:ed|ing)?|cancell?ed|missed|forgot|instead of|rather than|almost|nearly|stopped|avoid(?:ed)?|gone|over|cured|relie(?:f|ved)|went away|better now|remaining|to go|asked|need(?:s|ed)|didnt|dont|wasnt|cant|couldnt|wont|havent|hadnt|isnt|arent)\b|n['’]t\b/i
const NOT_YET = /\b(?:need(?:s|ed)?|have to|has to|had to|got to|gotta|should|shall|will|would|could|can|may|might|maybe|perhaps|must|want(?:s|ed)?|wish|hop(?:e|ing)|plan(?:s|ned|ning)?|going to|gonna|about to|try(?:ing)? to|tried to|remember to|don['’]?t forget|to ?do|goal is|aim(?:ing)?|supposed|meant to|if|unless|until|before|when i|tomorrow|tonight|later|next|soon|upcoming|due|schedule[ds]?|worried|afraid|scared|imagine|dream(?:t|ed)?|recipe|costs?|\w+['’]ll)\b|\?/i
const KIN = 'mom|mum|dad|mother|father|sister|brother|son|daughter|husband|wife|partner|friend|roommate|boss|baby|grandma|grandpa|aunt|uncle|cousin|dog|cat|patient|patients|boyfriend|girlfriend|bf|gf|hubby|neighbou?r|coworker|colleague|professor|teacher|student|students|kid|kids|everyone|someone|people|character|he|she|they|his|her|hers|their|theirs|him|them|you|your|we|our'
const THEM = new RegExp(`\\b(?:${KIN})\\b`, 'i')
const ELSEWHEN = /\b(?:yesterday|last|ago|previous(?:ly)?|earlier this|the other day|used to|back in|since|in the past|always|usually|often|sometimes|every|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|june|july|august|september|october|november|december|20\d\d|\d{1,2}\/(?!10\b)\d{1,2}(?:\/\d+)?)\b/i
const DID = '(?:[a-z]{2,}ed|ran|read|wrote|did|made|got|took|sent|drew|cut|swam|went|biked|built|sold|drank|ate|had|found|put|left|set|caught|dug|sang|taught|learnt|spent|walked)'
// "Ann read 12 pages", "Priya's knee": somebody named did it or has it.
const NAMED = new RegExp(`(?<![\\p{L}])(?!(?:I|My|The|This|It|There|Today|Just|Also|Finally|Bad|Mild|Severe|Then|And|So|Still)\\b)\\p{Lu}\\p{Ll}+(?:['’]s\\b|\\s+(?:has|is|was|gets?|says|said|told|felt|feels|${DID.slice(3, -1).replace('[a-z]{2,}ed', '[a-z]{2,}ed')})\\b)`, 'u')
const MEASURE = 'ml|l|litres?|liters?|mg|g|kg|grams?|km|k|miles?|mi|m|metres?|meters?|laps?|reps?|sets?|pages?|words?|steps?|cups?|glasses|glass|pounds?|lbs?|chapters?|problems?|questions?|cards?|slides?|samples?|tubes?|emails?|calls?|errors?|lines?|rows?|songs?|hours?|hrs?|h|minutes?|mins?|min'
const TIME = /^(?:hours?|hrs?|h|minutes?|mins?|min|days?|weeks?|months?|years?|times?|people|friends|things?|more|other|of|am|pm|percent|degrees?|dollars?|bucks|o)$/i
const PART = 'head|neck|shoulders?|upper back|lower back|back|chest|stomach|belly|jaw|elbows?|wrists?|hands?|fingers?|hips?|knees?|ankles?|feet|foot|legs?|arms?|joints?|muscles?|throat|eyes?|ears?|upper body|lower body|full body|whole body|body'
const COMMON = [['migraine', /\bmigraines?\b/i], ['headache', /\bhead ?aches?\b/i], ['nausea', /\b(?:nausea|nauseous|nauseated|queasy)\b/i], ['dizziness', /\b(?:dizzy|dizziness)\b/i], ['cramps', /\bcramp(?:s|ing)?\b/i], ['fatigue', /\bfatigued?\b/i], ['brain fog', /\bbrain fog\b/i], ['stiffness', /\bstiff(?:ness)?\b/i], ['pain', /\b(?:pain(?:ful)?|ach(?:e|es|ing|y)|sore|soreness|hurts?|hurting)\b/i]]
// A symptom's name is only yours when the words around it say you had it, or
// there's hardly anything else there ("Headache 7/10", "sore throat").
const HAVE = /\b(?:i have|i['’]ve|have a|have an|had|having|got|getting|woke up|feel(?:s|ing)?|felt|my|hurts?|hurting|aching|aches|again|today|right now|now|this (?:morning|afternoon|evening)|all (?:day|night|morning|afternoon|evening)|10)\b/i
const ABOUT = /\b(?:about|read(?:ing)?|watch(?:ed|ing)?|article|paper|book|class|lecture|pills?|meds?|medicine|medication|tablets?|bought|buy|for (?:ann|him|her|them)|study|studying|research|heart hurts|painful(?:ly)?)\b/i
const mine = (piece) => !ABOUT.test(piece) && !/\b(?:less|fewer|better|than|free|relief)\b/i.test(piece) && (HAVE.test(piece) || piece.trim().split(/\s+/).length <= 4)
// What was done has to be the first thing said, or follow "I", "and" or a comma:
// in "rehearsal ran 2 hours" nobody ran.
const LEAD = '(?:^|[,(:]|\\bi\\b|\\band\\b|\\bthen\\b|\\btoday\\b)\\s*(?:(?:i|just|also|finally|then|even|today|already|slowly|only|got up and)\\s+)*'
const WORDS = /\b(severe|terrible|awful|intense|bad|moderate|mild|slight|minor)\b/i
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'), num = (s) => NUM[s.toLowerCase()] ?? Number(s.replace(',', ''))
const LED = new RegExp(`${LEAD}(climbed|ran|swam|hiked|worked out|bouldered)\\b(?=\\s*(?:$|[,.:!)]|(?:with|at|by|in|on|before|after|for|and|today|this|along|around|the ridge|the hill|\\d+(?:\\.\\d+)?\\s*(?:km?|m|mi|miles?|laps?|min\\w*|hours?|h))\\b))`, 'i'), DONE = new RegExp(`${LEAD}${DID}\\b`, 'i')
export const unitOf = (u) => String(u || '').toLowerCase().trim().replace(/(ss|us|is)$|(?<=[^s])s$/, '$1')

export function readText(text, { symptoms = [], units = [], done = false } = {}) {
  const src = String(text || ''), out = [], sentence = /[^.!?\n;]+(?:\.(?=\d)[^.!?\n;]+)*[.!?]?/g
  for (let m; (m = sentence.exec(src));) {
    // "but" and "then" start afresh; a comma or "and" carries on what came before.
    let from = 0
    for (const piece of m[0].split(/(\b(?:but|though|however|then)\b|[—–])/i)) {
      const at = m.index + from; from += piece.length
      if (NO.test(piece) || NOT_YET.test(piece) || m[0].trim().endsWith('?') || THEM.test(piece) || NAMED.test(piece) || ELSEWHEN.test(piece)) continue
      const put = (type, i, s, more) => out.push({ type, span: [at + i, at + i + s.length], text: s, sure: 'stated', around: m[0].trim(), ...more })
      const taken = []
      // ── symptoms, with a rating only when it's out of 10 ──
      const scale = /\b(10|[1-9])(?:\.\d)?\s*(?:\/|out of)\s*10\b/i.exec(piece), word = WORDS.exec(piece), region = new RegExp(`\\b(${PART})\\b`, 'i').exec(piece)
      if (scale) taken.push([scale.index, scale.index + scale[0].length])
      const found = [...symptoms.map(n => [n, new RegExp(`(?<![\\p{L}])${esc(n)}(?![\\p{L}])`, 'iu')]), ...COMMON].map(([name, re]) => ({ name, h: re.exec(piece) })).filter(x => x.h)
      const kept = found.filter((x, i) => !found.slice(0, i).some(o => o.h.index < x.h.index + x.h[0].length && x.h.index < o.h.index + o.h[0].length))
        .filter((x, i, l) => !(x.name === 'pain' && l.some(o => o !== x && /ache|migraine|pain|stiff/i.test(o.name))))
      // Two symptoms and one rating: whose it is can't be told.
      if (mine(piece)) for (const { name, h } of kept) if (!/\b(?:sore loser|pain in the|painstaking|headache to|stiff drink|stiff competition)\b/i.test(piece)) put('symptom', h.index, h[0], { name, region: region && !/^head$/i.test(region[1]) ? region[1].toLowerCase() : null, value: scale && kept.length === 1 ? Number(scale[1]) : null, word: word && kept.length === 1 ? word[1].toLowerCase() : null })
      // ── exercise ── only as something done
      const ex = /\b(?:went|did|had|finished|after|got (?:in|back from))\s+(?:(?:a|an|the|my|some|to|for|for a|on a)\s+)*(?:\w+\s+)?(climbing|bouldering|gym|workout|run|running|yoga|swim(?:ming)?|hik(?:e|ing)|pilates)\b(?=\s*(?:$|[,.:!)]|(?:with|at|by|in|on|before|after|for|and|today|this|along|around|\d)\b))/i.exec(piece) || LED.exec(piece)
      if (ex && !/\bran\s+(?:out|into|late|over|through|across|away|the|a\b(?!\s+(?:mile|lap)))/i.test(piece) && !/\b(?:shoes|video|gear|class (?:was|got)|book|article)\b/i.test(piece) && (LED.test(piece) || isMove(ex[1]) || /run|swim/i.test(ex[1]))) put('exercise', ex.index, ex[0], { what: ex[1].toLowerCase() })
      // ── amounts ──
      const known = [...units.filter(Boolean).map(u => esc(u).replace(/e?s$/i, '') + '(?:e?s)?'), MEASURE].join('|')
      const add = (i, s, n, unit, sure) => { if (!Number.isFinite(n) || n <= 0 || taken.some(([a, b]) => i < b && a < i + s.length)) return; taken.push([i, i + s.length]); put('amount', i, s, { n, unit: unit.toLowerCase(), sure }) }
      const clear = (i, s) => !/(?:\d\s*[-–/:]\s*|\b(?:of|about|around|~|like|chapter|page|plate|room|day|week|part|figure|version|step|number|#|\$|at)\s*)$/i.test(piece.slice(0, i)) && !/^\s*(?:[-–/:]\s*\d|of\s+(?:the\s+)?\d|out of|left\b|more\b|or \d|to \d)/i.test(piece.slice(i + s.length)) && !/\d\s+(?:of|out of)\s+\d/.test(piece)
      if (done || DONE.test(piece)) for (const x of piece.matchAll(new RegExp(`(?<![\\w.])${N}\\s?(${known})(?![\\p{L}\\d])`, 'giu'))) if (clear(x.index, x[0])) add(x.index, x[0], num(x[1]), x[2], 'stated')
      // A unit nobody listed: only straight after what was done to it ("counted 14 plates").
      for (const x of piece.matchAll(new RegExp(`${LEAD}(${DID})\\s+(?:another\\s+|all\\s+)?${N}\\s+(?:(?:new|more|old|small|big|full|whole|clean|\\w+al)\\s+)?([a-z]{3,}s)\\b`, 'gi'))) { const i = x.index + x[0].indexOf(x[2], x[0].indexOf(x[1]) + x[1].length); if (!TIME.test(x[3]) && !/^(?:had|took|left|ate|drank)$/i.test(x[1]) && clear(i, piece.slice(i, x.index + x[0].length))) add(i, piece.slice(i, x.index + x[0].length), num(x[2]), x[3], 'likely') }
    }
  }
  return out.sort((a, b) => a.span[0] - b.span[0])
}
