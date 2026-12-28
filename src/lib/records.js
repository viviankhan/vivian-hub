// Everything Bloom keeps about you, and what Insights does with each thing.
//
// Vivian (2026-12-28), of a list of what Bloom collects: "not even close to all the
// data there", "OFF THE TOP OF MY HEAD MEANS YOUR MISSING A TON". So this is the whole
// list, from the code and not from memory: every synced blob, every table, every part
// of the mind blob and the lifelog, and every key on the device. Each says what it is
// and which column of the day table (lib/dayInputs.js, lib/scientist.js) or which
// reader uses it, or why it is left out. tests/records.test.mjs fails when something
// is saved in the code and not here, or when a line here names something gone.
//
//   read   the column (`kcal`, `tune:`) or reader (`allMoods`) that uses it
//   left   why Insights doesn't read it as a column: a setting, Bloom's own bookkeeping,
//          a copy of something listed elsewhere, or a reason it can't be read yet
//
// NOT_RECORDS are keys on the device that aren't records of your days at all: how Bloom
// looks, what was seen or put away, copies of things, and the names of signals between
// parts of Bloom.
const kv = (key, what, rest) => ({ id: 'kv:' + key, what, ...rest })
const table = (name, what, rest) => ({ id: 'table:' + name, what, ...rest })
const mind = (field, what, rest) => ({ id: 'mind:' + field, what, ...rest })
const lifelog = (field, what, rest) => ({ id: 'lifelog:' + field, what, ...rest })
const local = (key, what, rest) => ({ id: 'local:' + key, what, ...rest })
const COPY = 'a local copy, or the shape it is saved in; the record itself is listed under what holds it'
const SETTING = 'a setting, not a record of your day'

