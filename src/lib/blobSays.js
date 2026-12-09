// src/lib/blobSays.js
// ─────────────────────────────────────────────────────────────
// What the blob says when you open its menu on Today, and the closing quote
// at goodnight.
//
//   dayFacts — a few plain lines of what the timeline actually holds right
//              now: what is on, what is done, what is still open, what's next.
//   QUOTES   — words from writers Vivian asked for (2026-12-09: "a quote from
//              somebody that's a feminist and very well respected"), in place
//              of lines Bloom made up. Each one was checked against more than
//              one source before it went in; where the sources disagree on a
//              word, that is noted beside it. Add only what you have checked.
//
// Pure but for nextQuote, which remembers what was said: tests/blobSays.test.mjs.
// ─────────────────────────────────────────────────────────────

// `fits` says what kind of day each one is for, in the signals daySignals
// reads off the timeline (below). The best fit is said; ties go to chance.
export const QUOTES = [
  // Epilogue of A Burst of Light. Some copies write "not an act of self-indulgence".
  { id: 'lorde-care', text: 'Caring for myself is not self-indulgence, it is self-preservation, and that is an act of political warfare.', who: 'Audre Lorde', where: 'A Burst of Light, 1988',
    fits: ['low', 'late', 'doneLots', 'night'] },
  { id: 'lorde-silence', text: 'My silences had not protected me. Your silence will not protect you.', who: 'Audre Lorde', where: '“The Transformation of Silence into Language and Action,” 1977',
    fits: ['low', 'people'] },
  { id: 'hooks-love', text: 'The moment we choose to love we begin to move against domination, against oppression.', who: 'bell hooks', where: '“Love as the Practice of Freedom”',
    fits: ['people'] },
  { id: 'morrison-fly', text: 'Wanna fly, you got to give up the shit that weighs you down.', who: 'Toni Morrison', where: 'Song of Solomon, 1977',
    fits: ['openLots', 'open', 'low'] },
  { id: 'morrison-air', text: 'If you surrendered to the air, you could ride it.', who: 'Toni Morrison', where: 'Song of Solomon, 1977',
    fits: ['busy', 'open', 'night'] },
  // Paul D to Sethe, near the end. Some copies print "You your own best thing".
  { id: 'morrison-best', text: 'You your best thing, Sethe. You are.', who: 'Toni Morrison', where: 'Beloved, 1987',
    fits: ['low', 'doneNone', 'night'] },
  { id: 'oliver-geese', text: 'You do not have to be good. … You only have to let the soft animal of your body love what it loves.', who: 'Mary Oliver', where: '“Wild Geese,” 1986',
    fits: ['open', 'low', 'doneNone', 'late'] },
  { id: 'oliver-summer', text: 'Tell me, what is it you plan to do with your one wild and precious life?', who: 'Mary Oliver', where: '“The Summer Day,” 1990',
    fits: ['empty', 'free', 'morning'] },
  { id: 'woolf-mind', text: 'Lock up your libraries if you like; but there is no gate, no lock, no bolt that you can set upon the freedom of my mind.', who: 'Virginia Woolf', where: 'A Room of One’s Own, 1929',
    fits: ['study'] },
]

// What the day looks like, as tags the quotes are matched on. Only what the
// timeline and check-ins show:
//   done, open — titles;  current, next — { title } or null;  low — a low mood
//   or a bad status logged;  hour — now's hour;  night — said at goodnight
const STUDY = /\b(study|studying|class|lecture|exam|test|quiz|mcat|read|reading|homework|hw|lab|paper|essay|thesis|notes|anki|practice problems?)\b/i
const PEOPLE = /\b(call|text|dinner with|lunch with|coffee|date|mom|dad|friend|friends|party|meet|meeting|hang|visit|birthday)\b/i
export function daySignals({ done = [], open = [], current = null, next = null, low = false, hour = new Date().getHours(), night = false } = {}) {
  const titles = [...done, ...open, current?.title, next?.title].filter(Boolean)
  const tags = new Set()
  if (open.length) tags.add('open')
  if (open.length >= 2) tags.add('openLots')
  if (done.length >= 3) tags.add('doneLots')
  if (!done.length && titles.length) tags.add('doneNone')
  if (!titles.length) tags.add('empty')
  if (current) tags.add('busy')
  if (!current && !open.length && titles.length) tags.add('free')
  if (low) tags.add('low')
  if (hour >= 22 || hour < 4) tags.add('late')
  if (hour >= 4 && hour < 11) tags.add('morning')
  if (night) tags.add('night')
  if (titles.some(t => STUDY.test(t))) tags.add('study')
  if (titles.some(t => PEOPLE.test(t))) tags.add('people')
  return [...tags]
}

// The quote for this moment: the best fit for the day among the ones not said
// lately, so it is a new one every time and comes round again only after
// all the others have been said.
//   seen — ids said before, most recent last;  rand — () => [0, 1)
export function pickQuote({ signals = [], seen = [], rand = Math.random } = {}) {
  const recent = new Set(seen.slice(-(QUOTES.length - 1)))
  const pool = QUOTES.filter(q => !recent.has(q.id))
  // What the day was about (studying, people, a low mood) counts for more than its shape.
  const WEIGHT = { study: 3, people: 3, low: 3 }
  const score = (q) => q.fits.filter(f => signals.includes(f)).reduce((n, f) => n + (WEIGHT[f] || 1), 0)
  const best = Math.max(...pool.map(score))
  const top = pool.filter(q => score(q) === best)
  return top[Math.min(top.length - 1, Math.floor(rand() * top.length))]
}

// The same, remembering on this device what was said.
const SEEN_KEY = 'bloom_quotes_seen'
export function nextQuote(signals) {
  let seen = []
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); if (!Array.isArray(seen)) seen = [] } catch {}
  const q = pickQuote({ signals, seen })
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, q.id].slice(-QUOTES.length))) } catch {}
  return q
}

const list = (names) => (names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`)

// The day as the timeline has it, in at most three short lines.
//   done    — titles finished today
//   open    — titles whose time has passed and that aren't ticked
//   current — { title, endMs } on right now, or null
//   next    — { title, startMs } the next timed thing today, or null
//   effects — names of status effects running now ('Tired', 'Focused')
//   fmt     — ms → '3:00 PM'
export function dayFacts({ done = [], open = [], current = null, next = null, effects = [], fmt = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) } = {}) {
  const lines = []
  if (current) lines.push(`Now: ${current.title}${Number.isFinite(current.endMs) ? `, until ${fmt(current.endMs)}` : ''}.`)
  if (done.length) lines.push(`Done today: ${list(done)}.`)
  if (open.length) lines.push(`Still open: ${list(open)}.`)
  if (next && lines.length < 3) lines.push(`Next: ${next.title} at ${fmt(next.startMs)}.`)
  if (effects.length && lines.length < 3) lines.push(`Logged right now: ${list(effects)}.`)
  if (!lines.length) lines.push('Nothing on today’s timeline yet.')
  return lines.slice(0, 3)
}
