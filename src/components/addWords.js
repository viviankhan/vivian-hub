// "Add …" for a list of steps, in the words that fit it (lib/listKind.js). Every
// line that adds a step uses this. `plain` is what it says otherwise.
import { foodGlyph } from '../lib/glyphs.jsx'
import { ADD_WORDS, listKind } from '../lib/listKind.js'

const NO_FOOD = foodGlyph('')
export const addWords = (title, items, plain) => `Add ${ADD_WORDS[listKind({ title, items: (items || []).map(x => x?.text ?? x), isFood: x => foodGlyph(x) !== NO_FOOD })] || plain}`
