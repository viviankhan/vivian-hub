// supabase/functions/place-hook/index.ts
// ─────────────────────────────────────────────────────────────
// The link an iPhone Shortcut opens when you arrive at or leave a place, so
// Bloom knows where you were even while it's closed. Two forms:
//
//   • A check-in — the same link for every automation. The "Bloom check-in"
//     shortcut fills in where the phone is; Bloom matches it to your places.
//         GET /functions/v1/place-hook?k=<your key>&lat=<latitude>&lng=<longitude>
//
//   • OwnTracks (the iPhone app that reports where you are in the background,
//     no Shortcuts). In its HTTP mode it POSTs JSON here:
//         POST /functions/v1/place-hook?k=<your key>
//         { "_type": "location", "lat": 45.3929, "lon": -87.8517, "tst": 1764803400 }
//     Each location becomes a check-in at the time it was taken (tst), so ones
//     it queued without signal land when they happened. Anything else it sends
//     (waypoints, status) is acknowledged and ignored. It wants a JSON reply.
//
//   • One item's arrive/leave (the first version, kept so old automations
//     still work).
//         GET /functions/v1/place-hook?k=<your key>&t=<item id>&e=arrive|leave
//
//   • A phone signal — a Shortcuts automation saying the phone is in use, so
//     Bloom can tell when you went to bed and when you got up:
//         GET /functions/v1/place-hook?k=<your key>&s=active|awake|asleep|plug|unplug
//     "awake" (the alarm was stopped, Sleep turned off) also sends the
//     good-morning notification that opens the mantra session.
//
// No sign-in (a Shortcut can't sign in): the private key from place_hook_keys
// says whose it is. It writes one place_events row and nothing else. See
// supabase_place_hooks.sql for the tables.
//
//     supabase functions deploy place-hook
// ─────────────────────────────────────────────────────────────

import webpush from 'npm:web-push@3.6.7'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''

