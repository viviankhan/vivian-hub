// src/lib/joy.js
// The small good things. Vivian (2026-12-26), after Bloom stopped asking about
// ordinary tasks: "It can ask about ordinary things that inspire joy. Like a
// positive journal thought or a picture of something pretty or a positive sticky
// note anything like that across all instances of bloom".
//
//   joyful({ journal, thoughts, checkins, notes, feels }) → every one, newest first:
//     { key, from, id, at, quote, photos, look, rated, title, note }
//     from:  'journal' | 'sticky' | 'mood' | 'task' | 'song'
//     quote: her own happy sentence, or '' when it's only a picture
//     look:  it's only a picture, so it has to look like one first (pictureLike)
//     rated: she already said how it felt, so only words are asked for
//   nextJoy({ ..., asked, plan, looks, now }) → one of those, or null
//     looks: { [photo id]: true | false } once a picture has been looked at
//
// Each is asked about once, a few hours to ten days after, when she's free, and
// not after a low mood. Left alone, it asks less and less often.
//
// Bloom can't tell what's in a picture. pictureLike only tells a colourful photo
// from a page, a receipt or a screenshot. Pure. tests/joy.test.mjs.
const HOUR = 3600000, DAY = 24 * HOUR
export const JOY = { after: 3 * HOUR, days: 10, open: HOUR, low: 6 * HOUR, from: 9, to: 22, every: [2, 4, 7] }

