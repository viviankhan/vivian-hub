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
// And every one has the same buttons: "Everything can just have edit, save, exit as the fundamental functions" (2026-12-27).
// × is the only way out (SheetHead.jsx), and a sheet is .mind-scrim > .mind-sheet, never one drawn by hand.
const own = { 'src/App.jsx': 1, 'src/components/AddItemModal.jsx': 1 }   // Settings, and the task sheet, which has its own header
const pages = /(Informatics|PlacesDay|ThoughtsBoard|TrackerFolder|NotificationsSettings|Today|NestedStepControls|StepMinutes|BloomWellness|PaperAdd|AddItemModal)\.jsx$/   // small forms on a page or in a row, not sheets
for (const f of files.filter(f => f.endsWith('.jsx'))) {
  const t = readFileSync(f, 'utf8')
  if ((t.match(/background: ?'var\(--film\)'/g) || []).length > (own[f] || 0)) bad.push(`${f} draws a sheet by hand. Use mind-scrim and mind-sheet, with SheetHead on top.`)
  if (/mind-sheet|SheetHead/.test(t) && (/>Close<\/button>/.test(t) || (!pages.test(f) && />(Cancel|Undo)<\/button>/.test(t)))) bad.push(`${f} has a Close, Cancel or Undo button. The × does that (SheetHead.jsx).`)
}
// A font Bloom doesn't load is drawn as the phone's own heavy one. 'Fraunces' was named for the titles and never loaded.
const loaded = readFileSync('index.html', 'utf8').replace(/\+/g, ' ')
for (const f of [...files, 'src/styles/daybreak.css', 'src/styles/blobs.css', 'src/styles/living.css']) for (const [, font] of readFileSync(f, 'utf8').matchAll(/'([A-Z][\w ]+)', (?:Georgia|serif)/g)) if (!['Iowan Old Style', 'Times New Roman'].includes(font) && !loaded.includes(font)) bad.push(`${f} uses ${font}, which Bloom doesn't load. Titles are 'Cormorant Garamond'.`)
// A day or a time is picked with Bloom's own (DateField, TimeField), never the phone's.
for (const f of files.filter(f => f.endsWith('.jsx'))) readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (!/^\s*(\/\/|\{?\/\*)/.test(l) && /<input[^>]*type=["'{]+(date|time|datetime-local|month|week)\b/.test(l)) bad.push(`${f}:${i + 1} opens the phone's picker. Use DateField, TimeField or DayTimeField.`) })
assert.deepEqual(bad, [], '\n' + bad.join('\n') + '\n')
console.log('sheetLook: ok')
