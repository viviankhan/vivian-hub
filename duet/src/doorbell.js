// What the chat says about Claude's answer to Vivian's latest message, now that writing in
// the chat can start Claude straight away (the "doorbell", see duet/supabase/duet_doorbell.sql).
// The doorbell writes one row in duet_wakes each time it starts Claude, naming the messages it
// was started for. Only a started run counts as "answering now"; anything else falls back to
// the next scheduled time, so the chat never says Claude is answering when nothing started.

const MIN = 60 * 1000

// The call that covers this message, if one started in the last 20 minutes and hasn't failed.
export function wakeFor(message, wakes, now = new Date()) {
  if (!message) return null
  return (wakes || []).find(w => (w.message_ids || []).includes(message.id) && w.status !== 'failed' &&
    now - new Date(w.created_at) < 20 * MIN) || null
}

// One line, or null when Claude has already answered (the caller decides that).
// nextTime is the "10:17 PM" style time of Claude's next scheduled read, or null.
export function claudeWaitingLine(message, { wakes, control, nextTime, now = new Date() } = {}) {
  if (!message) return null
  const wake = wakeFor(message, wakes, now)
  if (wake) return 'Claude is answering now.'
  const live = control?.doorbell_state === 'ok'
  if (live && message.status === 'new' && now - new Date(message.created_at) < 5 * MIN) {
    return 'Claude will start on this within 2 minutes.'
  }
  return nextTime ? `Claude reads the chat next at ${nextTime}.` : 'Claude has no reading time recorded.'
}

// The usage each executive last reported, for Vivian to see. These are figures someone told
// DUET, not live readings, so the line always says when it was noted.
export function usageLines(control, now = new Date()) {
  if (!control) return []
  const when = ts => {
    const d = new Date(ts)
    const sameDay = d.toDateString() === now.toDateString()
    const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    return sameDay ? t : `${d.toLocaleDateString([], { weekday: 'short' })} ${t}`
  }
  const out = []
  if (control.usage_pct !== null && control.usage_pct !== undefined) {
    out.push(`Claude: ${control.usage_pct}% of the week used, as of ${when(control.usage_noted_at)}` +
      (control.usage_resets_at ? `. Resets ${when(control.usage_resets_at)}.` : '.'))
  }
  if (control.chatgpt_usage_pct !== null && control.chatgpt_usage_pct !== undefined) {
    out.push(`ChatGPT: ${control.chatgpt_usage_pct}% of the week used, as of ${when(control.chatgpt_usage_noted_at)}.`)
  }
  return out
}