// Happy enough by itself. The codes at the end are hearts, smiles, blossom and the like.
const GLAD = /\b(?:love(?:d|ly)?|beautiful|gorgeous|adorable|cute(?:st)?|happy|happiest|happiness|joy(?:ful)?|grateful|thankful|blessed|fun|laugh(?:ed|ing)|giggl\w*|smil(?:ed|ing)|delicious|yummy|amazing|wonderful|magical|peaceful|cozy|proud|favou?rite|delight(?:ed|ful)|sweetest|best (?:day|night|part|thing|meal|time)|made (?:my day|me smile)|yay|(?:so|really|very|is|was|looks|looked|how) pretty(?! \w)|pretty (?:sky|sunset|sunrise|flowers?|day|view|lights?|snow|leaves|birds?|clouds?|moon|dress|place|things?))\b|[\u{2764}\u{1F60D}\u{1F970}\u{1F60A}\u{263A}\u{1F338}\u{1F305}\u{1F495}\u{1F496}\u{1F389}\u{1F979}]/iu
// Only with a good mood or a picture beside it.
const NICE = /\b(?:good|great|nice|sunset|sunrise|rainbow|flowers?|calm|relax(?:ed|ing)|enjoy(?:ed|ing)?|sweet|warm)\b/i
// Any of these anywhere, and the whole thing is left alone.
const HARD = /\b(?:sad|hate[ds]?|awful|terrible|horrible|miserable|worst|depress\w*|anxi\w*|stress\w*|overwhelm\w*|lonely|upset|cry(?:ing)?|cried|panic\w*|hurts?|pains?|painful|sick|died|dead|death|funeral|grie(?:f|ving)|passed away|cancer|hospital|break ?up|broke up|divorce|miss (?:him|her|them|you|my|having|being)|missed|worr(?:y|ied)|scared|afraid|angry|mad at|annoy\w*|frustrat\w*|guilt\w*|asham\w*|regret\w*|hopeless|exhaust\w*|used to|wish|unfortunately|ugh|kill\w*|suicid\w*)\b/i
// Not something that was good: something to do, or still to come.
const LATER = /\b(?:need to|have to|has to|should|must|remember to|don[’']?t forget|buy|order|pick up|to-?do|tomorrow|can[’']?t wait|excited (?:for|to|about)|looking forward|going to|gonna|will|hope|hoping|want(?:s|ed)? to|(?:would|[’']d) (?:love|be)|love to|if)\b|\?/i
const NO = /\b(?:not|never|no|hardly|without|\w+n[’']?t)\s+(?:\w+\s+){0,2}$/i
const parts = (t) => String(t || '').split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean)
const says = (re, s) => { const m = re.exec(s); return !!m && !NO.test(s.slice(0, m.index)) && !LATER.test(s) }

// Her own happy sentence, or ''. `more`: there's a good mood or a picture with it.
export function gladIn(text, more = false) {
  if (HARD.test(text || '')) return ''
  const all = parts(text), s = all.find(p => says(GLAD, p)) || (more && all.find(p => says(NICE, p))) || ''
  return s.length > 140 ? s.slice(0, 138).replace(/\s+\S*$/, '') + '…' : s
}
const HEAVY = new Set(['anxiety', 'regret', 'disgust', 'anger', 'sadness', 'overwhelm', 'loneliness'])
const pics = (x) => (Array.isArray(x?.photos) ? x.photos : []).filter(p => typeof p === 'string')
const time = (v) => (typeof v === 'number' ? v : Date.parse(v))

export function joyful({ journal = [], thoughts = [], checkins = [], notes = {}, feels = [] }) {
  const out = []
  const add = (from, id, at, text, x, { mood = null, title = '', alone = false } = {}) => {
    const t = time(at), photos = pics(x), good = mood >= 4
    if (!Number.isFinite(t) || (mood && mood <= 2) || HARD.test(text || '')) return
    const quote = gladIn(text, good || photos.length > 0)
    // A picture by itself counts on a page she keeps for herself, or with a good mood.
    if (!quote && !(photos.length && (good || (alone && !LATER.test(text || ''))))) return
    out.push({ key: `joy:${from}:${id}`, from, id, at: t, quote, photos, look: !quote && !good, rated: !!mood, title, note: String(text || '').trim() })
  }
  for (const j of journal || []) if (j?.id) add('journal', j.id, j.at, j.text, j, { mood: j.mood, alone: true })
  for (const t of thoughts || []) if (t?.id && !t.scheduled && !t.done && !t.completed) add('sticky', t.id, t.createdAt, [t.title, t.text].filter(Boolean).join('. '), t, { alone: true })
  // An answer to one of these questions isn't another one to ask about.
  for (const c of checkins || []) if (c?.id && !c.eventKey && !(c.emotions || []).some(e => HEAVY.has(e))) add('mood', c.id, c.ts, c.note, c, { mood: c.mood })
  for (const [k, n] of Object.entries(notes || {})) if (n && !n.notDone && !n.skipped && !n.didntHappen && !n.takenAt && !n.unavailable && !n.med) add('task', k, n.at || `${n.date}T12:00:00`, n.text, n, { mood: n.mood, title: n.title || '' })
  for (const f of feels || []) if (f?.stars === 5 && !HARD.test(f.note || '')) out.push({ key: `joy:song:${f.key}`, from: 'song', id: f.key, at: f.at, quote: '', photos: [], look: false, rated: true, title: f.track, artist: f.artist, note: f.note || '' })
  return out.sort((a, b) => b.at - a.at)
}

const dayOf = (ms) => new Date(ms).toDateString()
export function nextJoy({ asked = {}, plan = [], looks = {}, now, ...from }) {
  const mine = Object.entries(asked).filter(([k, r]) => k.startsWith('joy:') && r?.at).sort((a, b) => b[1].at - a[1].at), all = joyful(from)
  // It's up now, so it stays a while.
  const up = mine.find(([, r]) => !r.answered && !r.closed && now >= r.at && now - r.at < JOY.open)
  if (up) return all.find(x => x.key === up[0]) || null
  // One question from here a day, of any kind, and further apart each time one is left alone.
  if (Object.values(asked).some(r => [r?.at, r?.closed, r?.answered].some(t => t && dayOf(t) === dayOf(now)))) return null
  let left = 0; for (const [, r] of mine) { if (r.answered) break; left++ }
  if (mine[0] && now - mine[0][1].at < JOY.every[Math.min(left, JOY.every.length - 1)] * DAY - 6 * HOUR) return null
  const h = new Date(now).getHours()
  if (h < JOY.from || h >= JOY.to || plan.some(p => !p.block && !p.done && p.s < now + HOUR / 2 && p.e > now)) return null
  if ((from.checkins || []).some(c => c.mood && c.mood <= 2 && now - Date.parse(c.ts) >= 0 && now - Date.parse(c.ts) < JOY.low)) return null
  return all.find(x => !asked[x.key] && !(x.from === 'task' && asked[`went:${x.id.slice(0, 10)}_${x.title.toLowerCase().trim()}`]) && now - x.at >= JOY.after && now - x.at < JOY.days * DAY && (!x.look || looks[x.photos[0]] === true)) || null
}
// The pictures worth looking at, for nextJoy's `looks`.
export const toLook = (from, now) => joyful(from).filter(x => x.look && now - x.at < JOY.days * DAY).map(x => x.photos[0]).slice(0, 6)

// rgba: the picture's pixels, shrunk small. Colour across it, and not one flat colour.
export function pictureLike(rgba) {
  let colour = 0, n = 0; const flat = new Map()
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b), k = (r >> 4) << 8 | (g >> 4) << 4 | b >> 4
    if (hi > 35 && (hi - lo) / hi > .16) colour++
    flat.set(k, (flat.get(k) || 0) + 1); n++
  }
  return n > 0 && colour / n >= .35 && Math.max(...flat.values()) / n < .45
}
