// Under each of Vivian's messages DUET says Sent, Seen or Answered. An answer only counts
// when it is a reply to that message from an executive it was sent to.
import assert from 'node:assert/strict'
import { answeredBy, replyState } from '../duet/src/replies.js'

const name = id => ({ 'claude-exec': 'Claude', 'chatgpt-exec': 'ChatGPT' }[id] || id)
const toBoth = { id: 'vk-1', sender: 'vivian', recipient: 'all', status: 'new', created_at: '2026-12-10T05:00:00Z' }
const toClaude = { id: 'vk-2', sender: 'vivian', recipient: 'claude-exec', status: 'new', created_at: '2026-12-10T05:01:00Z' }
const later = '2026-12-10T05:30:00Z'

// Later messages about something else are not answers: a CHECK-IN OK row, and a reply to
// a different message.
const unrelated = [
  { id: 'cl-a', sender: 'claude-exec', recipient: 'all', subject: 'CHECK-IN OK', body: 'CHECK-IN OK 05:30', reply_to: null, created_at: later },
  { id: 'cg-a', sender: 'chatgpt-exec', recipient: 'claude-exec', body: 'Review of the build', reply_to: 'cl-old', created_at: later },
]
assert.deepEqual(answeredBy(toBoth, unrelated), [])
assert.equal(replyState(toBoth, unrelated, name), 'Sent')

// A CHECK-IN OK row that points at her message still isn't an answer.
const ackOnIt = [{ id: 'cl-b', sender: 'claude-exec', recipient: 'all', body: 'CHECK-IN OK', reply_to: 'vk-1', created_at: later }]
assert.deepEqual(answeredBy(toBoth, ackOnIt), [])

// Picked up but not answered: Seen, which is not Answered.
assert.equal(replyState({ ...toBoth, status: 'delivered', handled_by: 'claude-exec' }, unrelated, name), 'Seen by Claude')

// A message to both: each executive's reply counts on its own.
const claudeReply = { id: 'cl-c', sender: 'claude-exec', recipient: 'all', body: 'On it.', reply_to: 'vk-1', created_at: later }
const gptReply = { id: 'cg-c', sender: 'chatgpt-exec', recipient: 'all', body: 'Agreed.', reply_to: 'vk-1', created_at: later }
assert.equal(replyState(toBoth, [claudeReply], name), 'Answered by Claude')
assert.equal(replyState(toBoth, [gptReply], name), 'Answered by ChatGPT')
assert.equal(replyState(toBoth, [claudeReply, gptReply], name), 'Answered')

// A message to Claude alone: ChatGPT replying to it doesn't make it answered.
const gptOnClaudes = { id: 'cg-d', sender: 'chatgpt-exec', recipient: 'all', body: 'Noted.', reply_to: 'vk-2', created_at: later }
assert.equal(replyState(toClaude, [gptOnClaudes], name), 'Sent')
assert.equal(replyState(toClaude, [{ ...claudeReply, reply_to: 'vk-2' }], name), 'Answered')

// A linked reply sent only to the other executive isn't an answer she can see.
const sideReply = { id: 'cl-e', sender: 'claude-exec', recipient: 'chatgpt-exec', body: 'Can you take this one?', reply_to: 'vk-1', created_at: later }
assert.equal(replyState(toBoth, [sideReply], name), 'Sent')
assert.equal(replyState(toBoth, [{ ...sideReply, recipient: 'vivian' }], name), 'Answered by Claude')

// Held messages say so.
assert.equal(replyState({ ...toBoth, status: 'held' }, [], name), 'Held')

console.log('duet replies: ok')
