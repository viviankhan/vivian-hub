// supabase/functions/send-reminders/index.ts
// ─────────────────────────────────────────────────────────────
// Delivers Bloom reminders as real Web Push notifications — the piece that
// makes a reminder arrive even when Bloom has been fully closed for days.
//
// It is deliberately dumb: the app owns all the "what to remind about and when"
// logic and writes concrete reminders into the `scheduled_pushes` table (see
// src/lib/push.js). This function, woken by a cron job whenever a reminder is
// due (supabase_reminder_scheduler.sql), just finds the ones whose time has
// come and pushes them to the device that queued them.
//
// Runs on Supabase Edge Functions (Deno). Deploy it, set the three VAPID
// secrets, and schedule it every minute — see PUSH_SETUP.md for the walkthrough.
// ─────────────────────────────────────────────────────────────

import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected into every Edge
// Function automatically.
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

// Strip anything a copy/paste can smuggle into a key — whitespace, a trailing
// "=", or standard-base64 "+"/"/" — so setVapidDetails can't be crashed by a
// formatting artifact. VAPID keys must be URL-safe base64 with no padding.
const normKey = (k?: string | null) =>
  (k || '').trim().replace(/\s+/g, '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

// The VAPID *public* key is not secret and must exactly match the one baked
// into the app, so it lives here directly — no hand-entered secret to get
// mistyped. (An env override is honored if ever set to a valid value.)
const VAPID_PUBLIC = normKey(Deno.env.get('VAPID_PUBLIC_KEY')) ||
  'BOzhhdVPYiXuL08Y1WB6y09vKPfoL5PymZNL9ijlMKzVZJgyG4hmpCYFxcnnIS71mO9sInzMs3LBKad6YaBbwgc'
// The *private* key stays a secret (never in this public repo); scrub it too.
const VAPID_PRIVATE = normKey(Deno.env.get('VAPID_PRIVATE_KEY'))
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') || 'mailto:reminders@bloom.app'

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE)
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE)

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

// How late a reminder may still be delivered. A reminder names a moment, so it
// is only worth sending near that moment — one that couldn't go out at its own
// time (the schedule was paused, this function was down, a push kept failing)
// is noise by the time it lands, and arriving hours late is exactly the
// notification the user never asked for. Anything older is retired unsent.
const LATE_GRACE_MS = 10 * 60 * 1000 // 10 minutes
// The same window, handed to the push service: if the device can't be reached
// within it, the message expires there instead of being held and delivered
// whenever the phone next comes back online — which is how a 2 PM reminder
// arrives at 4 PM even though we sent it on time.
const PUSH_TTL_SECONDS = Math.round(LATE_GRACE_MS / 1000)

// Near bedtime the reminder can say which app to leave. Only this function knows
// that, at the moment it sends (the rest of the words come from the app).
//   wind:<date>       half an hour before: adds the app
//   goodnight:<date>  bedtime: adds the app
//   stillup:<date>    half an hour after: sent only if you're in an app, and not
//                     if place-hook already said so tonight ('nudge:bed')
// The rule is src/lib/usage.js, copied here because this function deploys as
// one file (tests/bedNudge.test.mjs keeps them equal).
// <front-app>
// The app you are in at `now`, or '' when that can't be told. rows: the last few
// hours of signals, [{ task_id, at }]. "Opened" and "closed" are worked out as in
// relabel (src/lib/usage.js), not taken from the label. An app nothing has been heard from in
// a long while may have missed its "closed", so it isn't named. Apps that are
// meant to be on at night, or while driving, are never named.
const FRONT_VIDEO = /crunchyroll|netflix|prime video|youtube|hulu|disney|max\b|twitch|tiktok|plex|vlc|tubi|peacock|paramount/i
const FRONT_LEAVE = /spotify|music|podcast|audible|calm|headspace|sleep|clock|alarm|maps|waze|phone|facetime|bloom/i
function frontApp(rows: any, now: number): string {
  const list = (rows || []).map((r: any) => ({ id: String(r.task_id || ''), t: Date.parse(r.at) })).filter((r: any) => r.t <= now).sort((a: any, b: any) => a.t - b.t)
  let front: any = null, prev: any = null, video: any = null, switched = 0
  const seen = new Set()
  for (const { id, t } of list) {
    if (id === 'asleep') { front = null; video = null; continue }
    const m = /^(open|close):(.+)$/.exec(id)
    if (!m) continue
    const app = m[2].trim()
    if (FRONT_VIDEO.test(app)) { video = m[1] === 'open' ? { app, t } : video && video.app === app ? null : video; if (m[1] === 'open') front = null; continue }
    const first = !seen.has(app)
    seen.add(app)
    if (first && m[1] === 'close') continue
    if (front && front.app === app) { prev = front; front = null; switched = t; continue }
    if (prev && prev.app === app && t - switched <= 2000) { prev = null; continue }
    prev = front; front = { app, t }; switched = t
  }
  const at = front && now - front.t < 90 * 60000 ? front : video && now - video.t < 180 * 60000 ? video : null
  return at && !FRONT_LEAVE.test(at.app) ? at.app : ''
}
// </front-app>

