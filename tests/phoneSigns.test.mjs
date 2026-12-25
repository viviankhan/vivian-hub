// What two location-app reports in a row say about the phone (src/lib/phoneSigns.js),
// and that the copy inside the place-hook function is the same rule.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const { phoneSigns } = await import(resolve(REPO, 'src/lib/phoneSigns.js'))
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
// Rochester MN is at about −92.5°, so local sun time ≈ UTC − 6h10m.
const at = (utc) => Date.parse(utc + 'Z')
const r = (utc, batt, bs) => ({ at: at(utc), batt, bs, lng: -87.8817 })

console.log('\n— charging —')
eq('plugged in between two close reports', phoneSigns(r('2026-12-08T05:00', 40, 1), r('2026-12-08T05:10', 41, 2), 0), ['plug'])
eq('unplugged in the evening is only that', phoneSigns(r('2026-12-08T01:00', 90, 2), r('2026-12-08T01:20', 89, 1), 0), ['unplug'])
eq('a change seen hours later can’t be timed', phoneSigns(r('2026-12-08T18:00', 90, 2), r('2026-12-08T22:00', 60, 1), at('2026-12-08T13:00')), [])
eq('full counts as charging', phoneSigns(r('2026-12-08T01:00', 100, 3), r('2026-12-08T01:10', 100, 2), 0), [])
eq('unknown state says nothing', phoneSigns(r('2026-12-08T01:00', 50, 0), r('2026-12-08T01:10', 50, 2), 0), [])

console.log('\n— in use —')
eq('6 points in 20 minutes, unplugged: in use', phoneSigns(r('2026-12-08T07:00', 60, 1), r('2026-12-08T07:20', 54, 1), 0), ['drain'])
eq('1 point in 40 minutes: idle', phoneSigns(r('2026-12-08T07:00', 60, 1), r('2026-12-08T07:40', 59, 1), 0), [])
eq('no reading while charging', phoneSigns(r('2026-12-08T07:00', 60, 2), r('2026-12-08T07:20', 54, 2), 0), [])
eq('too far apart to say when', phoneSigns(r('2026-12-08T07:00', 60, 1), r('2026-12-08T09:00', 30, 1), at('2026-12-08T06:00')), [])

console.log('\n— up for the day —')
eq('first word after a quiet night is not you waking (the app checks in by itself)', phoneSigns(r('2026-12-08T04:30', 80, 2), r('2026-12-08T13:05', 100, 3), at('2026-12-07T13:00')), [])
eq('the morning unplug', phoneSigns(r('2026-12-08T12:50', 100, 3), r('2026-12-08T13:00', 100, 1), at('2026-12-07T13:00')), ['unplug', 'awake'])
eq('only once a morning', phoneSigns(r('2026-12-08T12:50', 100, 3), r('2026-12-08T13:00', 100, 1), at('2026-12-08T12:30')), ['unplug'])
eq('a long gap in the afternoon is not waking up', phoneSigns(r('2026-12-08T15:00', 80, 1), r('2026-12-08T21:00', 50, 1), 0), [])
eq('nothing without an earlier report', phoneSigns(null, r('2026-12-08T13:00', 100, 1), 0), [])
eq('a late, out-of-order report is ignored', phoneSigns(r('2026-12-08T13:00', 100, 1), r('2026-12-08T12:00', 100, 2), 0), [])

console.log('\n— the function carries the same rule —')
const cut = (text) => text.slice(text.indexOf('// <phone-signs>'), text.indexOf('// </phone-signs>'))
const strip = (t) => t.replace(/: any\b/g, '').replace(/: string\[\]/g, '').replace(/: number\b/g, '').replace(/\s+/g, ' ')
eq('place-hook’s copy matches src/lib/phoneSigns.js', strip(cut(readFileSync(resolve(REPO, 'supabase/functions/place-hook/index.ts'), 'utf8'))), strip(cut(readFileSync(resolve(REPO, 'src/lib/phoneSigns.js'), 'utf8'))))

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
