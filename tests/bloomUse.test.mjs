// Unit test for lib/bloomUsePure.js: time in Bloom itself, noted by Bloom.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const { mergeSessions, bloomAppSessions, KEEP_DAYS, CAP_MS } = await import(resolve(REPO, 'src/lib/bloomUsePure.js'))

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const NOW = Date.parse('2026-12-09T15:00:00Z')
const MIN = 60000

eq('the same session from two places is one, with the later end',
  mergeSessions([{ id: 'a-1', s: NOW - 10 * MIN, e: NOW - 8 * MIN }], [{ id: 'a-1', s: NOW - 10 * MIN, e: NOW - 5 * MIN }], NOW),
  [{ id: 'a-1', s: NOW - 10 * MIN, e: NOW - 5 * MIN }])
eq('two devices’ sessions are both kept, oldest first',
  mergeSessions([{ id: 'p-2', s: NOW - 5 * MIN, e: NOW }], [{ id: 'c-1', s: NOW - 60 * MIN, e: NOW - 50 * MIN }], NOW).map(x => x.id),
  ['c-1', 'p-2'])
eq('older than the kept month is dropped',
  mergeSessions([{ id: 'old', s: NOW - (KEEP_DAYS + 1) * 86400000, e: NOW - (KEEP_DAYS + 1) * 86400000 + MIN }], [], NOW), [])
eq('broken entries are ignored',
  mergeSessions([null, { id: 'x', s: 5, e: 1 }, { s: 1, e: 2 }, 'junk'], undefined, NOW), [])
eq('nothing at all is nothing', mergeSessions(null, null, NOW), [])

eq('as app use: named Bloom, exact',
  bloomAppSessions([{ id: 'a', s: NOW, e: NOW + 2 * MIN }]), [{ app: 'Bloom', s: NOW, e: NOW + 2 * MIN, exact: true }])
eq('a few seconds is not counted', bloomAppSessions([{ id: 'a', s: NOW, e: NOW + 3000 }]), [])
eq('the one running now counts from the moment it opens', bloomAppSessions([{ id: 'a', s: NOW, e: NOW, live: true }]).length, 1)
eq('a tab left open for hours counts three hours at most',
  bloomAppSessions([{ id: 'a', s: NOW, e: NOW + 9 * 3600000 }])[0].e - NOW, CAP_MS)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
