// src/lib/wardrobe.js
// Your own clothes, drawn in Bloom's style: what each one is, its colour and its
// pattern. They come from a photo (components/Wardrobe.jsx) or by hand, and the
// outfit pages use them in place of the stand-ins.
//   { w3f…: { kind: 'sweater', cut: 'hoodie', color: '#3f7a5a', color2: '', pattern: 'plain', name: 'Green sweater', at } }
// Pure: tests/wardrobe.test.mjs.
import { PIECES } from './weather.js'
export const PATTERNS = ['plain', 'stripes', 'checks', 'dots', 'floral']
// The cut of it, which is how it's drawn (components/Clothes.jsx). Vivian (2026-12-28), of a plain top and plain pants
// drawn for hers: "that's pretty clearly dress pants and a turtleneck". The kind stays the broad one, as that's what the
// weather and the categories go by. in: the kinds it can be. word: how its name says it, for a piece saved without one.
export const CUTS = {
  turtleneck: { name: 'Turtleneck', in: ['longsleeve', 'sweater'], word: /\b(turtle|mock|roll|polo)[ -]?necks?\b/i },
  buttonup: { name: 'Button-up shirt', in: ['longsleeve'], word: /\b(button[ -]?(up|down)s?|dress shirt|oxford shirt|collared shirt|flannel shirt)\b/i },
  hoodie: { name: 'Hoodie', in: ['sweater', 'longsleeve'], word: /\b(hoodie|hooded sweat\w*)\b/i },
  cardigan: { name: 'Cardigan', in: ['sweater', 'longsleeve'], word: /\bcardigan\b/i },
  tank: { name: 'Tank top', in: ['tee'], word: /\b(tank( top)?|cami(sole)?)\b/i },
  slacks: { name: 'Dress pants', in: ['trousers'], word: /\b(dress (pants|trousers)|slacks|wide[ -]leg (pants|trousers)|tailored (pants|trousers)|suit (pants|trousers))\b/i },
  jeans: { name: 'Jeans', in: ['trousers'], word: /\b(jeans|denims?)\b/i },
  leggings: { name: 'Leggings', in: ['trousers'], word: /\b(leggings?|yoga pants|tights)\b/i },
  blazer: { name: 'Blazer', in: ['jacket'], word: /\b(blazer|suit jacket)\b/i },
}
const fits = (cut, kind) => !!CUTS[cut]?.in.includes(kind)
export const cutNamed = (name, kind) => Object.keys(CUTS).find(c => fits(c, kind) && CUTS[c].word.test(String(name || ''))) || ''
// '' for the plain one of its kind. 'plain' is the plain one picked by hand, whatever its name says.
export const cutOf = (p) => (p?.cut === 'plain' ? '' : fits(p?.cut, p?.kind) ? p.cut : cutNamed(p?.name, p?.kind))
const HEX = /^#[0-9a-f]{6}$/
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
export function normalizePiece(p) {
  const color = String(p?.color || '').toLowerCase(), color2 = String(p?.color2 || '').toLowerCase()
  if (!PIECES[p?.kind] || !HEX.test(color)) return null
  return { kind: p.kind, ...(p.cut === 'plain' || fits(p.cut, p.kind) ? { cut: p.cut } : {}), color, color2: HEX.test(color2) ? color2 : '', pattern: PATTERNS.includes(p.pattern) ? p.pattern : 'plain', name: String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, 40), at: Number(p.at) || 0 }
}
export const normalizeWardrobe = (v) => Object.fromEntries(Object.entries(obj(v)).filter(([id]) => /^w[0-9a-z]+$/.test(id)).map(([id, p]) => [id, normalizePiece(p)]).filter(x => x[1]).slice(-400))
export const newPieceId = (n = 0) => `w${Date.now().toString(36)}${n.toString(36)}${Math.random().toString(36).slice(2, 6)}`

// An outfit holds your own pieces and stand-ins alike. → { id, kind, name, … } or null when it's gone.
export const pieceOf = (id, wardrobe) => { const p = obj(wardrobe)[id]; return p ? { id, ...p, name: p.name || CUTS[cutOf(p)]?.name || PIECES[p.kind] } : PIECES[id] ? { id, kind: id, name: PIECES[id] } : null }
export const piecesOf = (ids, wardrobe) => ids.map(id => pieceOf(id, wardrobe)).filter(Boolean)

const rgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
export const apart = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }
// The same piece photographed again: same kind and pattern, close in colour, and not known to be another cut.
export function sameAs(piece, wardrobe) {
  const near = Object.entries(obj(wardrobe)).filter(([, p]) => p.kind === piece.kind && p.pattern === piece.pattern && (!cutOf(p) || !cutOf(piece) || cutOf(p) === cutOf(piece))).map(([id, p]) => [apart(p.color, piece.color), id]).sort((a, b) => a[0] - b[0])[0]
  return near && near[0] < 42 ? near[1] : null
}
// What a photo showed → { add: new pieces, wear: every id in it, old and new }.
export function takeIn(found, wardrobe, makeId = newPieceId) {
  const add = {}, wear = []
  found.map(normalizePiece).filter(Boolean).forEach((p, i) => { const have = sameAs(p, { ...obj(wardrobe), ...add }), id = have || makeId(i); if (!have) add[id] = { ...p, at: p.at || Date.now() }; if (!wear.includes(id)) wear.push(id) })
  return { add, wear }
}
// For a kind the weather asks for, your own: the one worn last, else the newest.
export function mineOf(kind, wardrobe, outfits = {}) {
  const own = Object.entries(obj(wardrobe)).filter(([, p]) => p.kind === kind); if (!own.length) return kind
  const last = Object.entries(obj(outfits)).sort().reverse().map(([, o]) => (o.items || []).find(id => own.some(([w]) => w === id))).find(Boolean)
  return last || own.sort((a, b) => b[1].at - a[1].at)[0][0]
}

// ── Categories ────────────────────────────────────────────────
// What a piece is decides which one it's in, so changing the piece moves it.
export const RACKS = [
  { id: 'tops', name: 'Tops', kinds: ['sweater', 'longsleeve', 'tee'] }, { id: 'bottoms', name: 'Bottoms', kinds: ['trousers', 'skirt', 'shorts'] }, { id: 'dresses', name: 'Dresses', kinds: ['dress'] },
  { id: 'coats', name: 'Coats', kinds: ['coat', 'jacket', 'raincoat'] }, { id: 'shoes', name: 'Shoes', kinds: ['shoes', 'boots', 'rainboots', 'sandals'] }, { id: 'extras', name: 'Extras', kinds: ['hat', 'scarf', 'gloves', 'umbrella', 'sunglasses', 'sunhat', 'sunscreen'] },
]
export const rackOf = (kind) => RACKS.find(r => r.kinds.includes(kind))?.id || 'extras'
// Tap one: it goes on in place of what it can't be worn with (other pants, other
// shoes, another coat), and a second tap takes it off. The rest of the outfit stays.
const ONE = ['bottoms', 'coats', 'shoes']
export function putOn(items, id, wardrobe) {
  if (items.includes(id)) return items.filter(x => x !== id)
  const p = pieceOf(id, wardrobe); if (!p) return items
  const rack = rackOf(p.kind), swaps = (x) => { const q = pieceOf(x, wardrobe); return !q || q.kind === p.kind || (ONE.includes(rack) && rackOf(q.kind) === rack) }
  const at = items.findIndex(swaps), rest = items.filter(x => !swaps(x))
  return at < 0 ? [...items, id] : [...rest.slice(0, at), id, ...rest.slice(at)]
}
// What's in a category, in the order asked for: your own, then stand-ins for what you have none of.
//   by: 'weather' what the day asks for first, 'worn' the last worn first, 'color' round the rainbow, then greys
export const SORTS = [['weather', 'Weather'], ['worn', 'Last worn'], ['color', 'Color']]
const hue = (hex) => { const [r, g, b] = rgb(hex).map(v => v / 255), hi = Math.max(r, g, b), d = hi - Math.min(r, g, b); if (d < .1) return 2000 - hi * 100; const h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4; return h * 60 }
export function onRack(rack, wardrobe, { by = 'weather', outfits = {}, suits = [], keep = [], own = false } = {}) {
  const kinds = RACKS.find(r => r.id === rack)?.kinds || RACKS.flatMap(r => r.kinds), mine = Object.entries(obj(wardrobe)).filter(([, p]) => kinds.includes(p.kind)), worn = {}
  for (const [d, o] of Object.entries(obj(outfits)).sort()) for (const id of [...(o.items || []), ...(o.looks || []).flatMap(l => l.items || [])]) worn[id] = d
  const asked = (k) => { const i = suits.indexOf(k); return i < 0 ? 99 : i }, late = (a, b) => (worn[b[0]] || '').localeCompare(worn[a[0]] || '') || b[1].at - a[1].at, kind = (a, b) => kinds.indexOf(a[1].kind) - kinds.indexOf(b[1].kind)
  mine.sort(by === 'color' ? (a, b) => hue(a[1].color) - hue(b[1].color) || late(a, b) : by === 'worn' ? late : (a, b) => asked(a[1].kind) - asked(b[1].kind) || kind(a, b) || late(a, b))
  const spare = own ? [] : kinds.filter(k => keep.includes(k) || !mine.some(([, p]) => p.kind === k)).sort((a, b) => asked(a) - asked(b))
  return [...mine.map(([id]) => id), ...spare]
}
