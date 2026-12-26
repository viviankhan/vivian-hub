// src/lib/wardrobe.js
// Your own clothes, drawn in Bloom's style: what each one is, its colour and its
// pattern. They come from a photo (components/Wardrobe.jsx) or by hand, and the
// outfit pages use them in place of the stand-ins.
//   { w3f…: { kind: 'sweater', color: '#3f7a5a', color2: '', pattern: 'plain', name: 'Green sweater', at } }
// Pure: tests/wardrobe.test.mjs.
import { PIECES } from './weather.js'
export const PATTERNS = ['plain', 'stripes', 'checks', 'dots', 'floral']
const HEX = /^#[0-9a-f]{6}$/
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
export function normalizePiece(p) {
  const color = String(p?.color || '').toLowerCase(), color2 = String(p?.color2 || '').toLowerCase()
  if (!PIECES[p?.kind] || !HEX.test(color)) return null
  return { kind: p.kind, color, color2: HEX.test(color2) ? color2 : '', pattern: PATTERNS.includes(p.pattern) ? p.pattern : 'plain', name: String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, 40), at: Number(p.at) || 0 }
}
export const normalizeWardrobe = (v) => Object.fromEntries(Object.entries(obj(v)).filter(([id]) => /^w[0-9a-z]+$/.test(id)).map(([id, p]) => [id, normalizePiece(p)]).filter(x => x[1]).slice(-400))
export const newPieceId = (n = 0) => `w${Date.now().toString(36)}${n.toString(36)}${Math.random().toString(36).slice(2, 6)}`

// An outfit holds your own pieces and stand-ins alike. → { id, kind, name, … } or null when it's gone.
export const pieceOf = (id, wardrobe) => { const p = obj(wardrobe)[id]; return p ? { id, ...p, name: p.name || PIECES[p.kind] } : PIECES[id] ? { id, kind: id, name: PIECES[id] } : null }
export const piecesOf = (ids, wardrobe) => ids.map(id => pieceOf(id, wardrobe)).filter(Boolean)

const rgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
export const apart = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }
// The same piece photographed again: same kind and pattern, close in colour.
export function sameAs(piece, wardrobe) {
  const near = Object.entries(obj(wardrobe)).filter(([, p]) => p.kind === piece.kind && p.pattern === piece.pattern).map(([id, p]) => [apart(p.color, piece.color), id]).sort((a, b) => a[0] - b[0])[0]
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