export const RECORDS = [
  // ── What you log about how you are ──
  kv('wellness_checkins', 'Mood check-ins: mood, feelings, energy, how your body felt, a note, photos, the time', { read: '`mood`, `energy`, `body`, `feel:` columns; every mood anywhere is `allMoods`; the note is in your words (`writings`); `waves`' }),
  kv('wellness_episodes', 'Each spell of a condition: which, from when to when, its 1–10, a note, photos', { read: '`sore`, `well` and one `sym:` column a condition (`conditionDays`); `strata`; the health profile' }),
  kv('wellness_effects', 'Your conditions themselves: name, icon, color, physical or mental, status or once', { read: 'the names and looks of the `sym:` columns, and which are good (`isGoodState`)' }),
  kv('wellness_emotions', 'Your feelings, your own ones, and the folders you put them in', { read: 'the names of the `feel:` columns (`emotionMeta`)' }),
  kv('wellness_food_intake', 'The food log: what you ate, when, how much of it, the estimate for a portion, a photo', { read: '`kcal`, `caffeine`, `sugar` (`foodDays`); a meal eaten is a `meal:` day (`mealEvidenceFromFood`)' }),
  kv('wellness_day_recall_', 'A past day as you remembered it later: its mood and energy', { read: 'the day’s `mood` and `energy` when nothing was logged that day (`recalled`)' }),
  kv('wellness_rules', 'How long without a check-in before Bloom offers to note the stretch', { left: SETTING }),
  kv('wellness_presence', 'The last moment Bloom had your attention, on any device', { read: 'a sign you were awake, for your nights (`sleep.js` marks: `wake`, `bed`, `quiet`)' }),
  kv('wellness_mind', 'The mind blob: what Bloom asked and what you said, your nights, songs, outfits, and more', { read: 'each part is listed below under mind:' }),
  kv('wellness_game', 'The wellness page’s companion and its growth', { left: 'a picture of how much you checked in, not a record of a day' }),
  kv('wellness_treasures', 'Treasures found on the wellness page', { left: 'part of the companion game' }),
  kv('wellness_space', 'The wellness page’s space scene', { left: 'part of the companion game' }),
  kv('wellness_photo_', 'One photo, by id, from a check-in, a condition or a note', { left: 'Bloom can’t tell what’s in a picture, and photos aren’t a count of anything yet; when and where one was taken is `photoFacts.js`' }),
  // ── Tasks and what became of them ──
  table('task_completions', 'Each tick: which task on which day, done or undone, and when', { read: '`done`, `task:`, `goal:`, `on:` columns; `timeSpent`; `entries` (`computeEntries`)' }),
  table('log_entries', 'The log: finished, skipped, rescheduled, deleted, with the time, and the Undo history', { read: '`slip`, `sliprow` (`slippedDays`); when a thing was done; `done`' }),
  table('commitments', 'One-off tasks and events: title, date, time, length, label, place, who with, notes, steps', { read: '`planned` (`bookedMinutes`); `entries`; `people`, `with:`; `at:` through places; its steps and notes in your words' }),
  table('recurring_tasks', 'What repeats: title, days, time, length, label, place, steps, blocks', { read: '`entries` on each day it falls; `work` and `off`, `remote` from the Work block; `arrive`' }),
  kv('recurring_exceptions', 'A repeat skipped, moved or put back for one day', { read: '`slip`; `off` when every Work that day is skipped (`offDays`)' }),
  kv('recurring_meta', 'More about a repeat: when it was last done, its own color or note', { read: 'when a thing counted from its last time is due (`fromLast.js`)' }),
  kv('commitment_meta', 'More about a one-off task: a note, a color, what it holds', { read: 'its note is in your words (`notesFrom`)' }),
  kv('day_moves', 'Where a repeat was moved to for one day', { read: 'the day’s schedule (`dayMoves.js`); the move itself is a `slip`' }),
  kv('under_way', 'The task Focus is timing right now, said by the device timing it so the others hold its alerts too (`push.js` shareUnderWay)', { left: 'a moment’s signal between your devices, cleared when the task ends; the run itself is in `focus_breaks`' }),
  table('categories', 'Your labels: name, color, icon, what they ask for', { read: '`aggregate` in Time, and a goal matched by its label (`matchGoal`)' }),
  kv('label_meta', 'What a label asks for on a task: money, hours, miles, words', { read: 'what it asked for goes to Records (`tracker_entries`)' }),
  kv('task_templates', 'Saved tasks, to put on a day later', { left: 'not on a day until used; then it is a task like any other' }),
  kv('routine_groups', 'Groups of routines, from the recurring page', { left: 'how tasks are grouped on a page, not what happened' }),
  kv('block_parts', 'The order of what sits inside a time block', { left: 'the tasks inside are counted themselves' }),
  kv('step_times', 'How long each step really took, its plan, and when; the steps you added for one day', { read: '`over` (`stepOverDays`); a step’s usual time (`stepPlans`)' }),
  kv('focus_breaks', 'Each run of Focus: from when to when, and every pause', { read: '`focus`, `pauses` (`focusDays`); worked without the pauses (`focusFacts`)' }),
  kv('time_logs', 'Time you logged by hand: what, how long, when, a note', { read: '`entries` (`timeLogEntries`); `timeSpent`; `on:`; the note in your words (`notesFrom`)' }),
  kv('study_times', 'Timed study sessions, by day: what, from when to when', { read: '`studied` (`studyMinutes`)' }),
  kv('life_compass', 'Your goals, ranked, with the words that match them', { read: '`goal:`, `since:`, `on:`; progress on each (`goalProgress.js`)' }),
  table('vacations', 'Time off you said: from, to, and its name', { read: '`off`, `remote` (`offDays`)' }),
  table('events', 'Calendar events and holidays', { read: 'when one says you were off, the Work that day is skipped, which `off` reads (`workOff`)' }),
  kv('external_calendars', 'Calendars you connected, and their settings', { left: SETTING }),
  kv('external_calendars_removed', 'Calendars you disconnected', { left: SETTING }),
  kv('imported_adoptions', 'Imported events you took on as tasks', { left: 'once adopted they are tasks, which are read' }),
  kv('earlier_tries', 'Bloom’s offers to try something earlier, and your answers', { left: 'Bloom’s own bookkeeping of an offer' }),
  kv('missed_inbox', 'Tasks you set aside to the inbox', { left: 'set aside, so not on a day; back on a day it is read like any task' }),
  kv('caught_todos', 'To-dos Bloom caught from something you wrote in passing', { left: 'a draft until you make it a task' }),
  kv('follow_ups', 'What Bloom has asked “How did it go?” about, and when', { read: 'the answer is the thing’s own note (`dayNotes`); the days before and after a result are compared (`resultsFrom`)' }),
  kv('miss_asks', 'Which misses Bloom asked why about, and when', { left: 'Bloom’s own bookkeeping; the reason you gave is on the task’s note' }),
  kv('scheduled_tasks', 'An older list of scheduled tasks', { left: 'from before the planner; nothing writes it now' }),
  kv('routine_log', 'An older log of routines', { left: 'from before the planner; nothing writes it now' }),
  kv('todos', 'An older to-do list', { left: 'moved into tasks by `migrate.js`' }),
  kv('week_state', 'An older week view', { left: 'moved into tasks by `migrate.js`' }),
  kv('log', 'The log, saved on the device when there is no account', { left: COPY }),
  kv('commitments', 'One-off tasks, saved on the device when there is no account', { left: COPY }),
  kv('vacations', 'Time off, saved on the device when there is no account', { left: COPY }),
  kv('recurring_tasks', 'Repeats, saved on the device when there is no account', { left: COPY }),
  // ── Your words ──
  lifelog('journal', 'Thought-journal entries: words, photos, a mood, the time and where you were', { read: '`wrote`; a mood on one is in `allMoods`; the words (`writings`); joy (`joyful`)' }),
  lifelog('dayNotes', 'What you kept on one task on one day: words, photos, a mood, how a dose went, what a result was, why it didn’t happen', { read: '`allMoods`; the words; `dose`, `med:`; the days around a result (`resultsFrom`); `slip` (`saidNotDone`)' }),
  lifelog('medIds', 'Which tasks are medications', { read: 'the `med:` columns and `dose` (`healthProfile`)' }),
  lifelog('cleared', 'Medication notes you cleared from Today', { left: 'Bloom’s own bookkeeping' }),
  kv('thoughts', 'Sticky notes on the corkboard: words, color, where you put them', { read: 'the words (`writings`); joy (`joyful`)' }),
  kv('thought_folders', 'The corkboard’s folders', { left: 'how notes are grouped' }),
  kv('notes', 'The Notes page', { read: 'searched with everything else (`buildIndex`)' }),
  table('assistant_jobs', 'What you typed or photographed for the Assistant, and what it made', { left: 'what it made is tasks, which are read; the asking itself isn’t a record of your day' }),
  // ── Phone, places, websites, music, weather ──
  table('place_events', 'Location check-ins, arrivals and departures, and the phone’s signals: an app opened or closed, plugged in, awake', { read: '`wake`, `bed`, `quiet`, `phone`, `video`, `ai`, `bloom` from the signals (`appSessions`); `work`, `away`, `at:`, `onway`, `walk` from the stays (`placeStamps.js`); `arrive`' }),
  kv('bloom_use', 'When Bloom itself was open, on each device', { read: '`bloom` (`appMinutes`); counted in `phone`' }),
  table('web_visits', 'Which sites each device looked up, in five-minute pieces, for 45 days', { left: 'a laptop left on looks like use all day, so no column; what was on around a pause in Focus is read (`focusFacts`), and Claude or ChatGPT on the web joins a sitting (`aiTime.js`)' }),
  table('web_sync_sources', 'The DNS log Bloom reads from, and when it last could', { left: SETTING }),
  table('duet_messages', 'DUET’s messages: when, which project, who sent it', { read: 'names a Claude or ChatGPT sitting by project (`aiTime.js`), which a goal can match' }),
  table('duet_projects', 'DUET’s projects', { read: 'the names of those projects' }),
  kv('weather_days', 'Each past day’s sun, high, rain and snow where you were', { read: '`sun`, `warm`, `wet`' }),
  local('bloom_genre_days', 'Which kinds of music each day had, worked out from your plays', { read: '`genre:` columns (`genreOn`)' }),
  local('bloom_visits', 'Where you stayed, from the phone’s check-ins while Bloom was open', { read: '`away`, `work`, `at:`, `onway` with `place_events`' }),
  local('bloom_presence', 'The last moment you were here, on this device', { read: 'a sign you were awake (`sleep.js`)' }),
  local('bloom_ride_routes', 'Routes you said were the bus or the car', { read: 'how a trip was made (`tripMode`): `walk`' }),
  local('bloom_saved_places', 'Places you saved, with a name and a radius', { read: 'the names of the `at:` columns' }),
  local('bloom_recent_places', 'Places you were lately', { read: 'the names of the `at:` columns' }),
  local('bloom_occ_started', 'Tasks you started by hand today, and when, on this device', { left: 'the Focus run keeps the same times (`focus`)' }),
  local('bloom_occ_ended', 'Tasks you ended by hand today, and when, on this device', { left: 'the Focus run keeps the same times (`focus`)' }),
  local('bloom_focus_pauses', 'The pauses of the Focus run going on now', { left: 'synced into `focus_breaks` when the run ends' }),
  // ── Study ──
  kv('fc_progress', 'Flashcards: how each card is going', { left: 'no day on it to read; studying is `studied` when it was timed' }),
  kv('fc_studied', 'Flashcards studied', { left: 'nothing writes it now' }),
  kv('mcat_progress', 'The MCAT engine’s summary of where you stand against the plan', { left: 'written by the MCAT engine as of a day; the MCAT page shows it (`mcatSnapshot`)' }),
  table('classes', 'Your classes', { left: 'course material, not a day’s record' }),
  table('study_weeks', 'The weeks of a class', { left: 'course material' }),
  table('flashcards', 'The cards themselves', { left: 'course material' }),
  table('study_files', 'Files uploaded to a class', { left: 'course material' }),
  table('papers', 'Papers on the shelf, and their text', { left: 'not a record of a day' }),
  table('paper_progress', 'Where you are in each paper, and when you last listened', { left: 'only when a paper was last opened; too thin for a column yet' }),
  // ── Money, hours, miles ──
  kv('tracker_folders', 'Records folders: their categories, people and fields', { read: 'which categories are expenses (`spentDays`)' }),
  kv('tracker_entries', 'Each Records entry: date, amount, category, person, miles, a note', { read: '`spent` (`spentDays`); the note in your words (`notesFrom`)' }),
  kv('tracker_people', 'People in Records', { left: 'names for entries' }),
  kv('tracker_cats', 'An older list of Records categories', { left: 'from before folders had their own' }),
  // ── Insights’ own ──
  kv('study', 'The scientist’s notebook: theories written down, their checks, predictions, your marks, what you told it about yourself', { read: '`reviewTheories`; your marks decide what is shown, never what was counted' }),
  kv('you_seen', 'Which parts of “what Bloom knows about you” you have seen', { left: 'Bloom’s own bookkeeping' }),
  kv('change_history', 'Your last changes, for Undo history', { left: 'the Undo page; the log already has what was moved or deleted' }),
  kv('error_log', 'Notes when a screen crashed', { left: 'about Bloom, not about you' }),
  // ── Settings ──
  kv('ui_prefs', 'How Bloom looks: theme, font, motion, backgrounds, synced', { left: SETTING }),
  kv('sleep_plan', 'Your bedtime plan', { read: 'when goodnight is due (`goodnight.js`); your nights themselves are read from the phone and your fixes' }),
  kv('wake_alarm', 'The wake alarm', { left: SETTING }),
  kv('quick_links', 'Links on the study page', { left: SETTING }),
  kv('art_overrides', 'Art you chose in the Art studio', { left: SETTING }),
  table('kv_store', 'The table every synced blob above lives in', { read: 'the blobs themselves' }),
  table('place_hook_keys', 'The key your phone uses to send Bloom its signals', { left: 'how the phone talks to Bloom' }),
  table('push_subscriptions', 'Where to send reminders', { left: 'how Bloom reaches your phone' }),
  table('scheduled_pushes', 'Reminders waiting to be sent', { left: 'how Bloom reaches your phone' }),
  // ── The mind blob (lib/mind.js normalizeMind) ──
  mind('rules', 'How Bloom asks and nudges: when late is, which questions are on, your sleep need, units', { left: SETTING }),
  mind('answered', 'Which questions Bloom asked and when, and what was put away', { left: 'Bloom’s own bookkeeping; an answer that says something about you is kept with what it answered (`whoAsk.js`, the `study` blob)' }),
  mind('nights', 'What you said kept you up, after a late night', { read: 'the words (`whatKeptYouUp` in `phase.js`); the night itself is `bed`' }),
  mind('nightFix', 'Your own bed and wake times for a night', { read: '`bed` and `wake`, in place of what the phone showed (`nightFixes`)' }),
  mind('songTags', 'Songs you tagged manic, depressive, mixed or apathetic', { read: '`tag:` columns (`tagDays`); the read on where you are (`phase.js`)' }),
  mind('songFeels', 'How a play felt: stars, what it did (soothed, lifted, agitated…), a note', { read: '`stars`, `tune:` columns (`tuneDays`); moods in the hours after (`linkFactors`); the note in your words (`notesFrom`)' }),
  mind('feelChoices', 'Your own song effects, as chips', { read: 'the names of the `tune:` columns' }),
  mind('songArt', 'Your own picture for a song', { left: 'a picture' }),
  mind('appLabels', 'What you said an app’s time was for, offered again', { read: 'the time named becomes a finished task, which is read' }),
  mind('appLabelsOff', 'Names you took off those one-tap answers', { left: SETTING }),
  mind('hadMeals', 'Days you said you had a meal, with no task to tick', { read: '`meal:` days (`healthProfile`)' }),
  mind('meals', 'Your answers to “Have you eaten?”: when, which meal, what', { read: '`meal:` days (`mealAnswers`)' }),
  mind('listenbrainz', 'Your ListenBrainz username', { left: SETTING }),
  mind('lastfm', 'Your Last.fm username and key', { left: SETTING }),
  mind('myReasons', 'Your own reasons for a late night, as chips', { left: 'the words on offer; what you picked is in nights' }),
  mind('phases', 'The days you named manic, depressive, mixed, apathetic or stable', { read: '`phase:` columns (`phaseDays`); your word wins in the read (`phase.js`)' }),
  mind('badges', 'The coin each day was given at goodnight', { left: 'made from what was done that day, which `done` already counts' }),
  mind('worth', 'How much you said a task counts in the coin jar', { left: 'weights the jar; `done` counts each the same' }),
  mind('liftLines', 'Your own goodnight lines', { left: SETTING }),
  mind('mornings', 'Which mornings good morning was seen', { left: 'Bloom’s own bookkeeping' }),
  mind('outfits', 'What you wore each day', { left: 'not a column yet: what you wore isn’t a number, and few days have one' }),
  mind('wardrobe', 'Your own clothes', { left: 'what you own, not a day’s record' }),
  mind('you', 'What Bloom calls you, and your pronouns', { left: SETTING }),
  mind('placeLogged', 'Places Bloom logged as a task from a stay', { left: 'the task it made is read' }),
  mind('placeAsked', 'Stays Bloom asked about', { left: 'Bloom’s own bookkeeping' }),
]

