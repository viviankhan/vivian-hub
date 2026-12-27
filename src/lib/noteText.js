// src/lib/noteText.js
// A note's words and how they look. The words stay plain ("- milk", "1. eggs"), so search and
// everything else that reads notes reads them as they are. Bold, italic, underline and strike are
// kept beside them as [from, to, 'biu'] places in those words; a line in the center or to the right is
// one of those too, 'c' or 'r', over the whole line.
//   { text, marks }  →  toHtml  →  what's drawn on a card and in the box
//   the box          →  fromDom →  { text, marks }
// Pure: tested in tests/noteText.test.mjs.
const MARK = /^(\s*)(?:([-*•–])|(\d{1,3})[.)])[ \t]+/
const TAGS = { b: 'b', i: 'i', u: 'u', s: 's' }
export const NOTHING = { text: '', marks: [] }

const safe = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// One stretch of the words, with its marks.
function inline(text, marks, from, to) {
  if (from >= to) return '<br>'
  const cuts = [...new Set([from, to, ...marks.flatMap(m => [m[0], m[1]]).filter(n => n > from && n < to)])].sort((a, b) => a - b)
  return cuts.slice(0, -1).map((a, i) => {
    const on = Object.keys(TAGS).filter(k => marks.some(m => m[0] <= a && m[1] > a && m[2].includes(k)))
    return on.map(k => `<${TAGS[k]}>`).join('') + safe(text.slice(a, cuts[i + 1])) + on.reverse().map(k => `</${TAGS[k]}>`).join('')
  }).join('')
}

const SIDE = { c: 'center', r: 'right' }
const sideAt = (marks, from, to) => { const m = marks.find(([a, b, look]) => SIDE[look] && a <= from && b >= to && to > from); return m ? `text-align:${SIDE[m[2]]}` : '' }

export function toHtml({ text = '', marks = [] } = {}) {
  if (!text) return ''
  let html = '', open = null, at = 0
  const close = () => { if (open) html += `</${open.kind}>`; open = null }
  for (const line of text.split('\n')) {
    const m = MARK.exec(line), end = at + line.length, side = sideAt(marks, at, end), sits = side && ` style="${side}"`
    if (!m) { close(); html += `<div${sits}>${inline(text, marks, at, end)}</div>` }
    else {
      const kind = m[2] ? 'ul' : 'ol', pad = m[1], n = Number(m[3])
      if (!open || open.kind !== kind || open.pad !== pad || (kind === 'ol' && n !== open.n + 1)) {
        close()
        html += `<${kind}${pad ? ` data-pad="${pad.length}" style="margin-left:${pad.length * .6}em"` : ''}${kind === 'ol' && n !== 1 ? ` start="${n}"` : ''}>`
      }
      open = { kind, pad, n }
      html += `<li${sits}>${inline(text, marks, at + m[0].length, end)}</li>`
    }
    at = end + 1
  }
  close()
  return html
}

const BLOCK = /^(DIV|P|UL|OL|LI|H[1-6]|BLOCKQUOTE|PRE)$/
const LOOK = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 's', STRIKE: 's', DEL: 's' }
function lookOf(el, now) {
  const css = el.style || {}, line = `${css.textDecoration || ''} ${css.textDecorationLine || ''}`
  const add = (LOOK[el.nodeName] || '') + (/^(bold|[6-9]00)/.test(css.fontWeight || '') ? 'b' : '') + (css.fontStyle === 'italic' ? 'i' : '') + (/underline/.test(line) ? 'u' : '') + (/line-through/.test(line) ? 's' : '')
  return Object.keys(TAGS).filter(k => (now + add).includes(k)).join('')
}

// What's in the box, whichever way the phone or browser built it.
export function fromDom(root) {
  const lines = []
  let cur = null, side = ''
  const start = (lead = '') => { cur = { lead, runs: [], side }; lines.push(cur) }
  const say = (words, look) => words.split('\n').forEach((bit, i) => {
    if (i) { if (!cur) start(); cur = null }
    if (bit) { if (!cur) start(); cur.runs.push([bit, look]) }
  })
  const walk = (el, look, pad) => {
    let n = el.nodeName === 'OL' ? (Number(el.getAttribute('start')) || 1) : 0
    for (const kid of el.childNodes) {
      if (kid.nodeType === 3) { say(kid.nodeValue.replace(/\u00a0/g, ' ').replace(/[\u200b\ufeff]/g, ''), look); continue }
      if (kid.nodeType !== 1) continue
      const name = kid.nodeName, now = lookOf(kid, look)
      if (name === 'BR') { if (!cur) start(); cur = null; continue }
      if (!BLOCK.test(name)) { walk(kid, now, pad); continue }
      if (cur?.runs.length) cur = null
      const was = side, set = kid.style?.textAlign || kid.getAttribute('align') || ''
      if (set) side = set === 'center' ? 'c' : /^(right|end)$/.test(set) ? 'r' : ''
      if (name === 'LI') { start(' '.repeat(pad) + (el.nodeName === 'OL' ? `${n++}. ` : '- ')); walk(kid, now, pad) }
      else if (name === 'UL' || name === 'OL') { cur = null; walk(kid, now, kid.hasAttribute('data-pad') ? Number(kid.getAttribute('data-pad')) : /^(UL|OL|LI)$/.test(el.nodeName) ? pad + 2 : 0) }
      else walk(kid, now, pad)
      cur = null; side = was
    }
  }
  walk(root, '', 0)
  let text = ''
  const marks = [], sides = []
  lines.forEach((line, i) => {
    text += i ? '\n' : ''
    const from = text.length
    text += line.lead
    for (const [bit, look] of line.runs) {
      const last = marks.at(-1)
      if (look) { if (last && last[1] === text.length && last[2] === look) last[1] += bit.length; else marks.push([text.length, text.length + bit.length, look]) }
      text += bit
    }
    if (line.side && text.length > from) sides.push([from, text.length, line.side])
  })
  return { text, marks: [...marks, ...sides] }
}

const within = (marks, from, to) => marks.map(([a, b, look]) => [Math.max(a, from) - from, Math.min(b, to) - from, look]).filter(([a, b]) => a < b)

// Without the empty lines, and empty bullets, at either end.
export function trimmed({ text = '', marks = [] } = {}) {
  const kept = text.replace(/(?:(?:^|\n)[ \t]*(?:(?:-|\d{1,3}\.)[ \t]+)?)+$/, '').trimEnd()
  const from = kept.length - kept.trimStart().length
  return { text: kept.slice(from), marks: within(marks, from, kept.length) }
}

// Words put in above what's already there.
export const putAbove = (words, note) => {
  const now = trimmed(note), lead = words.trim() + (now.text ? '\n\n' : '')
  return { text: lead + now.text, marks: now.marks.map(([a, b, look]) => [a + lead.length, b + lead.length, look]) }
}

// On a saved note the marks say which words they were for. If the words were changed somewhere that
// doesn't know about them, the marks are left out rather than landing on the wrong letters.
export const lookFor = ({ text, marks }) => marks.length ? { for: text, marks } : undefined
export const richOf = (note) => ({ text: note?.text || '', marks: note?.look && note.look.for === note.text && Array.isArray(note.look.marks) ? note.look.marks : [] })
