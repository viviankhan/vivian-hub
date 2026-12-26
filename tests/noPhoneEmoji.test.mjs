// Nothing Bloom writes on a screen may be a character a phone draws as its own
// emoji: ↔, ▶ and ☀ look like plain text on a computer and turn into a coloured
// emoji on an iPhone. Use a Bloom icon (<InlineIcon id="…" />) or words.
import fs from 'node:fs'
import path from 'node:path'
const EMOJI = /(?![0-9#*©®™])\p{Emoji}/u
// Allowed: the table that turns emojis into icons; a message you send to a friend;
// old entries in the edits log, which that table draws as icons; and joy.js, which
// only looks for the hearts and smiles you type, and shows none.
const FINE = new Set(['src/lib/emojiGlyph.js', 'src/lib/wellness.js', 'src/lib/joy.js', 'src/components/Edits.jsx'])
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(path.posix.join(d, e.name)) : [path.posix.join(d, e.name)]))
const blank = (s) => s.replace(/[^\n]/g, ' ')
const found = []
for (const f of ['src', 'duet'].flatMap(files).filter(f => /\.(jsx?|css|html)$/.test(f) && !FINE.has(f))) {
  const text = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:'"`\\])\/\/.*$/gm, blank)
  text.split('\n').forEach((l, i) => { if (EMOJI.test(l) || /&harr;|\\u2194|\\u\{1f/i.test(l)) found.push(`${f}:${i + 1} ${l.trim().slice(0, 120)}`) })
}
console.log(found.length ? `  FAIL a phone would draw these as emojis:\n${found.join('\n')}` : '  ok   no phone emojis on Bloom’s screens')

const { emojiGlyphId } = await import('../src/lib/emojiGlyph.js')
const log = fs.readFileSync('src/components/Edits.jsx', 'utf8'), left = [...new Set((log.slice(log.indexOf('const EDIT_LOG')).match(new RegExp(EMOJI.source, 'gu')) || []).filter(e => !emojiGlyphId(e)))]
console.log(left.length ? `  FAIL the edits log has emojis with no Bloom icon: ${left.join(' ')}` : '  ok   every one in the edits log has a Bloom icon')
if (found.length || left.length) process.exit(1)
