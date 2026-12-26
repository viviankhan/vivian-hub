// The nudge before bed: which app you're in (lib/usage.js frontApp), what is
// queued around bedtime (lib/goodnight.js nightReminders), and that both edge
// functions carry the same rule.
import { readFileSync } from 'node:fs'
import { frontApp } from '../src/lib/usage.js'
import { nightReminders } from '../src/lib/goodnight.js'
let pass = 0, fail = 0
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n   got ', g, '\n   want', w) } }
const T0 = Date.parse('2026-12-09T23:00:00'), at = (sec) => new Date(T0 + sec * 1000).toISOString()
const rows = (...xs) => xs.map(([task_id, s]) => ({ task_id, at: at(s) })).reverse()
const front = (mins, ...xs) => frontApp(rows(...xs), T0 + mins * 60000)

eq('open and not closed', front(20, ['open:LinkedIn', 0]), 'LinkedIn')
eq('closed', front(20, ['open:LinkedIn', 0], ['close:LinkedIn', 60]), '')
eq('another app took over', front(20, ['open:LinkedIn', 0], ['open:Claude', 60]), 'Claude')
eq('its late “closed”, a moment after the switch', front(20, ['open:Claude', 0], ['open:LinkedIn', 60], ['open:Claude', 61]), 'LinkedIn')
eq('a flipped label: the second signal is it closing', front(20, ['open:Claude', 0], ['open:Claude', 90]), '')
eq('nothing heard for a long while: not named', front(100, ['open:LinkedIn', 0]), '')
eq('a show can run longer', front(100, ['open:Netflix', 0]), 'Netflix')
eq('you said you were asleep', front(20, ['open:Netflix', 0], ['asleep', 60]), '')
eq('music and maps are left alone', [front(5, ['open:Spotify', 0]), front(5, ['open:Google Maps', 0])], ['', ''])
eq('no signals', frontApp([], T0), '')

const bed = Date.parse('2026-12-09T23:30:00'), askAt = (d) => d === '2026-12-09' ? bed : null
const q = (now, medsLeft, nick) => nightReminders({ now: Date.parse(now), askAt, medsLeft, nick })
eq('before, at and after bedtime', q('2026-12-09T20:00:00').map(r => [r.id, (r.at - bed) / 60000, !!r.trigger]), [['wind:2026-12-09', -30, false], ['goodnight:2026-12-09', 0, false], ['stillup:2026-12-09', 30, true]])
eq('meds, with your name', q('2026-12-09T20:00:00', () => true, 'Viv')[0].body, 'Please take your meds, Viv, if you haven’t.')
eq('meds, with no name', q('2026-12-09T20:00:00', () => true)[0].body, 'Please take your meds, if you haven’t.')
eq('nothing about meds when they’re checked off', q('2026-12-09T20:00:00')[0].body, '')
eq('opened ten minutes before: no early one', q('2026-12-09T23:20:00').map(r => r.id.split(':')[0]), ['goodnight', 'stillup'])

const cut = (f) => { const t = readFileSync(new URL('../' + f, import.meta.url), 'utf8'), a = t.indexOf('// <front-app>'); return t.slice(t.indexOf('const FRONT_VIDEO', a), t.indexOf('// </front-app>')).replace(/: (any|number|string)\b/g, '').replace('export ', '').replace(/\(r\)/g, 'r').replace(/\s+/g, ' ') }
for (const f of ['place-hook', 'send-reminders']) eq(`${f} carries the same rule`, cut(`supabase/functions/${f}/index.ts`), cut('src/lib/usage.js'))
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
