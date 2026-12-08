// src/lib/heyBloom.js
// ─────────────────────────────────────────────────────────────
// "Hey Bloom, I need to buy paper towels" → a to-do.
//
// The words come from an iPhone Shortcut (dictated, then sent to the
// hey-bloom function), so this has to cope with how people talk: a lead-in
// ("I need to", "remind me to"), maybe a day ("on Friday", "tonight"), and
// the thing itself. No day said means tomorrow: you are telling Bloom now
// because you can't do it now.
//
// The function deploys as one file, so this rule is copied into
// supabase/functions/hey-bloom/index.ts between the <hey-bloom> marks
// (tests/heyBloom.test.mjs keeps the two equal).
// ─────────────────────────────────────────────────────────────

// <hey-bloom>
const HB_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const HB_LEAD = [
  /^(hey|hi|ok|okay)\s+bloom\b[\s,.:!-]*/i,
  /^(please|so|um+|uh+|and)\b[\s,]*/i,
  /^(can|could|will|would)\s+you\s+/i,
  /^(remind|tell)\s+me\s+(to\s+|that\s+i\s+(need|have)\s+to\s+)?/i,
  /^(don'?t|do\s+not)\s+let\s+me\s+forget\s+(to\s+)?/i,
  /^i\s*('ve|\s+have)?\s*(really\s+)?(gotta|need|have|got|ought|want|should|must)\b\s*(to\s+)?/i,
  /^(add|put|make)\s+(a\s+)?(to-?\s?do|task|reminder|note)?\s*(to|for|that\s+says|:)?\s*/i,
]
const hbAddDays = (iso, n) => {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
// said: what was dictated. today: 'YYYY-MM-DD' where you are.
// → { text, date, when } or null when nothing usable was said.
//   when is how to say the day back: 'today' | 'tomorrow' | 'Friday'.
function heyBloom(said, today) {
  let s = String(said || '').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim()
  for (let moved = true; moved;) {
    moved = false
    for (const re of HB_LEAD) {
      const t = s.replace(re, '')
      if (t !== s && t.trim()) { s = t.trim(); moved = true }
    }
  }
  let date = hbAddDays(today, 1), when = 'tomorrow'
  const take = (re) => { const m = s.match(re); if (m) s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).trim(); return m }
  const dayRe = new RegExp(`\\b(?:(?:on|by|this|next|for)\\s+)?(${HB_DAYS.join('|')})\\b`, 'i')
  let m
  if (take(/\b(?:(?:by|for|before)\s+)?(?:tomorrow)(?:\s+(?:morning|afternoon|evening|night))?\b/i)) { /* the default */ }
  else if (take(/\b(?:(?:by|for)\s+)?(?:today|tonight|this\s+(?:morning|afternoon|evening))\b/i) || take(/\blater\s+today\b/i)) { date = today; when = 'today' }
  else if ((m = take(dayRe))) {
    const want = HB_DAYS.indexOf(m[1].toLowerCase())
    const now = new Date(today + 'T12:00:00Z').getUTCDay()
    const ahead = ((want - now + 7) % 7) || 7
    date = hbAddDays(today, ahead)
    when = HB_DAYS[want][0].toUpperCase() + HB_DAYS[want].slice(1)
  }
  s = s.replace(/\s+/g, ' ').replace(/^[\s,.:;-]+|[\s,.:;!-]+$/g, '').trim()
  if (!s) return null
  return { text: s[0].toUpperCase() + s.slice(1), date, when }
}
// </hey-bloom>

// Is now a fair moment to be offered one more thing? The read is your newest
// mood check-in of the day (1 rough … 5 good): a low one holds the offers
// back until a better one comes in. No check-in yet today counts as fine;
// Bloom only holds back on something you told it.
function moodOkay(checkins, today) {
  const mine = (checkins || []).filter(c => c && c.date === today && c.ts).sort((a, b) => String(a.ts).localeCompare(String(b.ts)))
  const last = mine[mine.length - 1]
  if (!last) return true
  const v = Number(last.moodFine ?? last.mood)
  return !Number.isFinite(v) || v >= 2.5
}

export { heyBloom, moodOkay }
