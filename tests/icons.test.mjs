// tests/icons.test.mjs — which icon a row shows (src/lib/glyphs.jsx shownIconFor).
// glyphs.jsx is JSX, so it is bundled with esbuild (Vite's own) before import.
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

// Bundled next to node_modules so 'react' resolves.
fs.mkdirSync('node_modules/.cache', { recursive: true })
const dir = fs.mkdtempSync(path.join('node_modules/.cache', 'bloom-icons-'))
const out = path.join(dir, 'glyphs.mjs')
await build({ entryPoints: ['src/lib/glyphs.jsx'], bundle: true, format: 'esm', platform: 'node',
  jsx: 'automatic', outfile: out, external: ['react', 'react/jsx-runtime'], logLevel: 'error' })
const g = await import(pathToFileURL(path.resolve(out)).href)
const { ICONS } = await import(pathToFileURL(path.resolve('src/lib/iconset.js')).href)

// A walk renamed from a drive keeps its car: the title wins.
assert.equal(g.shownIconFor('Walk to Bravo Espresso', 'glyph:car', ''), 'glyph:walk')
assert.equal(g.shownIconFor('Walk back to work', 'glyph:car', ''), 'glyph:walk')
assert.equal(g.shownIconFor('Drive to the lot', 'glyph:walk', ''), 'glyph:car')
assert.equal(g.shownIconFor('Bus to work', 'glyph:car', ''), 'glyph:bus')
// Past tense, as a logged trip reads (Dec 10): a walk logged as "Walked to Bravo" kept a car.
assert.equal(g.shownIconFor('Walked to Bravo', 'glyph:car', ''), 'glyph:walk')
assert.equal(g.shownIconFor('Drove to the lot', 'glyph:walk', ''), 'glyph:car')
assert.equal(g.shownIconFor('Biked home', 'glyph:car', ''), 'glyph:bike')
// A saved icon that isn't a way of travelling is never overridden.
assert.equal(g.shownIconFor('Walk Prince', 'glyph:dog', ''), 'glyph:dog')
assert.equal(g.shownIconFor('Coffee with Ann', 'glyph:heart', ''), 'glyph:heart')
// Only the first word decides: "Plan the drive" keeps whatever was picked.
assert.equal(g.shownIconFor('Plan the drive', 'glyph:bus', ''), 'glyph:bus')
// With no saved icon, a clear title beats the label's icon, so a label's rows differ.
assert.equal(g.shownIconFor('Coffee with Ann', '', 'glyph:heart'), 'glyph:coffee')
assert.equal(g.shownIconFor('Something vague', '', 'glyph:heart'), 'glyph:heart')

// Every icon the title map points at exists, so no row falls back to a letter.
for (const [w, id] of Object.entries(g.INTENT_FOR_TESTS)) {
  assert.ok(ICONS[id] || g.hasGlyph(id), `"${w}" points at missing icon "${id}"`)
}

// Every emoji Bloom swaps for its own icon has a real icon behind it.
const e = await import('../src/lib/emojiGlyph.js')
for (const [emo, id] of Object.entries(e.EMOJI_MAP_FOR_TESTS)) assert.ok(ICONS[id], `${emo} points at missing icon "${id}"`)
assert.equal(e.emojiGlyphId('☀️'), 'sun')
assert.equal(e.emojiGlyphId('🏃‍♀️'), 'run')
assert.equal(e.emojiGlyphId('hello'), '')

fs.rmSync(dir, { recursive: true, force: true })
// A task's own photo stands in for an icon Bloom picked, not for one you did.
assert.equal(g.shownIconFor('Coffee with Ann', null, 'glyph:heart', 'photo:p'), 'photo:p')
assert.equal(g.shownIconFor('Coffee with Ann', g.suggestGlyph('Coffee with Ann'), '', 'photo:p'), 'photo:p')
assert.equal(g.shownIconFor('Coffee with Ann', 'glyph:heart', '', 'photo:p'), 'glyph:heart')
// A meal with no photo gets an icon for the food.
for (const [food, id] of [['2 deviled eggs, 1 Krumkaka, and 3 spoonfuls of soup', 'egg'], ['1 Krumkaka', 'cookie'], ['Ramen', 'bowl'], ['Chicken noodle soup', 'pot'], ['Coffee cake', 'cake'], ['Hot chocolate', 'coffee'], ['Chicken with rice', 'drumstick'], ['Lentil soup', 'pot'], ['Toast', 'bread'], ['Pizza', 'pizza'], ['Leftover curry', 'pot'], ['Black coffee', 'coffee'], ['Salad', 'salad'], ['Zzyzx', 'utensils'], ['Lunch', 'utensils'], ['', 'utensils']]) assert.equal(g.foodGlyph(food), 'glyph:' + id, food)
for (const [, id] of g.FOOD_WORDS_FOR_TESTS) assert.ok(ICONS[id] && /^#[0-9A-F]{6}$/.test(g.GLYPH_HUE_FOR_TESTS[id]), id)
// Its color is the food's own: of the same thing the icon is, by flavor first, and yours over both.
const hue = (food, more) => g.foodColor({ food, ...more }), icon = id => g.GLYPH_HUE_FOR_TESTS[id]
assert.equal(hue('Steak'), icon('steak'))
assert.equal(hue('Broccoli and chicken'), icon('drumstick'), 'the color goes with the icon')
assert.equal(hue('Broccoli'), hue('Spinach'))
assert.notEqual(hue('Tomato soup'), hue('Chicken noodle soup'))
assert.notEqual(hue('Matcha latte'), hue('Black coffee'))
assert.notEqual(hue('Chocolate chip cookies'), hue('Chocolate cake'))
assert.equal(hue('Leftovers', { icon: 'glyph:pizza' }), icon('pizza'))
assert.equal(hue('Lunch'), ''); assert.equal(g.foodLook({ food: 'Lunch' }), undefined)
assert.equal(g.foodLook({ food: 'Steak', color: '#112233' }).background, '#112233')
assert.equal('boxShadow' in g.foodLook({ food: 'Steak' }), false)

console.log('icons: ok')
