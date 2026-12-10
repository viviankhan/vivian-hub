// src/lib/nightWatch.js
// ─────────────────────────────────────────────────────────────
// After bedtime: is an app in use, per the DNS log, and should Bloom say so?
// (supabase_night_watch.sql; the web-sync function runs this after each read
// of the log and sends the push.)
//
// The window starts when the time left before bed runs short (lib/tonight.js:
// the night routine and tasks still to do, plus 15 minutes), or at bedtime
// (the goodnight moment Bloom works out), and ends 8½ hours after bedtime. An app counts as in use when it got lookups in two or more
// five-minute stretches in the last 20 minutes, from any device. The log is
// read every 15 minutes, so Bloom notices 15 to 30 minutes late.
//
//   nightApp(rows, now, since) → app name | null (only stretches from `since` on)
//     rows: [{ bucket (ISO), root }] from web_visits
//   nightNudge(watch, rows, now) → { kind: 'first' | 'again', app, body } | null
//     watch: the night_watch row { bed_at, wake_at, start_at, brief, nudged_at,
//       pushes, reply, reply_at, until_at, until_label }
//
// The first push of a night: when an app is in use in the window. After it:
//   - "I'll do it tomorrow", or "I'm done" at a plan's end → nothing more that night.
//   - "It's urgent", or no answer (taken as urgent) → one check-in 30 minutes
//     after (from the answer, or from the push), if an app is still in use.
//   - A plan ("this first, until 11:45 PM") → nothing until 30 minutes after
//     that time, then a check-in if an app is still in use.
//   - At most 3 pushes a night.
//
// The part between the markers is copied into supabase/functions/web-sync;
// tests/nightWatch.test.mjs checks the two are the same.
// ─────────────────────────────────────────────────────────────