// Arrival reminders ("remind me when I get home") go out from here, the moment
// the check-in that satisfies them comes in — same push identity as
// send-reminders.
const normKey = (k?: string | null) =>
  (k || '').trim().replace(/\s+/g, '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const VAPID_PUBLIC = normKey(Deno.env.get('VAPID_PUBLIC_KEY')) ||
  'BOzhhdVPYiXuL08Y1WB6y09vKPfoL5PymZNL9ijlMKzVZJgyG4hmpCYFxcnnIS71mO9sInzMs3LBKad6YaBbwgc'
const VAPID_PRIVATE = normKey(Deno.env.get('VAPID_PRIVATE_KEY'))
let pushReady = false
try { webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') || 'mailto:reminders@bloom.app', VAPID_PUBLIC, VAPID_PRIVATE); pushReady = !!VAPID_PRIVATE } catch { pushReady = false }

// Send whatever arrival reminders this check-in satisfies. Never lets a push
// problem fail the check-in itself.
async function sendArrivals(userId: string, lat: number, lng: number): Promise<number> {
  if (!pushReady) return 0
  try {
    const res = await db('rpc/claim_arrival_pushes', {
      method: 'POST',
      body: JSON.stringify({ p_user: userId, p_lat: lat, p_lng: lng, p_now: new Date().toISOString() }),
    })
    if (!res.ok) return 0
    const rows = await res.json()
    // Several things waiting for the same arrival (walk the dog, shower, bed,
    // meds — all "when I get home") go out as ONE notification per device,
    // not a burst: "You're home: Walk Prince · Shower · Sleep Tight".
    // deno-lint-ignore no-explicit-any
    const byDevice = new Map<string, any[]>()
    for (const r of rows || []) byDevice.set(r.device_id, [...(byDevice.get(r.device_id) || []), r])
    const messages = [...byDevice.values()].map(list => {
      if (list.length === 1) return list[0]
      const place = (String(list[0].body || '').match(/got to (.+?)\.?$/) || [])[1] || 'there'
      return { ...list[0], title: `You're at ${place}`, body: list.map(r => r.title).join(' · '), tag: `arrive:${list[0].tag}` }
    })
    let sent = 0
    for (const r of messages) {
      try {
        await webpush.sendNotification(r.subscription, JSON.stringify({ title: r.title, body: r.body, url: r.url, tag: r.tag }), { TTL: 600 })
        sent++
      } catch (e) {
        // deno-lint-ignore no-explicit-any
        const code = (e as any)?.statusCode
        if (code === 404 || code === 410) await db(`push_subscriptions?device_id=eq.${encodeURIComponent(r.device_id)}`, { method: 'DELETE' })
        else console.error('[place-hook] arrival push failed:', code, (e as Error)?.message)
      }
    }
    return sent
  } catch (e) {
    console.error('[place-hook] arrivals:', (e as Error)?.message)
    return 0
  }
}

// "Good morning" to every device of yours, when the phone says you're up.
// Never lets a push problem fail the signal itself.
async function sendMorning(userId: string): Promise<number> {
  if (!pushReady) return 0
  try {
    const res = await db(`push_subscriptions?user_id=eq.${userId}&select=device_id,subscription`)
    if (!res.ok) return 0
    let sent = 0
    for (const r of await res.json()) {
      try {
        await webpush.sendNotification(r.subscription, JSON.stringify({
          title: 'Good morning', body: 'I can begin with one small thing.', url: './?morning=1', tag: 'bloom-morning',
        }), { TTL: 3 * 3600 })
        sent++
      } catch (e) {
        // deno-lint-ignore no-explicit-any
        const code = (e as any)?.statusCode
        if (code === 404 || code === 410) await db(`push_subscriptions?device_id=eq.${encodeURIComponent(r.device_id)}`, { method: 'DELETE' })
        else console.error('[place-hook] morning push failed:', code, (e as Error)?.message)
      }
    }
    return sent
  } catch (e) {
    console.error('[place-hook] morning:', (e as Error)?.message)
    return 0
  }
}

// ── What the phone says about itself, with no Shortcuts ─────────
// OwnTracks sends battery level and charging state with each report. From two
// reports in a row: plugged in / unplugged / draining fast (in use) / up for
// the day. The rule is src/lib/phoneSigns.js, copied here because this
// function deploys as one file (tests/phoneSigns.test.mjs keeps them equal).
// <phone-signs>
const PS_NEAR_MS = 45 * 60 * 1000      // two reports this close can time a change
const DRAIN_PER_HOUR = 8, DRAIN_MIN = 2
const psCharging = (bs: any) => bs === 2 || bs === 3   // OwnTracks: 1 unplugged, 2 charging, 3 full
// prev / cur: { batt, bs, at (ms), lng }. lastAwakeMs: the last 'awake' Bloom has.
// → signal names for the moment of `cur`.
function phoneSigns(prev: any, cur: any, lastAwakeMs: number): string[] {
  if (!prev || !(cur.at > prev.at)) return []
  const out: string[] = []
  const gap = cur.at - prev.at
  const known = (b: any) => b === 1 || b === 2 || b === 3
  const flipped = known(prev.bs) && known(cur.bs) && psCharging(prev.bs) !== psCharging(cur.bs)
  if (flipped && gap <= PS_NEAR_MS) out.push(psCharging(cur.bs) ? 'plug' : 'unplug')
  if (Number.isFinite(prev.batt) && Number.isFinite(cur.batt) && !psCharging(prev.bs) && !psCharging(cur.bs) && gap >= 2 * 60000 && gap <= PS_NEAR_MS) {
    const drop = prev.batt - cur.batt
    if (drop >= DRAIN_MIN && drop / (gap / 3600000) >= DRAIN_PER_HOUR) out.push('drain')
  }
  // Morning, by the sun where the phone is (15° of longitude an hour): close
  // enough to tell 7 AM from 7 PM without knowing the time zone.
  const d = new Date(cur.at)
  const solar = (((d.getUTCHours() + d.getUTCMinutes() / 60 + (Number.isFinite(cur.lng) ? cur.lng : 0) / 15) % 24) + 24) % 24
  const morning = solar >= 4 && solar < 13
  const unplugged = flipped && !psCharging(cur.bs)
  // Only the charger coming out counts: a report after a quiet night is the
  // location app checking in by itself, which it does with you still asleep.
  if (morning && unplugged && !(cur.at - (lastAwakeMs || 0) < 16 * 3600 * 1000)) out.push('awake')
  return out
}
// </phone-signs>

// Read the last state, work out what changed, save the new state and the
// signals. Never lets a problem here fail the check-in itself (and does
// nothing at all until supabase_phone_state.sql has been run).
async function notePhone(userId: string, ot: any, at: string, lng: number) {
  try {
    const num = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
    const cur = { batt: num(ot.batt), bs: num(ot.bs), at: Date.parse(at), lng }
    if (cur.batt == null && cur.bs == null) return
    const q = await db(`phone_state?user_id=eq.${userId}&select=batt,bs,at`)
    if (!q.ok) return
    const [row] = await q.json()
    const prev = row ? { batt: row.batt, bs: row.bs, at: Date.parse(row.at), lng } : null
    if (prev && !(cur.at > prev.at)) return   // a queued report arriving late
    let lastAwake = 0
    const aw = await db(`place_events?user_id=eq.${userId}&kind=eq.signal&task_id=eq.awake&select=at&order=at.desc&limit=1`)
    if (aw.ok) { const [a] = await aw.json(); if (a) lastAwake = Date.parse(a.at) }
    const signs = phoneSigns(prev, cur, lastAwake)
    await db('phone_state', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ user_id: userId, batt: cur.batt, bs: cur.bs, at }) })
    for (const name of signs) {
      await db('place_events', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: userId, kind: 'signal', task_id: name, at }) })
    }
    // Only a report that just happened is worth a "Good morning".
    if (signs.includes('awake') && Date.now() - cur.at < 10 * 60 * 1000) await sendMorning(userId)
  } catch (e) {
    console.error('[place-hook] phone state:', (e as Error)?.message)
  }
}

