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
// Pure: tests/blobSays.test.mjs.
// ─────────────────────────────────────────────────────────────

export const QUOTES = [
  // In this order no writer follows herself, so the blob and goodnight (one apart) never share one.
  // Epilogue of A Burst of Light. Some copies write "not an act of self-indulgence".
  { text: 'Caring for myself is not self-indulgence, it is self-preservation, and that is an act of political warfare.', who: 'Audre Lorde', where: 'A Burst of Light, 1988' },
  { text: 'The moment we choose to love we begin to move against domination, against oppression.', who: 'bell hooks', where: '“Love as the Practice of Freedom”' },
  { text: 'Wanna fly, you got to give up the shit that weighs you down.', who: 'Toni Morrison', where: 'Song of Solomon, 1977' },
  { text: 'You do not have to be good. … You only have to let the soft animal of your body love what it loves.', who: 'Mary Oliver', where: '“Wild Geese,” 1986' },
  { text: 'My silences had not protected me. Your silence will not protect you.', who: 'Audre Lorde', where: '“The Transformation of Silence into Language and Action,” 1977' },
  { text: 'If you surrendered to the air, you could ride it.', who: 'Toni Morrison', where: 'Song of Solomon, 1977' },
]

// The same quote all day, a different one the next. `shift` moves along the
// list, so the blob and goodnight don't say the same one on the same day.
export function quoteFor(date, shift = 0) {
  const n = [...String(date || '')].reduce((a, c) => a + c.charCodeAt(0), 0)
  return QUOTES[(n + shift) % QUOTES.length]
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
