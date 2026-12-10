// After bedtime: when an app counts as in use, when Bloom sends a push and a
// check-in (src/lib/nightWatch.js), and that web-sync carries the same rule.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const { nightApp, nightNudge, nightWindow } = await import(resolve(REPO, 'src/lib/nightWatch.js'))
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const T = (hhmm) => Date.parse(`2026-12-11T${hhmm}:00Z`)
const iso = (ms) => new Date(ms).toISOString()
const row = (hhmm, root) => ({ bucket: iso(T(hhmm)), root })
const MIN = 60000

console.log('\n— what is in use —')
const now = T('01:00')
eq('two stretches of Claude in the last 20 min', nightApp([row('00:45', 'claude.ai'), row('00:50', 'anthropic.com')], now), 'Claude')
eq('one stretch is not enough', nightApp([row('00:50', 'claude.ai'), row('00:50', 'anthropic.com')], now), null)
eq('older than 20 min does not count', nightApp([row('00:30', 'claude.ai'), row('00:35', 'claude.ai')], now), null)
eq('mail and music are left out', nightApp([row('00:45', 'gmail.com'), row('00:50', 'gmail.com'), row('00:45', 'spotify.com'), row('00:55', 'scdn.co')], now), null)
eq('the one with more stretches', nightApp([row('00:45', 'claude.ai'), row('00:50', 'claude.ai'), row('00:45', 'youtube.com'), row('00:50', 'ytimg.com'), row('00:55', 'googlevideo.com')], now), 'YouTube')
eq('an unknown site is not named', nightApp([row('00:45', 'example.org'), row('00:50', 'example.org')], now), null)

console.log('\n— when to send —')
const inUse = [row('00:45', 'claude.ai'), row('00:55', 'claude.ai')]
const win = { bed_at: iso(T('00:00')), wake_at: iso(T('08:30')), pushes: 0 }
eq('first push of the night', nightNudge(win, inUse, now), { kind: 'first', app: 'Claude', body: 'Still using Claude? Want to pick this up tomorrow?' })
eq('nothing before bedtime', nightNudge({ ...win, bed_at: iso(T('02:00')) }, inUse, now), null)
eq('nothing after the window', nightNudge({ ...win, wake_at: iso(T('00:59')) }, inUse, now), null)
eq('nothing when nothing is in use', nightNudge(win, [], now), null)
eq('nothing without a saved bedtime', nightNudge({ pushes: 0 }, inUse, now), null)
eq('a push from last night does not count', nightNudge({ ...win, nudged_at: iso(T('00:00') - 20 * 3600000), pushes: 3, reply: 'tomorrow', reply_at: iso(T('00:00') - 19 * 3600000) }, inUse, now).kind, 'first')

const pushed = { ...win, app: 'Claude', nudged_at: iso(now - 20 * MIN), pushes: 1 }
eq('no answer: not again before 30 min', nightNudge(pushed, inUse, now), null)
eq('no answer: check in 30 min after the push', nightNudge({ ...pushed, nudged_at: iso(now - 30 * MIN) }, inUse, now), { kind: 'again', app: 'Claude', body: 'Still using Claude? Want to pick this up tomorrow?' })
eq('no answer, but no longer in use: nothing', nightNudge({ ...pushed, nudged_at: iso(now - 40 * MIN) }, [], now), null)
eq('"tomorrow": nothing more that night', nightNudge({ ...pushed, nudged_at: iso(now - 50 * MIN), reply: 'tomorrow', reply_at: iso(now - 45 * MIN) }, inUse, now), null)
eq('"urgent": 30 min from the answer, not the push', nightNudge({ ...pushed, nudged_at: iso(now - 50 * MIN), reply: 'urgent', reply_at: iso(now - 20 * MIN) }, inUse, now), null)
eq('"urgent": check in after 30 min', nightNudge({ ...pushed, nudged_at: iso(now - 50 * MIN), reply: 'urgent', reply_at: iso(now - 30 * MIN) }, inUse, now), { kind: 'again', app: 'Claude', body: 'Still need more time?' })
eq('an answer to an earlier push does not count for this one', nightNudge({ ...pushed, nudged_at: iso(now - 30 * MIN), pushes: 2, reply: 'tomorrow', reply_at: iso(now - 70 * MIN) }, inUse, now).kind, 'again')
eq('at most 3 pushes a night', nightNudge({ ...pushed, nudged_at: iso(now - 60 * MIN), pushes: 3 }, inUse, now), null)