export const NOT_RECORDS = {
  // How Bloom looks and behaves on this device (some are synced in ui_prefs).
  settings: ['bloom_theme', 'bloom_season', 'bloom_font', 'bloom_layout', 'bloom_sound', 'bloom_effects', 'bloom_motions', 'bloom_background', 'bloom_background_mobile', 'bloom_bg_custom', 'bloom_bg_custom_mobile', 'bloom_custom_color', 'bloom_saved_colors', 'bloom_bottom_bar', 'bloom_admin', 'bloom_fire_sound', 'bloom_task_menu', 'bloom_recurring_view_filter', 'bloom_timeframe', 'bloom_wardrobe_sort', 'bloom_thoughts_order', 'bloom_wellness_view', 'bloom_default_alerts', 'bloom_done_icons', 'bloom_icon_picks', 'bloom_visit_tracking', 'bloom_device_tag', 'bloom_day_layers', 'bloom_quick_voice', 'bloom_last_account', 'bloom_signout_reason', 'bloom_install_mark'].map(k => 'local:' + k),
  // What was seen, opened, asked or put away, so it isn’t shown twice.
  marks: ['bloom_insights_open', 'bloom_insights_last', 'bloom_jar_seen', 'bloom_morning_quote', 'bloom_quotes_seen', 'bloom_faces_unused', 'bloom_ask_later', 'bloom_doing_later', 'bloom_med_snooze', 'bloom_off_dismissed_', 'bloom_place_suggest_no', 'bloom_place_label_no', 'bloom_fixed_stamp_v1', 'bloom_week_care_open', 'bloom_mind_open', 'bloom_places_open', 'bloom_paper_open', 'bloom_inbox_tasks_open', 'bloom_afterwork_started_', 'bloom_offwork_hidden_', 'bloom_bus_evening_', 'bloom_page_places', 'bloom_repair_fri1211_v1', 'bloom_pin_fri1211_events_v1', 'bloom_geo_debug', 'bloom_food_ai_asked:', 'bloom_journal_draft'].map(k => 'local:' + k),
  // Copies of things kept elsewhere, or things looked up so they needn’t be looked up again.
  copies: ['bloom_music_cache', 'bloom_music_read_to', 'bloom_song_genres', 'bloom_cover_colors', 'bloom_cover_lookup', 'bloom_app_icons', 'bloom_geo_names_v3', 'bloom_geo_kinds_v1', 'bloom_roads_v1', 'bloom_weather', 'bloom_weather_spot', 'bloom-offline', 'bloom-assistant-queue', 'bloom-versions', 'bloom_use_local', 'bloom_day_moves', 'bloom_food_ai:', 'bloom_clothes_ai:', 'bloom_paper_pos_', 'bloom_paper_rate', 'bloom-layout:'].map(k => 'local:' + k),
  // Names of signals between parts of Bloom, not storage.
  events: ['bloom-day-edits', 'bloom-dose-answer', 'bloom-med-skipped', 'bloom-start-dose', 'bloom-repeat-check-saved', 'bloom-mind-focus', 'bloom-thoughts-back', 'bloom-feeling-folders-back', 'bloom-late-read', 'bloom-lifelog', 'bloom-use', 'bloom-focus-runs', 'bloom-step-times', 'bloom-ride-routes', 'bloom-presence', 'bloom-visits', 'bloom-saved-places', 'bloom-recent-places', 'bloom-recurring-filter', 'bloom-task-menu', 'bloom-inbox', 'bloom-inbox-tasks', 'bloom-extra-reminders', 'bloom-default-alerts', 'bloom-duration-presets', 'bloom-saved-colors', 'bloom-sync-flushed', 'bloom-day-layers', 'bloom-day-moves', 'bloom-done-icon', 'bloom-auth-stale', 'bloom-block-parts', 'bloom-food-ai', 'bloom-roads', 'bloom-place-names', 'bloom-cover-found', 'bloom-icon-found', 'bloom-focus-steps', 'bloom-focus-steps-put'].map(k => 'local:' + k),
}
