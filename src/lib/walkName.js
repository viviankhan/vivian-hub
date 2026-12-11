// src/lib/walkName.js
// ─────────────────────────────────────────────────────────────
// A walk your phone logged takes the name you give your own walks. When your
// days plan "Walk Prince" (or "Quick walk with Prince"), a walk logged from
// your check-ins is "Walk Prince", not a plain "Walk".
//
//   titles: the titles planned on the day (and the day before), newest last
// → 'Walk Prince', or null when no walk with someone is planned
//
// Pure: tests/walkName.test.mjs.
// ─────────────────────────────────────────────────────────────

// Words that follow "walk" without being who you walk with.
const NOT_A_NAME = new Set(['to', 'back', 'home', 'the', 'and', 'with', 'in', 'out', 'over', 'up', 'down', 'around', 'mcat', 'quiz', 'night', 'morning', 'evening', 'break', 'time'])

const pattern = /\b[Ww]alk(?:ing|s|ed)?\s+(?:[Ww]ith\s+)?([A-Z][a-z]+)\b/g

export function walkName(titles = []) {
  const count = new Map()
  for (const raw of titles || []) {
    const title = String(raw || '')
    for (const m of title.matchAll(pattern)) {
      const name = m[1]
      if (NOT_A_NAME.has(name.toLowerCase())) continue
      count.set(name, (count.get(name) || 0) + 1)
    }
  }
  let best = null
  for (const [name, n] of count) if (!best || n > best.n) best = { name, n }
  return best ? `Walk ${best.name}` : null
}

// The logged walk's title: "Walk" becomes your name for it; other rides stay.
export const loggedTitle = (title, titles) => (title === 'Walk' ? walkName(titles) || title : title)
