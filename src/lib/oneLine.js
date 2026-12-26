// src/lib/oneLine.js
// ─────────────────────────────────────────────────────────────
// Which one thing Bloom says above today's timeline. Everything that would
// like to be there comes through here: the first is the line, and the rest
// wait under "Things to check" (components/QuietOffers.jsx).
//
// First what has to be settled now, then what is asking about this moment,
// then what to do next, then what is already over, and records last.
//
//   items: [{ key, kind, about, until, asked, dismissed, version }]
//     about:     what it's about, as ids. Two about the same thing are one.
//     until:     when it stops being worth saying (ms), if it does
//     asked:     you tapped a notification for it, so it goes first
//     dismissed: you already put it away
//     version:   which evidence it rests on, when the same thing can be worth
//                saying again. It's remembered as rememberAs(item), so new
//                evidence is said once and the old stays put away.
//   answered: what's been remembered, { [rememberAs(item)]: time }
//   focus: a timer is running, so only what can't wait is said
//
// Pure: no clock, no storage. tests/oneLine.test.mjs.
// ─────────────────────────────────────────────────────────────

export const URGENT = [
  'fit-back',    // you tapped Undo and something is at the old time
  'fit-ask',     // two things overlap and there was no room
  'cut',         // these need a new time
  'bus',         // on your way home
  'fit-note',    // what Bloom just moved, while Undo still works
]
export const ORDER = [
  ...URGENT,
  'evening',     // you've left work, or it's past when you usually do
  'work-ask', 'work-maybe', 'shorter',
<<<<<<< HEAD
  'eat', 'break', 'easy', 'mood', 'bed', 'report',
  'went',        // how an exam or an interview went, asked when there's an opening
=======
  'eat', 'break', 'easy', 'mood', 'bed', 'outfit',
>>>>>>> origin/main
  'med-note',    // a medication problem you wrote down
  'morning',
  'work',        // what Bloom changed about work today, with a tap to correct it
  'do-now',
  'earlier',     // an earlier time tomorrow
  'did', 'miss', 'cut-later', 'inbox', // from earlier, still open
  'away', 'late', 'pattern', 'insight', 'app', 'night',   // looking back
  'changes', 'taken-off',                      // records
]
const place = (x) => { const i = ORDER.indexOf(x.kind); return x.asked ? -1 : i < 0 ? ORDER.length : i }

// The key it's remembered under, the same `quiet:` ones Mind.jsx keeps.
export const rememberAs = (x) => `quiet:${x.key}${x.version == null ? '' : `@${x.version}`}`

export function rankLines(items, { now = 0, focus = false, answered = {} } = {}) {
  const keys = new Set(), told = new Set()
  return (items || [])
    .filter(x => x && !x.dismissed && !answered[rememberAs(x)] && !(Number.isFinite(x.until) && x.until <= now) && (!focus || URGENT.includes(x.kind)))
    .map((x, i) => ({ x, i }))
    .sort((a, b) => place(a.x) - place(b.x) || a.i - b.i)
    .map(({ x }) => x)
    .filter(x => {
      const about = x.about || []
      if (keys.has(x.key) || (about.length && about.every(id => told.has(id)))) return false
      keys.add(x.key); about.forEach(id => told.add(id))
      return true
    })
}
