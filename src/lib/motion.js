// src/lib/motion.js
// The moving things over the app: which are on, and which is in front.
// A list, back to front, in the order they were tapped. 'theme' is the current
// theme's own (bubbles for Bloom, petals for Spring), so it changes with it.
// Until you choose: the theme's own, with the weather over it.
// Pure: tests/motion.test.mjs.
export const MOTIONS = [
  { id: 'weather', label: 'Weather', icon: 'glyph:cloud' }, { id: 'bubbles', label: 'Bubbles', icon: 'glyph:flower' }, { id: 'petals', label: 'Petals', icon: 'glyph:sprout' },
  { id: 'greenleaves', label: 'Leaves', icon: 'glyph:plant2' }, { id: 'leaves', label: 'Fall leaves', icon: 'glyph:leaf' }, { id: 'snow', label: 'Snowflakes', icon: 'glyph:snow' },
]
const OK = new Set(['theme', ...MOTIONS.map(m => m.id)])
// off: the motion switch there was before this list, turned off.
export function readMotions(raw, off = false) {
  try { const v = JSON.parse(raw); if (Array.isArray(v)) return [...new Set(v.filter(x => OK.has(x)))] } catch {}
  return off ? [] : ['theme', 'weather']
}
// What to draw, back to front, each once.
export const drawn = (list, themeOwn) => [...new Set(list.map(x => (x === 'theme' ? themeOwn : x)).filter(Boolean))]
// One tap: on, in front of the rest; or off.
export function toggleMotion(list, id, themeOwn) {
  const rest = list.filter(x => x !== id && !(x === 'theme' && id === themeOwn))
  return drawn(list, themeOwn).includes(id) ? rest : [...rest, id === themeOwn ? 'theme' : id]
}