// <drifting>
// Whether to ask if you're doing it, `since` being when it was time for something
// away from the phone. true: you've been going between apps up to a few minutes
// ago, or you opened one and are still in it. A show's name: it has been on by
// itself since. That's most likely you doing it with a show on, so it only counts
// once SHOW_MS has gone by. Music is never asked about.
const SHOW_MS = 25 * 60000
function drifting(rows: any, since: number, now: number): any {
  const used: any[] = []
  let show: any = null
  for (const r of [...(rows || [])].sort((a: any, b: any) => Date.parse(a.at) - Date.parse(b.at))) {
    const t = Date.parse(r.at)
    if (t > now) continue
    if (r.task_id === 'asleep') { if (t >= since) return false; show = null; continue }
    const m = /^(open|close):(.+)$/.exec(String(r.task_id || ''))
    if (!m || FRONT_LEAVE.test(m[2])) continue
    const app = m[2].trim()
    // A moment after it opens, the app you came from says it closed.
    if (FRONT_VIDEO.test(app)) show = m[1] === 'open' ? { app, t } : show && show.app !== app ? show : null
    else if (show && t - show.t > 2000) show = null
    if (t >= since && (!used.length || t - used[used.length - 1].t > 2000)) used.push({ app, t })
  }
  if (show && now - show.t < 180 * 60000) return now - since >= SHOW_MS ? show.app : false
  if (used.length >= 3 && now - used[used.length - 1].t <= 5 * 60000) return true
  const app = frontApp(rows, now)
  return !!app && !FRONT_VIDEO.test(app) && used.some((u: any) => u.app === app)
}
// </drifting>

// "Are you showering right now?" (src/lib/drift.js queues it as
// drift:<since>:<n>:<step>). Sent only if you've been on your phone since then,
// once for a step, and not twice in half an hour. From half an hour before
// bedtime the bedtime reminders already say which app to leave.
const DRIFT_APART_MS = 30 * 60 * 1000
// What marks a step as asked. The table refuses a signal over 60 characters, and a
// step inside a step runs past that, so it keeps the end, which names the step.
const driftKey = (step: string) => 'drift:' + step.slice(-54)
// deno-lint-ignore no-explicit-any
async function whileDrifting(r: any): Promise<{ title: string; body: string } | null> {
  const m = /^drift:(\d+):\d+:(.+)$/.exec(String(r.tag))
  if (!m) return null
  const now = Date.now(), since = Number(m[1]), key = driftKey(m[2])
  const { data } = await supabase.from('place_events').select('task_id,at').eq('user_id', r.user_id).eq('kind', 'signal')
    .gt('at', new Date(now - 12 * 3600 * 1000).toISOString()).order('at', { ascending: false }).limit(600)
  const rows = data ?? []
  // deno-lint-ignore no-explicit-any
  if (rows.some((x: any) => x.task_id === key || (String(x.task_id).startsWith('drift:') && now - Date.parse(x.at) < DRIFT_APART_MS))) return null
  const on = drifting(rows, since, now)
  if (!on) return null
  const { data: kept } = await supabase.from('kv_store').select('value').eq('user_id', r.user_id).eq('key', 'sleep_plan').limit(1)
  const plan = kept?.[0]?.value, bed = plan?.bedAt
  if (plan && !plan.off && Number.isFinite(bed) && now > bed - 30 * 60000 && now < (plan.firstStart ?? bed + 6 * 3600 * 1000) - 3600 * 1000) return null
  // Not marked means it would be asked again in five minutes, so then don't ask.
  const { error } = await supabase.from('place_events').insert({ user_id: r.user_id, kind: 'signal', task_id: key })
  if (error) { console.error('[send-reminders] drift not marked:', error.message); return null }
  return { title: r.title, body: typeof on === 'string' ? r.body.replace(/ right now\?$/, ` with ${on} on?`) : r.body }
}

