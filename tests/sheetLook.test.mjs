// Every sheet and dialog wears the theme. Vivian (2026-12-27), of a cream sheet with grey behind it:
// "This interface sucks. Bloom has themes and flavors". So the page behind one is var(--film) and the
// sheet is var(--sheet) (src/styles/index.css), never a grey, a white or a cream of its own.
import { readdirSync, readFileSync } from 'node:fs'
import assert from 'node:assert'
const files = ['src/App.jsx', 'src/styles/index.css', ...readdirSync('src/components').filter(f => /\.(jsx|css)$/.test(f)).map(f => 'src/components/' + f)]
const bad = []
for (const f of files) readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
  if (/^\.(photo-lightbox|papers-zoom|fc-overlay)\b/.test(l)) return   // a photo seen whole, and flashcards: the whole screen, not a sheet
  const at = `${f}:${i + 1}`
  if (/position: ?'?fixed'?[;,] ?inset: ?'?0/.test(l) && /background: ?'?(rgba\(|#|black|white)/.test(l)) bad.push(`${at} covers the page in its own color. Use var(--film).`)
  if (/border-?[rR]adius: ?'?2\dpx 2\dpx 0 0/.test(l) && /background: ?'?(#|white|var\(--cream)/.test(l)) bad.push(`${at} is a sheet in its own color. Use var(--sheet).`)
})
assert.deepEqual(bad, [], '\n' + bad.join('\n') + '\n')
console.log('sheetLook: ok')
