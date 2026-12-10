// When each executive next reads the chat. The times are stored on its row in duet_agents
// (schedule = { tz, times: ['06:33', ...], planned }), because neither executive can be
// woken on demand: each one only reads new messages when one of its scheduled runs starts.

const DAY = 24 * 60

// Minutes since midnight in the given time zone, right now.
export function minutesNow(tz, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
    .formatToParts(now)
  const get = t => Number(parts.find(p => p.type === t)?.value || 0)
  return (get('hour') % 24) * 60 + get('minute')
}

function toMinutes(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number)
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null
}

// The first scheduled time strictly after `after` (minutes, may run past midnight into later days).
export function nextRun(times, after) {
  const list = (times || []).map(toMinutes).filter(m => m !== null).sort((a, b) => a - b)
  if (!list.length) return null
  const day = Math.floor(after / DAY)
  for (let d = day; d <= day + 1; d++) {
    for (const m of list) if (d * DAY + m > after) return d * DAY + m
  }
  return null
}

// "10:33 AM", "10:33 AM tomorrow"; names the zone only when the phone is somewhere else.
export function formatRun(min, tz, nowMin) {
  if (min === null) return ''
  const dayOffset = Math.floor(min / DAY) - Math.floor(nowMin / DAY)
  const m = min % DAY
  const h = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0')
  let text = `${h % 12 || 12}:${mm} ${h < 12 ? 'AM' : 'PM'}`
  if (dayOffset === 1) text += ' tomorrow'
  if (dayOffset > 1) text += ` in ${dayOffset} days`
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (here !== tz) text += tz === 'America/Chicago' ? ' Central' : ` (${tz})`
  return text
}

// For the chat: when each executive will next read it, and when ChatGPT's answer will show here.
// ChatGPT writes to the Drive mailbox, so its answer reaches this app at Claude's next run after it.
export function replyTimes(agents, now = new Date()) {
  const claude = agents.find(a => a.id === 'claude-exec')
  const gpt = agents.find(a => a.id === 'chatgpt-exec')
  const tz = claude?.schedule?.tz || gpt?.schedule?.tz || 'America/Chicago'
  const nowMin = minutesNow(tz, now)
  const claudeNext = nextRun(claude?.schedule?.times, nowMin)
  const gptSetUp = gpt && gpt.setup_state !== 'not_set_up' && !gpt.schedule?.planned
  const gptNext = gptSetUp ? nextRun(gpt?.schedule?.times, nowMin) : null
  const gptShows = gptNext !== null ? nextRun(claude?.schedule?.times, gptNext) : null
  return {
    claude: claudeNext === null ? null : formatRun(claudeNext, tz, nowMin),
    chatgptSetUp: Boolean(gptSetUp),
    chatgpt: gptNext === null ? null : formatRun(gptNext, tz, nowMin),
    chatgptShows: gptShows === null ? null : formatRun(gptShows, tz, nowMin),
  }
}
