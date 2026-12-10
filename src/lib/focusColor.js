// src/lib/focusColor.js
// The background for a full-screen timer (Focus Now, Do this now): the task's
// own colour, made deep enough that white text reads on it. Every task gets the
// same white text this way. Before, a light colour (Rise and Shine's amber, the
// Morning routine's yellow) switched the screen to dark text.
//
// Pure. tests/focusColor.test.mjs.

const FALLBACK = '#4A9EB5'

function rgbOf(hex) {
  let h = typeof hex === 'string' ? hex.trim() : ''
  if (/^#[0-9a-f]{3}$/i.test(h)) h = '#' + h.slice(1).split('').map(c => c + c).join('')
  if (!/^#[0-9a-f]{6}$/i.test(h)) h = FALLBACK
  return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
}
const toHex = (c) => '#' + c.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('')

// WCAG relative luminance, 0 (black) to 1 (white).
function luminance([r, g, b]) {
  const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
// Contrast of white text on this colour (1 to 21).
export const whiteContrast = (hex) => 1.05 / (luminance(rgbOf(hex)) + 0.05)

// The colour, darkened just enough for white text at `ratio` (4.5 is the
// usual bar for normal text). A colour that already passes comes back as is.
export function deepForWhite(hex, ratio = 4.5) {
  const base = rgbOf(hex)
  if (1.05 / (luminance(base) + 0.05) >= ratio) return toHex(base)
  for (let k = 0.04; k <= 1; k += 0.02) {
    const c = base.map(x => x * (1 - k))
    if (1.05 / (luminance(c) + 0.05) >= ratio) return toHex(c)
  }
  return '#000000'
}

// A slightly deeper shade, for the far end of the screen's gradient.
export function deeper(hex, amt = 0.3) {
  return toHex(rgbOf(hex).map(x => x * (1 - amt)))
}
