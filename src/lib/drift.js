// src/lib/drift.js
// The gentle check-in when it's time for something you do away from the phone and
// you're still on it. Vivian (2026-12-26), in one app after another when the next
// step was Shower: Bloom "didn't notice + did nothing to gently check in on me
// 'hey... nickname, you wanted to shower right now, right?'" Then: "Hey nickname,
// are you showering right now...? Then I can click it and answer it. It can also
// figure out when I'm watching a show and showering simultaneously".
//
//   offPhone(text)       → true for things like a shower, that the phone isn't part of
//   driftWords(text)     → the question
//   driftReminders(ctx)  → reminders for the cloud queue (lib/notifications.js)
//
// The app can't see which app you're in while it's closed, so it only queues the
// moments to look. send-reminders decides then, from what the phone reported
// (lib/usage.js drifting), and asks once for a step.
// Pure: tests/drift.test.mjs.
import { called } from './callYou.js'
import { GRACE_MINS } from './doNow.js'

const MIN = 60000
// Minutes after a step became the one to do.
// The last is for a show that has been on the whole time.
export const LOOK_AT = [8, 13, 18, 28]

const AWAY = /\b(shower|bath|bathe|wash|floss|mouthwash|brush|teeth|dental|tongue|skin ?care|moisturi[sz]er?|sunscreen|shave|lotion|deodorant|get dressed|get ready|make (the |my )?bed|laundry|dishes|dishwasher|vacuum|sweep|mop|tidy|declutter|clean|fold|trash|litter|water (the |my )?plants|gym|work ?out|exercise|stretch|yoga|jog|nap)\b/i
// Named like one of those, but done on a phone or a computer.
const ON_IT = /\b(e-?mails?|inbox|gmail|calls?|texts?|messages?|online|orders?|buy|shop|book|schedule|appointments?|apps?|photos?|files?|data|code|slides?|docs?|spreadsheets?|videos?|research|look up|website|laptop|computer|phone|desktop|bloom)\b/i
export const offPhone = (text) => AWAY.test(String(text || '')) && !ON_IT.test(String(text || ''))

// "Shower" reads as something you do; "Dental hygiene" is only a name.
const ING = { shower: 'showering', bathe: 'bathing', wash: 'washing', floss: 'flossing', brush: 'brushing', shave: 'shaving', get: 'getting', make: 'making', do: 'doing', take: 'taking', vacuum: 'vacuuming', sweep: 'sweeping', mop: 'mopping', tidy: 'tidying', declutter: 'decluttering', clean: 'cleaning', fold: 'folding', water: 'watering', exercise: 'exercising', stretch: 'stretching', jog: 'jogging', nap: 'napping' }
export function driftWords(text) {
  const t = String(text || '').trim().replace(/[.!?]+$/, '').replace(/^work out\b/i, 'exercise')
  const [, first, rest] = /^(\S+)(.*)$/.exec(t) || [, '', ''], ing = ING[first.toLowerCase()]
  if (!ing) return `Are you doing ${t} right now?`
  return `Are you ${ing}${/^ (face|hair|teeth|hands|body|legs)$/i.test(rest) ? ' your' : ''}${rest} right now?`
}

//   items: [{ key, title, step, stepKey, startMs, endMs, since, dose, paused }]
//          the open timed tasks. `step` is the first open step, if it has steps;
//          `since` is when the one you're on became the one to do.
export function driftReminders({ items = [], now, nick = '', url = '/' }) {
  const out = []
  for (const it of items) {
    if (it.dose || it.paused || !Number.isFinite(it.startMs)) continue
    const text = offPhone(it.step) ? it.step : offPhone(it.title) ? it.title : ''
    if (!text) continue
    const since = Math.round(Math.max(it.startMs, it.since || 0)), last = Math.max(it.endMs || 0, it.startMs) + GRACE_MINS * MIN
    LOOK_AT.forEach((m, n) => {
      const at = since + m * MIN
      if (at > now && at <= last) out.push({ id: `drift:${since}:${n}:${text === it.step ? it.stepKey : it.key}`, at, name: called('Hey', nick), body: driftWords(text), url: `${url}?doing=${encodeURIComponent(text === it.step ? it.stepKey : it.key)}`, trigger: true })
    })
  }
  return out
}
