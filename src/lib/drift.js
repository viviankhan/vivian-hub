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
//   wantedWords(text)    → the reminder of it, after "Not yet"
//   notYet(ctx)          → what to say to "Not yet", from what the phone and she already logged
//   driftReminders(ctx)  → reminders for the cloud queue (lib/notifications.js)
//
// The app can't see which app you're in while it's closed, so it only queues the
// moments to look. send-reminders decides then, from what the phone reported
// (lib/usage.js drifting), and asks once for a step.
// Pure: tests/drift.test.mjs.
import { called } from './callYou.js'
import { GRACE_MINS } from './doNow.js'
import { isVideoApp, isAlwaysOn } from './usage.js'

const MIN = 60000, HOUR = 60 * MIN
// Minutes after a step became the one to do.
// The last is for a show that has been on the whole time.
export const LOOK_AT = [8, 13, 18, 28]

const AWAY = /\b(shower|bath|bathe|wash|floss|mouthwash|brush|teeth|dental|tongue|skin ?care|moisturi[sz]er?|sunscreen|shave|lotion|deodorant|get dressed|get ready|make (the |my )?bed|laundry|dishes|dishwasher|vacuum|sweep|mop|tidy|declutter|clean|fold|trash|litter|water (the |my )?plants|gym|work ?out|exercise|stretch|yoga|jog|nap)\b/i
// Named like one of those, but done on a phone or a computer.
const ON_IT = /\b(e-?mails?|inbox|gmail|calls?|texts?|messages?|online|orders?|buy|shop|book|schedule|appointments?|apps?|photos?|files?|data|code|slides?|docs?|spreadsheets?|videos?|research|look up|website|laptop|computer|phone|desktop|bloom)\b/i
export const offPhone = (text) => AWAY.test(String(text || '')) && !ON_IT.test(String(text || ''))

// "Shower" reads as something you do; "Dental hygiene" is only a name.
const ING = { shower: 'showering', bathe: 'bathing', wash: 'washing', floss: 'flossing', brush: 'brushing', shave: 'shaving', get: 'getting', make: 'making', do: 'doing', take: 'taking', vacuum: 'vacuuming', sweep: 'sweeping', mop: 'mopping', tidy: 'tidying', declutter: 'decluttering', clean: 'cleaning', fold: 'folding', water: 'watering', exercise: 'exercising', stretch: 'stretching', jog: 'jogging', nap: 'napping' }
const said = (text) => {
  const t = String(text || '').trim().replace(/[.!?]+$/, '').replace(/^work out\b/i, 'exercise')
  const [, first, rest] = /^(\S+)(.*)$/.exec(t) || [, '', ''], verb = first.toLowerCase()
  return { t, verb: ING[verb] ? verb : '', rest: (/^ (face|hair|teeth|hands|body|legs)$/i.test(rest) ? ' your' : '') + rest }
}
export function driftWords(text) {
  const { t, verb, rest } = said(text)
  return verb ? `Are you ${ING[verb]}${rest} right now?` : `Are you doing ${t} right now?`
}
// Her own words for it (2026-12-26): "gently check in on me 'hey... nickname, you
// wanted to shower right now, right?'"
export function wantedWords(text, nick = '') {
  const { t, verb, rest } = said(text)
  return `${nick ? `Hey ${nick}, you` : 'You'} wanted to ${verb ? verb + rest : `do ${t}`} right now, right?`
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
      if (at > now && at <= last && !smallHours(at)) out.push({ id: `drift:${since}:${n}:${text === it.step ? it.stepKey : it.key}`, at, name: called('Hey', nick), body: driftWords(text), url: `${url}?doing=${encodeURIComponent(text === it.step ? it.stepKey : it.key)}`, trigger: true })
    })
  }
  return out
}

// Bedtime, or ten more minutes would be; the small hours, whatever the plan says (a wind down after midnight can look like the morning's first thing).
export const lateNow = ({ now, bedAt, firstStart, night = false }) => night || smallHours(now)
  || (Number.isFinite(bedAt) && now + LATER_MINS * MIN >= bedAt && now < (firstStart ?? bedAt + 6 * HOUR) - HOUR)
const smallHours = (ms) => new Date(ms).getHours() < 5

// "Not yet." Vivian (2026-12-27): "Bloom needs to basically nudge me when I need help
// coming to my senses". Then, of "Time to put the phone down and shower." over a list
// of her apps and "Keep it quick": "BOSSY AS FUCK". So it only reminds her what she
// wanted, in her words. No orders, no list of what she's been on, and how tired she is
// isn't mentioned.
//   text         what it's time for
//   since        when it became the one to do
//   late         it's bedtime or the middle of the night (lateNow): it's only about bed
//   → { say, seen: a line under it or '', bed: whether it's about bed }
export function notYet({ text, nick = '', sessions = [], since, now, late = false }) {
  if (late) return { say: nick ? `Hey ${nick}, bed instead?` : 'Bed instead?', seen: '', bed: true }
  const last = sessions.filter(x => x.app && x.app !== 'Bloom' && !isAlwaysOn(x.app) && x.e > since && x.s <= now).sort((a, b) => a.s - b.s).pop()
  // She showers with a show on, so it can come along.
  return { say: wantedWords(text, nick), seen: last && isVideoApp(last.app) ? `${last.app} can come with you.` : '' }
}

// "10 more minutes": the same reminder again then, wherever she is.
export const LATER_MINS = 10
export const laterReminder = ({ key, at }, { nick = '', text, url = '/' }) => ({ id: `later:${at}:${key}`, at, name: called('Hey', nick), body: wantedWords(text), url: `${url}?doing=${encodeURIComponent(key)}`, trigger: true })
