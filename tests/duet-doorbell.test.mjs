// Checks the chat's line about Claude's answer: "answering now" only when a call really started.
import assert from 'node:assert/strict'
import { claudeWaitingLine, wakeFor, usageLines } from '../duet/src/doorbell.js'

const now = new Date('2026-12-10T06:00:00Z')
const ago = m => new Date(now - m * 60000).toISOString()
const msg = { id: 'vk-1', status: 'new', created_at: ago(1) }

// A started call that names the message: answering now.
assert.equal(claudeWaitingLine(msg, { wakes: [{ message_ids: ['vk-1'], status: 'fired', created_at: ago(1) }], now }),
  'Claude is answering now.')
// A call still being made counts too.
assert.equal(claudeWaitingLine(msg, { wakes: [{ message_ids: ['vk-1'], status: 'claimed', created_at: ago(0) }], now }),
  'Claude is answering now.')
// A failed call does not.
assert.equal(claudeWaitingLine(msg, { wakes: [{ message_ids: ['vk-1'], status: 'failed', created_at: ago(1) }], nextTime: '12:17 AM', now }),
  'Claude reads the chat next at 12:17 AM.')
// A call for a different message does not.
assert.equal(claudeWaitingLine(msg, { wakes: [{ message_ids: ['vk-2'], status: 'fired', created_at: ago(1) }], nextTime: '12:17 AM', now }),
  'Claude reads the chat next at 12:17 AM.')
// An old call (over 20 minutes) does not.
assert.equal(wakeFor(msg, [{ message_ids: ['vk-1'], status: 'fired', created_at: ago(25) }], now), null)
// Doorbell working but no call yet: within 2 minutes, only for a fresh, unread message.
assert.equal(claudeWaitingLine(msg, { wakes: [], control: { doorbell_state: 'ok' }, nextTime: '12:17 AM', now }),
  'Claude will start on this within 2 minutes.')
assert.equal(claudeWaitingLine({ ...msg, created_at: ago(30) }, { wakes: [], control: { doorbell_state: 'ok' }, nextTime: '12:17 AM', now }),
  'Claude reads the chat next at 12:17 AM.')
// Doorbell not set up (no token yet): the scheduled time, never "answering".
assert.equal(claudeWaitingLine(msg, { wakes: [], control: { doorbell_state: 'no_token' }, nextTime: '12:17 AM', now }),
  'Claude reads the chat next at 12:17 AM.')

// Usage lines say when the figure was noted, and only show what was reported.
assert.equal(usageLines({}, now).length, 0)
const lines = usageLines({ usage_pct: 62, usage_noted_at: ago(60), chatgpt_usage_pct: 35, chatgpt_usage_noted_at: ago(9) }, now)
assert.equal(lines.length, 2)
assert.match(lines[0], /^Claude: 62% of the week used, as of /)
assert.match(lines[1], /^ChatGPT: 35% of the week used, as of /)

console.log('duet doorbell: ok')
