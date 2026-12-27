// A note's words and how they look (lib/noteText.js).
import assert from 'node:assert/strict'
import { fromDom, lookFor, putAbove, richOf, toHtml, trimmed } from '../src/lib/noteText.js'
const T = v => ({ nodeType: 3, nodeName: '#text', nodeValue: v, childNodes: [] })
const E = (name, kids = [], at = {}, style = {}) => ({ nodeType: 1, nodeName: name, childNodes: kids.map(k => typeof k === 'string' ? T(k) : k), style, getAttribute: k => at[k] ?? null, hasAttribute: k => k in at })
const read = (...kids) => fromDom(E('DIV', kids))

assert.equal(toHtml({ text: 'Hi\n- a\n- b\n\n1. c' }), '<div>Hi</div><ul><li>a</li><li>b</li></ul><div><br></div><ol><li>c</li></ol>')
assert.equal(toHtml({ text: '<b>x</b> & y' }), '<div>&lt;b&gt;x&lt;/b&gt; &amp; y</div>', 'words are never read as HTML')
assert.equal(toHtml({ text: 'a big day', marks: [[2, 5, 'bi']] }), '<div>a <b><i>big</i></b> day</div>')
assert.equal(toHtml({ text: '3. c\n4. d' }), '<ol start="3"><li>c</li><li>d</li></ol>')

assert.deepEqual(read('one', E('DIV', ['two']), E('DIV', [E('BR')]), E('DIV', ['three'])), { text: 'one\ntwo\n\nthree', marks: [] })
assert.deepEqual(read(E('UL', [E('LI', ['a']), E('LI', [E('B', ['b'])]), E('LI', [E('BR')])]), E('DIV', ['x'])), { text: '- a\n- b\n- \nx', marks: [[6, 7, 'b']] })
assert.equal(read(E('OL', [E('LI', ['a', E('UL', [E('LI', ['in'])])]), E('LI', ['b'])])).text, '1. a\n  - in\n2. b')
assert.deepEqual(read(E('SPAN', ['x'], {}, { fontWeight: 'bold' }), E('STRONG', ['y'])), { text: 'xy', marks: [[0, 2, 'b']] })

const mid = read(E('DIV', ['Hi'], {}, { textAlign: 'center' }), E('UL', [E('LI', [E('B', ['a'])], {}, { textAlign: 'right' })]), E('DIV', ['x']))
assert.deepEqual(mid, { text: 'Hi\n- a\nx', marks: [[5, 6, 'b'], [0, 2, 'c'], [3, 6, 'r']] })
assert.equal(toHtml(mid), '<div style="text-align:center">Hi</div><ul><li style="text-align:right"><b>a</b></li></ul><div>x</div>')

assert.deepEqual(trimmed({ text: '\n a b\n- \n\n', marks: [[2, 5, 'b']] }), { text: 'a b', marks: [[0, 3, 'b']] })
assert.equal(trimmed({ text: '- ' }).text, '', 'an empty bullet is an empty note')
assert.deepEqual(putAbove('top', { text: 'low', marks: [[0, 3, 'i']] }), { text: 'top\n\nlow', marks: [[5, 8, 'i']] })
const note = { text: 'hey', look: lookFor({ text: 'hey', marks: [[0, 1, 'b']] }) }
assert.equal(richOf(note).marks.length, 1)
assert.equal(richOf({ ...note, text: 'oh hey' }).marks.length, 0, 'marks for other words are left out')
console.log('noteText ok')
