// A repeating task's details (recurring_meta) are one saved value for every
// repeat. Saving it without what this device showed before (`prev`) writes this
// device's whole copy over the account, so a phone holding an older copy puts
// back a setting changed on another device. Vivian (2027-01-01), of her Take
// meds reminder being only at Home again: "Tf that meds doesn't have a location
// bro, or shouldn't". So every save of it in App.jsx says what it changed
// (setRecurringMeta(next, prev), merged in lib/merge3.js). Only "clear all" writes the whole value.
import fs from 'node:fs'
const src = fs.readFileSync('src/App.jsx', 'utf8')
const bad = []
src.split('\n').forEach((l, i) => {
  for (const m of l.matchAll(/setRecurringMeta\(([^()]*)\)\.catch/g)) {
    const args = m[1].trim()
    if (args === '{}') continue
    if (!args.includes(',')) bad.push(`src/App.jsx:${i + 1} ${l.trim().slice(0, 120)}`)
  }
})
console.log(bad.length ? `  FAIL a whole copy of repeat details is saved over the account:\n${bad.join('\n')}` : '  ok   every save of repeat details says what it changed')
if (bad.length) process.exit(1)
