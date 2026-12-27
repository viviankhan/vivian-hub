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
//   nudgeWords(text)     → the same, said and not asked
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
import { energyOf } from './energy.js'
import { isTiring } from './care.js'

const MIN = 60000, HOUR = 60 * MIN
const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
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
// Said, not asked. `leave` is what to stop first: "exit Netflix", "put the phone down".
export function nudgeWords(text, leave = '') {
  const { t, verb, rest } = said(text)
  if (verb) return `Time to ${leave ? `${leave} and ` : ''}${verb}${rest}.`
  return leave ? `Time to ${leave}. ${t} is next.` : `Time for ${t}.`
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

// "Not yet." Vivian (2026-12-27), of it asking how she was: "It literally knows what
// I'm doing from logs on me phone so it can extrapolate what to say next". Then, of
// it asking "Want to keep it quick?": "Bloom needs to basically nudge me when I need
// help coming to my senses". So it says what to do now, by name, and what was
// logged. It asks nothing.
//   text         what it's time for
//   since        when it became the one to do
//   putOff       when "10 more minutes" was tapped for it, if it was. It's offered once.
//   late         it's bedtime or the middle of the night (lateNow). Being tired then
//                says nothing ("4:10 AM LIKE ISNT IT OBVIOUS"), so it's only about bed
//   → { say, seen: [lines], more: whether ten more minutes can be had, bed: whether it's about bed }
export function notYet({ text, putOff = 0, sessions = [], since, now, checkins = [], episodes = [], effects = [], late = false }) {
  if (late) return { seen: [], say: `It’s ${clock(now)}. Bed first.`, more: false, bed: true }
  const used = sessions.filter(x => x.app && x.app !== 'Bloom' && !isAlwaysOn(x.app) && x.e > since && x.s <= now).sort((a, b) => a.s - b.s)
  const apps = [...new Set(used.map(x => x.app))], last = used[used.length - 1], seen = []
  const c = [...checkins].map(x => ({ at: Date.parse(x.ts || ''), energy: energyOf(x) })).filter(x => x.at <= now && now - x.at < 4 * HOUR && x.energy != null).sort((a, b) => b.at - a.at)[0]
  const low = !!c && c.energy <= 2.5
  const hard = episodes.filter(e => !e.end && now - Date.parse(e.start) < 24 * HOUR).map(e => effects.find(f => f.id === e.effectId)).filter(isTiring).map(f => f.name)
  if (putOff) seen.push(`You said ${LATER_MINS} more minutes at ${clock(putOff)}.`)
  if (apps.length) {
    const names = apps.length > 4 ? [...apps.slice(0, 3), `${apps.length - 3} more`] : apps
    seen.push(`${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]} since ${clock(Math.max(since, used[0].s))}.`)
  }
  if (low) seen.push(`You logged low energy at ${clock(c.at)}.`)
  if (hard.length) seen.push(`Still going: ${[...new Set(hard)].join(', ')}.`)
  if (low || hard.length) seen.push('Keep it quick.')
  // She showers with a show on, so one can come along.
  const show = last && isVideoApp(last.app) && !putOff ? last.app : ''
  const say = show ? `${nudgeWords(text)} ${show} can come with you.`
    : nudgeWords(text, !apps.length ? '' : apps.length === 1 ? `exit ${last.app}` : 'put the phone down')
  return { seen, say, more: !putOff }
}

// "10 more minutes": then a nudge, wherever she is.
export const LATER_MINS = 10
export const laterReminder = ({ key, at }, { nick = '', text, url = '/' }) => ({ id: `later:${at}:${key}`, at, name: called('Hey', nick), body: `That’s ${LATER_MINS} minutes. ${nudgeWords(text)}`, url: `${url}?doing=${encodeURIComponent(key)}`, trigger: true })
