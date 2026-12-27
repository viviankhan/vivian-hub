// Where the Sleep band sits once the night has something recorded.
import assert from 'node:assert/strict'
import { sleepBandWindow } from '../src/lib/sleep.js'
const day = new Date('2026-12-14T00:00:00').getTime()          // the day shown
const at = (h, m) => day + (h * 60 + m) * 60000
let n = 0
const t = (name, fn) => { fn(); n++; console.log('  ok  ', name) }

// Tonight's band, 11:00 PM to 7:00 AM.
const tonight = { start: 23 * 60, end: 31 * 60 }
t('nothing recorded: the plan stands', () => assert.equal(sleepBandWindow(tonight, '2026-12-14', [], {}, day), null))
t('Goodnight at 10:40 PM starts the band there and keeps the planned wake', () =>
  assert.deepEqual(sleepBandWindow(tonight, '2026-12-14', [], { '2026-12-14': { at: at(22, 40) } }, day), { start: 22 * 60 + 40, end: 31 * 60 }))
t('a logged bedtime wins over Goodnight', () =>
  assert.deepEqual(sleepBandWindow(tonight, '2026-12-14', [{ date: '2026-12-14', bedMs: at(23, 50), bedSrc: 'you' }], { '2026-12-14': { at: at(22, 40) } }, day), { start: 23 * 60 + 50, end: 31 * 60 }))
t('a logged wake-up ends it', () =>
  assert.deepEqual(sleepBandWindow(tonight, '2026-12-14', [{ date: '2026-12-14', bedMs: at(23, 50), bedSrc: 'you', wakeMs: at(31, 35), wakeSrc: 'you' }], {}, day), { start: 23 * 60 + 50, end: 31 * 60 + 35 }))
t('it follows the same night the sidebar draws, and what you logged still wins', () => {
  const seen = { fullS: at(23, 20), fullE: at(31, 30) }
  assert.deepEqual(sleepBandWindow(tonight, '2026-12-14', [], { '2026-12-14': { at: at(22, 40) } }, day, seen), { start: 23 * 60 + 20, end: 31 * 60 + 30 })
  assert.deepEqual(sleepBandWindow(tonight, '2026-12-14', [{ date: '2026-12-14', wakeMs: at(31, 35), wakeSrc: 'you' }], {}, day, seen), { start: 23 * 60 + 20, end: 31 * 60 + 35 })
})
t('other quiet stretches do not move it', () =>
  assert.equal(sleepBandWindow(tonight, '2026-12-14', [{ date: '2026-12-14', bedMs: at(23, 50), bedSrc: 'seen', wakeMs: at(31, 35), wakeSrc: 'seen' }], {}, day), null))
t('a Goodnight from another night is ignored', () =>
  assert.equal(sleepBandWindow(tonight, '2026-12-14', [], { '2026-12-14': { at: at(9, 0) } }, day), null))

// This morning's part of last night, 12:10 AM to 7:00 AM.
const morning = { start: 10, end: 420 }
t('Goodnight at 12:46 AM starts the morning part there', () =>
  assert.deepEqual(sleepBandWindow(morning, '2026-12-13', [], { '2026-12-13': { at: at(0, 46) } }, day), { start: 46, end: 420 }))
t('a bedtime before midnight leaves the morning part starting where it does', () =>
  assert.deepEqual(sleepBandWindow(morning, '2026-12-13', [{ date: '2026-12-13', bedMs: at(-1, 0), bedSrc: 'you', wakeMs: at(7, 35), wakeSrc: 'you' }], {}, day), { start: 10, end: 455 }))
t('down after midnight but before the planned start: it starts there', () =>
  assert.deepEqual(sleepBandWindow({ start: 160, end: 500 }, '2026-12-13', [], {}, day, { fullS: at(2, 0), fullE: at(8, 30) }), { start: 120, end: 510 }))
console.log(`sleepBandWindow: ${n} passed`)