// ── "How are you?" from what the phone is doing ─────────────────
// You forget to log a mood; your behaviour doesn't forget to happen. So when
// an app signal shows you up on the phone in the small hours, or closing a
// video app after a long sit, Bloom sends one notification that opens the
// mood check-in. At most one every six hours. The ask is recorded as a
// signal row ("nudge:late" / "nudge:video") so it can be rate-limited.
const NUDGE_REPEAT_MS = 6 * 3600 * 1000
const VIDEO_APP = /crunchyroll|netflix|prime video|youtube|hulu|disney|max\b|twitch|tiktok|plex|vlc|tubi|peacock|paramount/i
async function sendPush(userId: string, note: { title: string; body: string; url: string; tag: string }): Promise<number> {
  if (!pushReady) return 0
  try {
    const res = await db(`push_subscriptions?user_id=eq.${userId}&select=device_id,subscription`)
    if (!res.ok) return 0
    let sent = 0
    for (const r of await res.json()) {
      try { await webpush.sendNotification(r.subscription, JSON.stringify(note), { TTL: 2 * 3600 }); sent++ }
      catch (e) {
        // deno-lint-ignore no-explicit-any
        const code = (e as any)?.statusCode
        if (code === 404 || code === 410) await db(`push_subscriptions?device_id=eq.${encodeURIComponent(r.device_id)}`, { method: 'DELETE' })
      }
    }
    return sent
  } catch { return 0 }
}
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