console.log('\n— with what Bloom knows about tonight —')
const brief = { bed: '12:05 AM', why: 'Coffee with Jillian at 9:00 AM', whyDayMs: now + 3600000, todo: ['Shower', 'Teeth', 'MCAT study'] }
const briefed = { ...win, bed_at: iso(T('01:30')), wake_at: iso(T('10:00')), start_at: iso(T('00:30')), brief }
eq('starts when the time runs short, before bedtime', nightNudge(briefed, inUse, now), { kind: 'first', app: 'Claude', body: 'Hey, still using Claude? Bed by 12:05 AM for Coffee with Jillian at 9:00 AM tomorrow. Still on your plan: Shower, Teeth and MCAT study. Tap to plan tonight.' })
eq('not before that', nightNudge({ ...briefed, start_at: iso(T('01:10')) }, inUse, now), null)
eq('after midnight it is today', nightNudge({ ...briefed, brief: { ...brief, whyDayMs: now - 60000 } }, inUse, now).body.includes('at 9:00 AM today.'), true)
eq('with no day given, no day word', nightNudge({ ...briefed, brief: { ...brief, whyDayMs: undefined } }, inUse, now).body.includes('at 9:00 AM. Still'), true)
eq('never more than 6 hours before bed', nightNudge({ ...briefed, start_at: iso(T('00:30') - 12 * 3600000) }, inUse, T('19:00') - 24 * 3600000 + 3600000), null)
eq('no reason known: bed time alone', nightNudge({ ...briefed, brief: { bed: '12:05 AM', todo: [] } }, inUse, now).body, 'Hey, still using Claude? Bed by 12:05 AM. Tap to plan tonight.')
const fromStart = { ...briefed, app: 'Claude', nudged_at: iso(T('00:30')), pushes: 1 }
eq('a later start_at does not make it a new night', nightNudge({ ...fromStart, start_at: iso(T('00:50')) }, [row('00:50', 'claude.ai'), row('00:55', 'claude.ai')], now).kind, 'again')
eq('no answer: check-in says it again', nightNudge(fromStart, inUse, now).body, 'Still using Claude? Bed by 12:05 AM for Coffee with Jillian at 9:00 AM tomorrow. Still on your plan: Shower, Teeth and MCAT study. Want to pick this up tomorrow?')
const planned = { ...fromStart, reply: 'planned', reply_at: iso(T('00:35')), until_at: iso(T('00:50')), until_label: '11:33 PM' }
eq('a plan: nothing until 30 min after its end', nightNudge(planned, inUse, T('01:15')), null)
eq('then a check-in', nightNudge(planned, [row('01:05', 'claude.ai'), row('01:10', 'claude.ai')], T('01:20')), { kind: 'again', app: 'Claude', body: "Still using Claude? It's past 11:33 PM. Bed by 12:05 AM for Coffee with Jillian at 9:00 AM tomorrow." })

eq('activity from before the window does not count', nightNudge({ ...win, bed_at: iso(T('00:50')) }, [row('00:40', 'claude.ai'), row('00:45', 'claude.ai'), row('00:55', 'claude.ai')], now), null)
eq('two stretches inside the window do', nightNudge({ ...win, bed_at: iso(T('00:48')) }, [row('00:40', 'claude.ai'), row('00:50', 'claude.ai'), row('00:55', 'claude.ai')], now).kind, 'first')

eq('"I’m done" at a plan’s end: nothing more that night', nightNudge({ ...planned, reply: 'done', reply_at: iso(T('00:52')) }, [row('01:05', 'claude.ai'), row('01:10', 'claude.ai')], T('01:30')), null)
eq('after "urgent", the bedtime only', nightNudge({ ...fromStart, reply: 'urgent', reply_at: iso(T('00:30')) }, inUse, now).body, 'Still need more time? Bed by 12:05 AM.')

console.log('\n— tonight’s window —')
const askAt = (d) => ({ '2026-12-10': T('00:00') - 3600000, '2026-12-11': T('23:00') })[d] ?? null
eq('after midnight: last night’s window', nightWindow({ now, today: '2026-12-11', yesterday: '2026-12-10', askAt }), { date: '2026-12-10', bedMs: T('00:00') - 3600000, wakeMs: T('00:00') - 3600000 + 8.5 * 3600000 })
eq('in the afternoon: tonight’s', nightWindow({ now: T('14:00'), today: '2026-12-11', yesterday: '2026-12-10', askAt }).date, '2026-12-11')
eq('no bedtime: no window', nightWindow({ now: T('14:00'), today: '2026-12-11', yesterday: '2026-12-10', askAt: () => null }), null)

console.log('\n— the function carries the same rule —')
const cut = (text) => text.slice(text.indexOf('// <night-watch>'), text.indexOf('// </night-watch>'))
const strip = (t) => t
  .replace(/: \[string, RegExp\]\[\]/g, '').replace(/new Map<string, Set<number>>\(\)/g, 'new Map()')
  .replace(/\?: number/g, '').replace(/: string \| null/g, '').replace(/: any\b/g, '').replace(/: number\b/g, '').replace(/\)!\./g, ').').replace(/\(since as number\)/g, 'since')
  .replace(/\s+/g, ' ')
const fn = readFileSync(resolve(REPO, 'supabase/functions/web-sync/index.ts'), 'utf8')
eq('web-sync’s copy matches src/lib/nightWatch.js', strip(cut(fn)), strip(cut(readFileSync(resolve(REPO, 'src/lib/nightWatch.js'), 'utf8'))))
eq('web-sync checks the night after a read', /const night = await checkNight\(src\.user_id\)/.test(fn), true)

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
