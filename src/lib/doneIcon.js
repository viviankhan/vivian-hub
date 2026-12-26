// What a done circle is filled in with. One choice for each theme, so Winter
// can have its own and Spring another; a check mark until you choose. Kept with
// the rest of the look (lib/prefs.js), so it is the same on every device.
import { resolveSeason } from './appearance.js'

const KEY = 'bloom_done_icons'
export const DONE_ICON_EVENT = 'bloom-done-icon'
export const DONE_ICONS = [
  ['', 'Check'], ['glyph:flower', 'Flower'], ['glyph:flowerTulip', 'Tulip'], ['glyph:leaf', 'Leaf'],
  ['glyph:sun', 'Sun'], ['glyph:snow', 'Snowflake'], ['glyph:star', 'Star'], ['glyph:heart', 'Heart'],
]
const all = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {} } catch { return {} } }
export function doneIcon(theme = resolveSeason().id) { const v = all()[theme]; return typeof v === 'string' ? v : '' }
export function setDoneIcon(icon, theme = resolveSeason().id) {
  const next = { ...all() }
  if (icon) next[theme] = icon; else delete next[theme]
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch {}
  try { window.dispatchEvent(new Event(DONE_ICON_EVENT)) } catch {}
}