async function maybeNudge(userId: string, stored: string) {
  try {
    const [what, app = ''] = stored.split(':')
    if (what !== 'open' && what !== 'close') return
    let kind = '', body = ''
    // Past bedtime and in an app: say which one to leave, once a night. The app
    // keeps the plan in kv_store 'sleep_plan' (components/Mind.jsx). Not in the
    // first quarter hour: goodnight itself has only just been sent.
    if (what === 'open') {
      const kq = await db(`kv_store?user_id=eq.${userId}&key=eq.sleep_plan&select=value`)
      const [row] = kq.ok ? await kq.json() : []
      const plan = row?.value, bed = plan?.bedAt ?? plan?.bedBy, up = plan?.firstStart ?? bed + 6 * 3600 * 1000
      if (plan && !plan.off && Number.isFinite(bed) && Date.now() > bed + 15 * 60000 && Date.now() < up - 3600 * 1000) {
        const sq = await db(`place_events?user_id=eq.${userId}&kind=eq.signal&at=gt.${encodeURIComponent(new Date(Date.now() - 4 * 3600 * 1000).toISOString())}&select=task_id,at&order=at.desc&limit=300`)
        const inApp = frontApp(sq.ok ? await sq.json() : [], Date.now() + 5000)
        const bq = await db(`place_events?user_id=eq.${userId}&kind=eq.signal&task_id=eq.${encodeURIComponent('nudge:bed')}&select=at&order=at.desc&limit=1`)
        const [b] = bq.ok ? await bq.json() : []
        if (inApp && inApp === app && (!b || Date.now() - Date.parse(b.at) > 10 * 3600 * 1000)) {
          await db('place_events', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: userId, kind: 'signal', task_id: 'nudge:bed' }) })
          await sendPush(userId, { title: 'It’s past bedtime', body: `Time to exit ${app}.`, url: './', tag: 'bloom-bed' })
          return
        }
      }
    }
    if (what === 'close' && VIDEO_APP.test(app)) {
      const oq = await db(`place_events?user_id=eq.${userId}&kind=eq.signal&task_id=eq.${encodeURIComponent('open:' + app)}&select=at&order=at.desc&limit=1`)
      const [o] = oq.ok ? await oq.json() : []
      const mins = o ? Math.round((Date.now() - Date.parse(o.at)) / 60000) : 0
      if (mins >= 90 && mins <= 8 * 60) { kind = 'video'; body = `That was ${Math.floor(mins / 60)}h ${mins % 60}m of ${app}. How are you feeling?` }
    }
    if (!kind && what === 'open') {
      // The small hours, by the sun where the phone last was.
      const pq = await db(`place_events?user_id=eq.${userId}&kind=eq.ping&select=lng&order=at.desc&limit=1`)
      const [pg] = pq.ok ? await pq.json() : []
      if (pg && Number.isFinite(pg.lng)) {
        const d = new Date()
        const solar = (((d.getUTCHours() + d.getUTCMinutes() / 60 + pg.lng / 15) % 24) + 24) % 24
        if (solar >= 1 && solar < 4.5) { kind = 'late'; body = 'Still up. How are you feeling right now?' }
      }
    }
    if (!kind) return
    const nq = await db(`place_events?user_id=eq.${userId}&kind=eq.signal&task_id=like.nudge:*&select=at&order=at.desc&limit=1`)
    const [n] = nq.ok ? await nq.json() : []
    if (n && Date.now() - Date.parse(n.at) < NUDGE_REPEAT_MS) return
    await db('place_events', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: userId, kind: 'signal', task_id: `nudge:${kind}` }) })
    await sendPush(userId, { title: 'Bloom', body, url: './?checkin=1', tag: 'bloom-checkin' })
  } catch (e) {
    console.error('[place-hook] nudge:', (e as Error)?.message)
  }
}

// The signals a Shortcuts automation can send (lib/sleep.js reads them).
// 'open' and 'close' are an app being opened or left; they may carry the
// app's name (?n=), stored after a colon: "open:Instagram".
// 'toggle' is one automation ticked for both "Is Opened" and "Is Closed": the
// shortcut can't say which happened, so it is whichever the app's last one wasn't.
const SIGNALS = ['active', 'awake', 'asleep', 'plug', 'unplug', 'open', 'close', 'toggle']
const TOGGLE_STALE_MS = 3 * 3600 * 1000   // an "open" older than this was never closed: start again
const APP_REPEAT_MS = 15 * 1000
// "App opened" fires every time you open one; a mark every few minutes is
// plenty to know the phone was in use.
const SIGNAL_REPEAT_MS = 4 * 60 * 1000
// One good-morning a night's sleep, however many times the alarm is stopped.
const MORNING_REPEAT_MS = 6 * 60 * 60 * 1000

// Plain text back, so the Shortcut's result reads as a sentence if you look.
const say = (text: string, status = 200) =>
  new Response(text + '\n', { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })

const db = (path: string, init: RequestInit = {}) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
  ...init,
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
})

// A Shortcut firing twice for one arrival (it happens at the edge of a
// geofence) shouldn't read as leaving and coming back.
const REPEAT_MS = 2 * 60 * 1000
// Two check-ins this close in time and space are the same one.
const PING_REPEAT_MS = 60 * 1000
const PING_REPEAT_DEG = 0.0003

