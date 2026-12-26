// src/lib/appMap.js
// ─────────────────────────────────────────────────────────────
// Every page, settings section and setting in Bloom, as rows the search can
// find: type "dns", "font", "spotify" or "sign out" and the place it lives
// comes up, and tapping it opens that place. Words you might type that are
// not on screen go in `words`.
//
//   go: { tab }                      a page
//       { tab: 'informatics', view } a view inside Insights
//       { settings, focus? }         a section of Settings (focus: a part of it)
//       { mind }                     a group in How you're running → Settings
//
// When something is added to the app, or moved, its row goes here too:
// tests/searchIndex.test.mjs checks every Settings section and page has one.
// Pure.
// ─────────────────────────────────────────────────────────────
const page = (title, tab, words, where = 'Page') => ({ kind: 'Page', title, where, words, go: { tab } })
const view = (title, v, words) => ({ kind: 'Page', title, where: `Insights → ${title}`, words, go: { tab: 'informatics', view: v } })
const set = (title, where, words, go) => ({ kind: 'Setting', title, where, words, go })

export const APP_MAP = [
  // ── Pages ──
  page('Today', 'today', 'timeline day schedule now tasks to-do todo unscheduled saved tasks thought journal where you were'),
  page('Saved tasks', 'taskmenu', 'task menu templates saved tasks presets folders quick add', 'Today → + → Saved tasks'),
  page('Calendar', 'calendar', 'month week dates schedule'),
  page('Wellness', 'wellness', 'mood check-in feelings emotions conditions symptoms episodes body health meds medication'),
  page('Thoughts', 'thoughts', 'thoughts board ideas sticky notes'),
  page('Papers', 'papers', 'papers pdf reading walkthrough listen narrate journal club'),
  page('MCAT', 'mcat', 'mcat exam test study milestones progress readings deadlines medical school'),
  page('Events', 'events', 'events trips multi-day vacation', 'Settings → More → Events'),
  page('Recurring', 'recurring', 'recurring repeating routines habits every day weekly', 'Settings → More → Recurring'),
  page('Insights', 'informatics', 'insights informatics stats statistics charts trends'),
  page('Records', 'records', 'records trackers folders logs export totals', 'Settings → More → Records'),
  view('What Bloom knows about you', 'study', 'you profile portrait study of you findings predictions patterns'),
  view('Goals', 'goals', 'goals priorities worth it ranking advice what to try claude chatgpt ai work time sittings duet against my goals behaviour behavior change'),
  view('Time', 'time', 'time logged hours where time went log time'),
  view('Skills', 'skills', 'skills practice progress'),
  view('Places', 'places', 'places where you were stops visits somewhere else gym'),
  view('Phone', 'screen', 'phone screen time app use apps video minutes after midnight'),
  view('Health, mood and food', 'body', 'mind & body mood food sleep conditions correlations health profile symptoms physical mental medications meds meals lunch'),
  view('The last 28 days', 'recent', 'mood energy symptoms day by day chart'),
  view('Sleep and waking', 'sleep', 'sleep nights bedtime bed wake up waking morning'),
  view('Task records', 'records', 'task records totals dates history missed completed skipped plans beside what got done'),
  view('Music that kept turning up', 'music', 'music genres songs listening'),
  view('How you’re running', 'state', 'how you are running read manic depressive mixed stable high low sleep phone songs sites websites'),

  // ── Settings ──
  set('Look', 'Settings → Look', 'look appearance theme colour color accent font text size background wallpaper photo scene season dark light sound effects motion animation weather bubbles petals leaves snow layout week strip dots customize customise', { settings: 'customize' }),
  set('Reminders', 'Settings → Reminders', 'reminders notifications push alerts lead time before home screen install turn on notify', { settings: 'reminders' }),
  set('Saved places', 'Settings → Reminders → Saved places', 'saved places home work gym address location arrival remind me when i get', { settings: 'reminders' }),
  set('Calendars', 'Settings → Calendars', 'calendars google calendar apple icloud outlook ical ics subscribe link external family shared sync', { settings: 'calendars' }),
  set('Labels', 'Settings → Labels', 'labels categories colours colors icons fields tags folders', { settings: 'categories' }),
  set('Account', 'Settings → Account', 'account sign out log out logout email password signed in', { settings: 'account' }),
  set('Food', 'Settings → More → Food', 'food photo photos recognition gemma cloudflare ai picture meal privacy camera calories nutrients', { settings: 'foodphotos' }),
  set('Wardrobe', 'Settings → More → Wardrobe', 'wardrobe closet clothes outfit wear photo sweater shoes catalog', { settings: 'wardrobe' }),
  set('Your name', 'Settings → More → Your name', 'nickname name what bloom calls me pronouns she her he him they them', { settings: 'you' }),
  set('Morning & night', 'Settings → More → Morning & night', 'good morning goodnight sunrise sunset quote mantra affirmation routine weather forecast temperature fahrenheit celsius rain snow clothes outfit what to wear wake up recap nightly report coin check-in', { settings: 'daybreak' }),
  set('Undo history', 'Settings → More → Undo history', 'undo history changes take back restore mistake', { settings: 'history' }),
  set('Saved versions', 'Settings → More → Saved versions', 'saved versions backup restore earlier copy recover lost data', { settings: 'versions' }),
  set('What changed in Bloom', 'Settings → More → What changed in Bloom', 'what changed updates changelog new features release notes edits', { settings: 'edits' }),
  set('Task editor rows', 'Settings → More → Task editor rows', 'task menu rows fields shown when adding editing a task', { settings: 'taskmenu' }),
  set('Notes', 'Settings → More → Notes', 'notes scratch page notepad', { settings: 'notes' }),

  // ── Connections: everything that reads from something outside Bloom ──
  set('Connections', 'Settings → Connections', 'connections connect accounts services integrations setup set up link', { settings: 'connections' }),
  set('Websites (NextDNS)', 'Settings → Connections → Websites', 'dns nextdns next dns api key id configuration websites sites internet browsing web monitoring laptop computer mac windows iphone device screen time online', { settings: 'connections', focus: 'web' }),
  set('Music (ListenBrainz)', 'Settings → Connections → Music', 'music listenbrainz listen brainz spotify youtube songs listening scrobble last.fm lastfm username plays', { settings: 'connections', focus: 'music' }),
  set('Location & phone signals', 'Settings → Connections → Location & phone signals', 'location phone signals owntracks own tracks shortcuts automation automations check-in checkin link gps where i am app use opened closed screen time battery charging bedtime wake alarm sleep hey bloom siri dictate regions', { settings: 'connections', focus: 'place' }),

  // ── How you're running → Settings ──
  set('Check-ins Bloom asks for', 'Insights → How you’re running → Settings → Check-ins', 'check-ins checkins mood ask me missed plan arrive late body check rough day name long app sessions late nights questions prompts nudges', { mind: 'ask' }),
  set('Sleep & evenings', 'Insights → How you’re running → Settings → Sleep & evenings', 'sleep hours i need evening bedtime alarm shortcut up by goodnight wording', { mind: 'night' }),
  set('Places & study words', 'Insights → How you’re running → Settings → Places & study', 'log time at places gym restaurant activity study words skipped study', { mind: 'places' }),
]
