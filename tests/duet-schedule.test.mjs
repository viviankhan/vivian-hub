// DUET's chat says when each executive next reads it. These cases check that time.
import assert from 'node:assert/strict'
import { nextRun, replyTimes, minutesNow } from '../duet/src/schedule.js'

const claude = { id: 'claude-exec', setup_state: 'set_up', schedule: { tz: 'America/Chicago', times: ['06:33', '07:17', '23:17'] } }
const gptPlanned = { id: 'chatgpt-exec', setup_state: 'not_set_up', schedule: { tz: 'America/Chicago', planned: true, times: ['09:00', '21:00'] } }
const gptLive = { ...gptPlanned, setup_state: 'set_up', schedule: { ...gptPlanned.schedule, planned: false } }

// The next time is strictly later, and wraps to the next day after the last one.
assert.equal(nextRun(['06:33', '07:17'], 6 * 60 + 33), 7 * 60 + 17)
assert.equal(nextRun(['06:33', '07:17'], 8 * 60), 24 * 60 + 6 * 60 + 33)
assert.equal(nextRun([], 0), null)

// 11:20 PM Central on Dec 9: Claude's next run is 6:33 AM the next day.
const late = new Date('2026-12-10T05:20:00Z')
assert.equal(minutesNow('America/Chicago', late), 23 * 60 + 20)
assert.match(replyTimes([claude, gptPlanned], late).claude, /^6:33 AM tomorrow/)

// 7 AM Central: 7:17 AM, same day. ChatGPT's planned times are not shown as real ones.
const morning = new Date('2026-12-10T13:00:00Z')
const t = replyTimes([claude, gptPlanned], morning)
assert.match(t.claude, /^7:17 AM/)
assert.equal(t.chatgptSetUp, false)
assert.equal(t.chatgpt, null)

// Once ChatGPT's own schedule is recorded, its answer shows at Claude's next run after it.
const t2 = replyTimes([claude, gptLive], morning)
assert.match(t2.chatgpt, /^9:00 AM/)
assert.match(t2.chatgptShows, /^11:17 PM/)

console.log('duet schedule: all cases pass')
