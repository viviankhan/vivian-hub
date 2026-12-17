// src/lib/morningWords.js
// The good-morning line (Vivian, Dec 17: "Cut it. Make it instead a good
// morning affirmation or quote."). One line a morning, picked by the date so
// the phone and the computer show the same one, and her own mantra is one of
// them. Written in her voice ("I …"), so Bloom isn't telling her what to feel.

export const AFFIRMATIONS = [
  'I can do one thing at a time.',
  'I keep the promises I make to myself.',
  'I am learning something today.',
  'I take care of my body so it can carry me.',
  'I can start small and still start.',
  'I am someone people can count on.',
  'My work matters to the people it is for.',
  'I can be patient with myself and still be disciplined.',
  'I meet today as it comes.',
  'I choose curiosity over worry.',
  'Steady work adds up.',
  'I am grateful for this morning.',
  'I can ask for help when I need it.',
]

// The line for one morning ('YYYY-MM-DD'). Her mantra joins the list.
export function morningLine(dateKey, mantra = '') {
  const own = String(mantra || '').replace(/\s+/g, ' ').trim()
  const list = own ? [own, ...AFFIRMATIONS.filter(a => a !== own)] : AFFIRMATIONS
  const [y, m, d] = String(dateKey || '').split('-').map(Number)
  const day = Number.isFinite(y + m + d) ? Math.floor(Date.UTC(y, m - 1, d) / 86400000) : 0
  return list[((day % list.length) + list.length) % list.length]
}
