// Bloom never asks with the phone's own pop-up. Vivian (2026-12-27), of the phone's
// "Delete the folder?" box on the Thoughts page: "LOOK AT BLOOM AND HOW IT HANDLES
// DELETING". Deleting is a hold that shows the ×s, or the thing's own ✕, and an Undo
// (PickerRemove.jsx, pushUndo). Something that can't be put back (a paper, a new link,
// restoring a version) takes a second tap on its own button: "Tap again to…". A name
// is typed in place (useRename in TrackerFolder.jsx), never in the phone's prompt box.
// This fails on any confirm() or prompt() in the app's code, so the rule holds everywhere,
// not just where it was last reported. (alert() for an error that stopped a save is a
// separate question, not covered here.)
import fs from 'node:fs'
import path from 'node:path'
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(path.posix.join(d, e.name)) : [path.posix.join(d, e.name)]))
const blank = (s) => s.replace(/[^\n]/g, ' ')
const ASKS = /(?:window\.)?(?<![.\w$])(confirm|prompt)\s*\(/
const found = []
for (const f of files('src').filter(f => /\.jsx?$/.test(f))) {
  // Comments and strings are words about the code, not the code.
  const text = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:'"`\\])\/\/.*$/gm, blank)
  text.split('\n').forEach((l, i) => {
    const code = l.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, '""')
    if (ASKS.test(code)) found.push(`${f}:${i + 1} ${l.trim().slice(0, 120)}`)
  })
}
console.log(found.length ? `  FAIL the phone's own pop-up asks here. Hold → × with Undo, a second tap, or a box to type in:\n${found.join('\n')}` : '  ok   nothing in Bloom asks with the phone’s own pop-up')
if (found.length) process.exit(1)