// deno-lint-ignore no-explicit-any
async function atBedtime(r: any): Promise<{ title: string; body: string } | null> {
  const kind = (/^(wind|goodnight|stillup):/.exec(String(r.tag)) || [])[1]
  if (!kind) return { title: r.title, body: r.body }
  const { data } = await supabase.from('place_events').select('task_id,at').eq('user_id', r.user_id).eq('kind', 'signal')
    .gt('at', new Date(Date.now() - 4 * 3600 * 1000).toISOString()).order('at', { ascending: false }).limit(300)
  const app = frontApp(data ?? [], Date.now())
  if (kind === 'wind') return { title: r.title, body: [app && `You’re in ${app}. Finish up there soon.`, r.body].filter(Boolean).join(' ') }
  if (kind === 'goodnight') return { title: r.title, body: app ? `Time to exit ${app}. ${r.body}` : r.body }
  if (!app) return null
  const { data: said } = await supabase.from('place_events').select('at').eq('user_id', r.user_id).eq('kind', 'signal').eq('task_id', 'nudge:bed')
    .gt('at', new Date(Date.now() - 10 * 3600 * 1000).toISOString()).limit(1)
  if (said?.length) return null
  await supabase.from('place_events').insert({ user_id: r.user_id, kind: 'signal', task_id: 'nudge:bed' })
  return { title: r.title, body: `Time to exit ${app}.` }
}

Deno.serve(async () => {
  const now = Date.now()
  const nowISO = new Date(now).toISOString()
  const cutoffISO = new Date(now - LATE_GRACE_MS).toISOString()

  // Claim the due, not-yet-sent reminders, each with the subscription of the
  // device that queued it. claim_due_pushes (supabase_reminders_hardening.sql)
  // marks them sent in the same statement that picks them and skips rows
  // another run holds, so two overlapping runs can never send one reminder
  // twice. Bounded below by the cutoff: past that, a reminder isn't delivered.
  const { data: due, error } = await supabase.rpc('claim_due_pushes', {
    p_now: nowISO,
    p_cutoff: cutoffISO,
    p_limit: 500,
  })

  if (error) return json({ error: error.message }, 500)

  let sent = 0, gone = 0, failed = 0, notThere = 0
  const errors: unknown[] = []
  for (const row of due ?? []) {
    // deno-lint-ignore no-explicit-any
    const sub = (row as any).subscription
    if (!sub) continue
    // The time-based half of an arrival reminder ("at 8 PM if I'm already
    // home") goes out only if your latest check-in is at the place; otherwise
    // its 'arrive' twin keeps waiting for you to get there (place-hook).
    // deno-lint-ignore no-explicit-any
    const r = row as any
    if (r.place) {
      const { data: there } = await supabase.rpc('bloom_user_at', { p_user: r.user_id, p_place: r.place })
      if (!there) { notThere++; continue }
    }
    const words = String(r.tag).startsWith('drift:') ? await whileDrifting(r) : await atBedtime(r)
    if (!words) { notThere++; continue }
    try {
      await webpush.sendNotification(
        sub,
        JSON.stringify({ title: words.title, body: words.body, url: row.url, tag: row.tag }),
        { TTL: PUSH_TTL_SECONDS },
      )
      // Sent: its arrival twin won't fire as well.
      if (r.grp) await supabase.from('scheduled_pushes').update({ sent: true }).eq('device_id', r.device_id).eq('grp', r.grp)
      sent++
    } catch (e) {
      // 404/410 = the browser dropped this subscription; delete it (cascades to
      // its queued pushes) so we stop trying. Anything else is likely transient
      // — the row goes back to unsent and the next run retries it.
      // deno-lint-ignore no-explicit-any
      const err = e as any
      const code = err?.statusCode
      if (code === 404 || code === 410) {
        await supabase.from('push_subscriptions').delete().eq('device_id', row.device_id)
        gone++
      } else {
        // Hand it back unsent so the next run retries it (until the cutoff).
        await supabase.from('scheduled_pushes')
          .update({ sent: false }).eq('device_id', row.device_id).eq('tag', row.tag)
        failed++
        console.error('[send-reminders] push failed:', code, err?.body, err?.message)
        if (errors.length < 3) {
          errors.push({
            statusCode: code ?? null,
            message: err?.message ?? String(e),
            body: err?.body ?? null,
            endpoint: typeof sub?.endpoint === 'string' ? sub.endpoint.slice(0, 50) : null,
          })
        }
      }
    }
  }

  // Retire anything that went past the cutoff while still unsent, so a later run
  // can never pick it up and deliver it long after its moment. It's marked sent
  // rather than deleted so the row still ages out with the rest below, and so a
  // device that re-queues the same tag doesn't resurrect it.
  const { count: missed } = await supabase.from('scheduled_pushes')
    .update({ sent: true }, { count: 'exact' })
    .eq('sent', false).neq('kind', 'arrive').lt('at', cutoffISO)
  // An arrival reminder waits until its `until` (the end of its day).
  await supabase.from('scheduled_pushes').update({ sent: true })
    .eq('sent', false).eq('kind', 'arrive').lt('until', nowISO)

  // Keep the table small: drop anything older than a day (delivered or missed).
  const dayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString()
  await supabase.from('scheduled_pushes').delete().lt('at', dayAgo)

  return json({ ok: true, considered: (due ?? []).length, sent, gone, failed, notThere, missed: missed ?? 0, errors })
})