// <night-watch>
const NW_RECENT_MS = 20 * 60 * 1000     // "now", for a log read every 15 minutes
const NW_MIN_STRETCHES = 2              // two five-minute stretches, not one stray lookup
const NW_AGAIN_MS = 30 * 60 * 1000      // the check-in after "it's urgent" or no answer
const NW_MAX = 3                        // pushes in one night, at most
const NW_EARLIEST_MS = 6 * 3600 * 1000  // never more than this long before bed
const NW_NIGHT_MS = 12 * 3600 * 1000    // a push this long before bed belongs to an earlier night
// Apps someone opens. Mail, Google, Bloom and music are left out: they look
// things up by themselves, and music may be what she falls asleep to.
const NW_APPS = [
  ['Claude', /(^|\.)(claude\.ai|anthropic\.com|claude\.com)$/],
  ['ChatGPT', /(^|\.)(openai\.com|chatgpt\.com|oaistatic\.com|oaiusercontent\.com)$/],
  ['YouTube', /(^|\.)(youtube\.com|youtu\.be|googlevideo\.com|ytimg\.com|youtube-nocookie\.com)$/],
  ['Crunchyroll', /(^|\.)(crunchyroll\.com|vrv\.co|crunchyrollsvc\.com)$/],
  ['Netflix', /(^|\.)(netflix\.com|nflxvideo\.net|nflximg\.net|nflxso\.net|nflxext\.com)$/],
  ['TikTok', /(^|\.)(tiktok\.com|tiktokv\.com|tiktokcdn\.com|tiktokcdn-us\.com|byteoversea\.com|ibytedtos\.com|musical\.ly)$/],
  ['Instagram', /(^|\.)(instagram\.com|cdninstagram\.com)$/],
  ['Facebook', /(^|\.)(facebook\.com|fbcdn\.net|fb\.com|facebook\.net)$/],
  ['Reddit', /(^|\.)(reddit\.com|redd\.it|redditmedia\.com|redditstatic\.com)$/],
  ['X', /(^|\.)(twitter\.com|x\.com|twimg\.com|t\.co)$/],
  ['Discord', /(^|\.)(discord\.com|discordapp\.com|discord\.gg|discordapp\.net)$/],
  ['Twitch', /(^|\.)(twitch\.tv|ttvnw\.net|jtvnw\.net)$/],
  ['Hulu', /(^|\.)(hulu\.com|hulustream\.com|huluim\.com)$/],
  ['Disney+', /(^|\.)(disneyplus\.com|dssott\.com|bamgrid\.com|disney-plus\.net)$/],
  ['Prime Video', /(^|\.)(primevideo\.com|aiv-cdn\.net|aiv-delivery\.net)$/],
]
function nwName(root) {
  const r = String(root || '').toLowerCase()
  for (const [name, re] of NW_APPS) if (re.test(r)) return name
  return null
}
// since: only activity from the start of the window counts.
function nightApp(rows, now, since) {
  const seen = new Map()
  for (const row of rows || []) {
    const t = Date.parse(row && row.bucket)
    if (!Number.isFinite(t) || t < now - NW_RECENT_MS || t > now || (Number.isFinite(since) && t < since)) continue
    const name = nwName(row.root)
    if (!name) continue
    if (!seen.has(name)) seen.set(name, new Set())
    seen.get(name).add(t)
  }
  let best = null, most = 0
  for (const [name, set] of seen) if (set.size >= NW_MIN_STRETCHES && set.size > most) { best = name; most = set.size }
  return best
}
function nwList(xs) { return xs.length <= 2 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` }
function nightNudge(watch, rows, now) {
  if (!watch) return null
  const bed = Date.parse(watch.bed_at), wake = Date.parse(watch.wake_at)
  if (!Number.isFinite(bed) || !Number.isFinite(wake)) return null
  // From when the time left runs short (start_at), or bedtime when Bloom didn't say.
  const start = Date.parse(watch.start_at)
  const from = Number.isFinite(start) ? Math.max(Math.min(start, bed), bed - NW_EARLIEST_MS) : bed
  if (now < from || now >= wake) return null
  const app = nightApp(rows, now, from)
  if (!app) return null
  // What Bloom wrote for tonight: { bed: '12:05 AM', why: 'Coffee with Jillian at 9:00 AM',
  // whyDayMs: the start of that thing's day, so after midnight it reads "today", todo: ['Shower', 'MCAT study'] }
  const b = watch.brief && typeof watch.brief === 'object' ? watch.brief : {}
  const whyDay = Number.isFinite(b.whyDayMs) ? (now >= b.whyDayMs ? ' today' : ' tomorrow') : ''
  const bedLine = b.bed ? ` Bed by ${b.bed}${b.why ? ` for ${b.why}${whyDay}` : ''}.` : ''
  const todo = Array.isArray(b.todo) ? b.todo.filter(Boolean).map(String).slice(0, 3) : []
  // "On your plan", not "to do": something done but not ticked may still be listed.
  const todoLine = todo.length ? ` Still on your plan: ${nwList(todo)}.` : ''
  const nudged = Date.parse(watch.nudged_at)
  if (!Number.isFinite(nudged) || nudged < bed - NW_NIGHT_MS) {
    // A question: the log shows recent activity, possibly from another device.
    return { kind: 'first', app, body: bedLine ? `Hey, still using ${app}?${bedLine}${todoLine} Tap to plan tonight.` : `Still using ${app}? Want to pick this up tomorrow?` }
  }
  if ((Number(watch.pushes) || 0) >= NW_MAX) return null
  const replyAt = Date.parse(watch.reply_at)
  const answered = Number.isFinite(replyAt) && replyAt >= nudged
  // "Tomorrow", or "I'm done" when a plan's time was up: nothing more that night.
  if (answered && (watch.reply === 'tomorrow' || watch.reply === 'done')) return null
  // "This first, until 11:45": nothing until then (Bloom on the phone reminds
  // you at 11:45), then a check-in 30 minutes after if it is still in use.
  if (answered && watch.reply === 'planned') {
    const until = Date.parse(watch.until_at)
    if (Number.isFinite(until)) {
      if (now - until < NW_AGAIN_MS) return null
      return { kind: 'again', app, body: `Still using ${app}? It's past ${watch.until_label || 'the time you planned'}.${bedLine}` }
    }
  }
  if (now - (answered ? replyAt : nudged) < NW_AGAIN_MS) return null
  const urgent = answered && (watch.reply === 'urgent' || watch.reply === 'planned')
  return { kind: 'again', app, body: urgent ? `Still need more time?${b.bed ? ` Bed by ${b.bed}.` : ''}` : `Still using ${app}?${bedLine}${todoLine} Want to pick this up tomorrow?` }
}
// </night-watch>

export { nightApp, nightNudge, NW_APPS }

// The window to save for tonight: from the goodnight moment to 8½ hours after.
// askAt(date) → ms | null (Mind's). → { bedMs, wakeMs } | null
export const NIGHT_WATCH_HOURS = 8.5
export function nightWindow({ now, today, yesterday, askAt }) {
  for (const date of [yesterday, today]) {
    const bedMs = askAt(date)
    if (!Number.isFinite(bedMs)) continue
    const wakeMs = bedMs + NIGHT_WATCH_HOURS * 3600000
    if (now < wakeMs) return { date, bedMs, wakeMs }
  }
  return null
}
