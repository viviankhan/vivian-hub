// Whether each executive has answered one of Vivian's messages. An answer is a message from
// that executive whose reply_to is her message's id and that she can see (sent to her or
// to all). A later message about something else, a reply sent only to the other executive,
// or a CHECK-IN OK row, is not an answer, and nothing is guessed from the times.

const EXECS = ['claude-exec', 'chatgpt-exec']

// Rows that only say a check-in ran.
export const isAck = m => /^\s*CHECK-IN OK/i.test(m.subject || '') || /^\s*CHECK-IN OK/i.test(m.body || '')

// Who her message was for: both executives, or the one she picked.
export const expectedFrom = m => (m.recipient === 'all' ? EXECS : EXECS.filter(id => id === m.recipient))

export function answeredBy(m, messages) {
  return expectedFrom(m).filter(id =>
    messages.some(x => x.sender === id && x.reply_to === m.id && !isAck(x) &&
      (x.recipient === 'all' || x.recipient === 'vivian')))
}

// What shows under her message: Answered, Answered by one of them, Seen, Held or Sent.
// name turns an id into the name shown (Claude, ChatGPT).
export function replyState(m, messages, name = id => id) {
  const wanted = expectedFrom(m)
  const got = answeredBy(m, messages)
  if (wanted.length && got.length === wanted.length) return 'Answered'
  if (got.length) return `Answered by ${got.map(name).join(' and ')}`
  if (m.status === 'delivered' || m.status === 'done') return m.handled_by ? `Seen by ${name(m.handled_by)}` : 'Seen'
  if (m.status === 'held') return 'Held'
  return 'Sent'
}