// Shortcuts writes a coordinate as text, in the phone's number format
// ("45.3936" or "45,3936").
const coord = (s: string | null, max: number) => {
  const n = parseFloat(String(s || '').trim().replace(',', '.'))
  return Number.isFinite(n) && Math.abs(n) <= max ? n : null
}

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'POST') return say('Method not allowed', 405)
  const q = new URL(req.url).searchParams
  // OwnTracks: a JSON body instead of query fields. It reads a JSON array
  // back (commands for the app), so it always gets [].
  // deno-lint-ignore no-explicit-any
  let ot: any = null
  if (req.method === 'POST' && (req.headers.get('content-type') || '').includes('json')) {
    try { ot = await req.json() } catch { ot = null }
  }
  if (ot && typeof ot === 'object') {
    const ack = (status = 200) => new Response('[]', { status, headers: { 'Content-Type': 'application/json' } })
    const okey = (q.get('k') || '').trim()
    if (!okey) return ack(400)
    // A location report, or a region (OwnTracks → Regions) being entered or
    // left. A region event carries where it happened, so it is stored as a
    // check-in there: exact arrivals and departures even in the app's
    // battery-saving "significant" mode, which says little once you've stopped.
    const isRegion = ot._type === 'transition'
    if (ot._type !== 'location' && !isRegion) return ack()
    const olat = Number(ot.lat), olng = Number(ot.lon)
    if (!Number.isFinite(olat) || !Number.isFinite(olng) || Math.abs(olat) > 90 || Math.abs(olng) > 180) return ack()
    // A fix worse than ~300 m (indoors, just woke up) would put you in the wrong place.
    const vague = Number.isFinite(Number(ot.acc)) && Number(ot.acc) > 300
    const found = await db(`place_hook_keys?key=eq.${encodeURIComponent(okey)}&select=user_id`)
    if (!found.ok) return ack(502)
    const [own] = await found.json()
    if (!own) return ack(403)
    const tsMs = Number(ot.tst) * 1000
    const at = Number.isFinite(tsMs) && tsMs > Date.now() - 7 * 864e5 && tsMs <= Date.now() + 6e4 ? new Date(tsMs).toISOString() : new Date().toISOString()
    // Battery and charging are worth reading whatever the fix is like.
    if (!isRegion) await notePhone(own.user_id, ot, at, olng)
    if (vague) return ack()
    // Still where the last check-in put you (within ~100 m, under half an
    // hour ago): nothing new to say, so it isn't stored. Only moves matter —
    // a stop runs until the next check-in somewhere else.
    const prevQ = await db(`place_events?user_id=eq.${own.user_id}&kind=eq.ping&select=lat,lng,at&at=lte.${encodeURIComponent(at)}&order=at.desc&limit=1`)
    const [pv] = prevQ.ok ? await prevQ.json() : []
    if (!isRegion && pv && Date.parse(at) - Date.parse(pv.at) < 30 * 60 * 1000
      && Math.abs(pv.lat - olat) < 0.0009 && Math.abs(pv.lng - olng) < 0.0013) return ack()
    const put = await db('place_events', { method: 'POST', headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: own.user_id, kind: 'ping', lat: olat, lng: olng, at }) })
    if (!put.ok) return ack(502)
    // Only a fresh fix can mean you just got somewhere.
    if (Date.now() - Date.parse(at) < 10 * 60 * 1000) await sendArrivals(own.user_id, olat, olng)
    return ack()
  }
  const key = (q.get('k') || '').trim()
  const task = (q.get('t') || '').trim()
  const kind = (q.get('e') || '').trim()
  const signal = (q.get('s') || '').trim().toLowerCase()
  const isPing = q.has('lat') || q.has('lng')
  const lat = coord(q.get('lat'), 90)
  const lng = coord(q.get('lng'), 180)
  if (!key) return say('This link is missing a part. Copy it again from Bloom.', 400)
  if (!signal && isPing && (lat == null || lng == null)) return say('No location came with this check-in. In the Bloom check-in shortcut, LAT and LNG should be the Latitude and Longitude of Current Location.', 400)
  if (signal && !SIGNALS.includes(signal)) return say('Bloom does not know that signal. Copy the link again from Bloom.', 400)
  if (!signal && !isPing && (!task || (kind !== 'arrive' && kind !== 'leave'))) return say('This link is missing a part. Copy it again from Bloom.', 400)
  if (task.length > 200) return say('That item id is too long.', 400)

  const found = await db(`place_hook_keys?key=eq.${encodeURIComponent(key)}&select=user_id`)
  if (!found.ok) return say('Bloom could not check the link right now.', 502)
  const [owner] = await found.json()
  if (!owner) return say('This link is no longer active. Copy a fresh one from Bloom.', 403)

  if (signal) {
    const lastQ = await db(`place_events?user_id=eq.${owner.user_id}&kind=eq.signal&select=task_id,at&order=at.desc&limit=12`)
    // deno-lint-ignore no-explicit-any
    const recent: any[] = lastQ.ok ? await lastQ.json() : []
    const isApp = signal === 'open' || signal === 'close' || signal === 'toggle'
    // The app's name: letters, digits, spaces and a few marks, kept short.
    const app = isApp ? (q.get('n') || '').replace(/[^\p{L}\p{N} ._+&'-]/gu, '').trim().slice(0, 40) : ''
    let what = signal
    if (signal === 'toggle') {
      // Opened or closed? The opposite of this app's last one. A missed event
      // would leave it backwards, so an "open" from hours ago counts as over.
      const ids = app ? [`open:${app}`, `close:${app}`] : ['open', 'close']
      const lq = await db(`place_events?user_id=eq.${owner.user_id}&kind=eq.signal&task_id=in.(${ids.map(x => `"${x}"`).map(encodeURIComponent).join(',')})&select=task_id,at&order=at.desc&limit=1`)
      const [lastOne] = lq.ok ? await lq.json() : []
      let wasOpen = lastOne && String(lastOne.task_id).startsWith('open') && Date.now() - Date.parse(lastOne.at) < TOGGLE_STALE_MS
      // (Not for video apps: they keep playing picture-in-picture over other apps.)
      if (wasOpen && app && !/crunchyroll|youtube|netflix|hulu|disney|prime video|max|twitch|facetime|plex|vlc|tv\b/i.test(app)) {
        // Only one app is in front at a time. If a different app has opened
        // since this one did (and not just now, as part of this same switch),
        // this one was already left — its "closed" never arrived — so this is
        // it being opened again, not closed.
        const oq = await db(`place_events?user_id=eq.${owner.user_id}&kind=eq.signal&task_id=like.open:*&at=gt.${encodeURIComponent(lastOne.at)}&select=task_id,at&order=at.desc&limit=1`)
        const [other] = oq.ok ? await oq.json() : []
        if (other && other.task_id !== `open:${app}` && Date.now() - Date.parse(other.at) > 5000) wasOpen = false
      }
      what = wasOpen ? 'close' : 'open'
    }
    const stored = app ? `${what}:${app}` : what
    const same = recent.find(r => r.task_id === stored)
    if (same && Date.now() - Date.parse(same.at) < (isApp ? APP_REPEAT_MS : SIGNAL_REPEAT_MS)) return say('Already noted.')
    const put = await db('place_events', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: owner.user_id, kind: 'signal', task_id: stored }),
    })
    if (!put.ok) return say('Bloom could not save that. (Has supabase_phone_signals.sql been run?)', 502)
    if (isApp) await maybeNudge(owner.user_id, stored)
    if (signal === 'awake') {
      const lastAwake = recent.find(r => r.task_id === 'awake')
      if (!lastAwake || Date.now() - Date.parse(lastAwake.at) > MORNING_REPEAT_MS) await sendMorning(owner.user_id)
      return say('Bloom: good morning.')
    }
    return say('Bloom: noted.')
  }

  if (isPing) {
    const last = await db(`place_events?user_id=eq.${owner.user_id}&kind=eq.ping&select=lat,lng,at&order=at.desc&limit=1`)
    const [prev] = last.ok ? await last.json() : []
    if (prev && Date.now() - Date.parse(prev.at) < PING_REPEAT_MS
      && Math.abs(prev.lat - lat!) < PING_REPEAT_DEG && Math.abs(prev.lng - lng!) < PING_REPEAT_DEG) return say('Already noted.')
    const put = await db('place_events', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: owner.user_id, kind: 'ping', lat, lng }),
    })
    if (!put.ok) return say('Bloom could not save that.', 502)
    const reminded = await sendArrivals(owner.user_id, lat!, lng!)
    return say(reminded ? `Bloom: checked in. ${reminded === 1 ? 'A reminder is' : `${reminded} reminders are`} on the way.` : 'Bloom: checked in.')
  }

  const last = await db(`place_events?user_id=eq.${owner.user_id}&task_id=eq.${encodeURIComponent(task)}&select=kind,at&order=at.desc&limit=1`)
  const [prev] = last.ok ? await last.json() : []
  if (prev && prev.kind === kind && Date.now() - Date.parse(prev.at) < REPEAT_MS) return say('Already noted.')

  const put = await db('place_events', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ user_id: owner.user_id, task_id: task, kind }),
  })
  if (!put.ok) return say('Bloom could not save that.', 502)
  return say(kind === 'arrive' ? 'Bloom: noted that you arrived.' : 'Bloom: noted that you left.')
})
