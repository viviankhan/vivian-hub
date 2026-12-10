// src/components/Edits.jsx
// Claude adds a new entry here every session where changes are made.
// Format: { date, summary, changes: [] }

const EDIT_LOG = [
  {
    date: '2026-12-10',
    summary: 'When you\'re on Claude and tonight is running short: why bedtime matters, what\'s left, what comes first',
    changes: [
      'If your website log (NextDNS) shows an app like Claude, ChatGPT, YouTube or Instagram in use when the time before bed is running short, you get a notification like "Hey, still using Claude? Bed by 12:05 AM for Coffee with Jillian at 9:00 AM tomorrow. Still on your plan: Shower and MCAT study. Tap to plan tonight." (after midnight it says "today") Mail, Google and music are left out',
      '"Running short" means the time to bedtime is about what your night routine (shower, meds, clothes, face, teeth) and tonight\'s planned tasks still need, plus 15 minutes. Without anything to do, it starts at your goodnight time. It watches until 8½ hours after bedtime',
      'Tapping it opens Tonight: "Bed by 12:05 AM" first, then the reason ("Coffee with Jillian at 9:00 AM tomorrow · Leave by 8:35 AM."), then what tonight needs ("Your routine needs about 37 min. MCAT study has 1h left.") and whether it fits ("About 2 min more than the time left before bed."). "See tonight’s plan" lists each thing with its time',
      'If you have a task planned tonight, it asks "What comes first tonight?": "Keep MCAT study tonight" or "Make time for Claude"',
      'Make time shows what it would mean before anything changes: "Shower first, then Bloom until 11:48 PM." and "Move MCAT study to your Inbox for Thu, Dec 10" with a tick you can take off (a repeating task reads "Skip tonight’s …"). Nothing moves until "Confirm plan" (it reads "Saving plan…" while it works); "Go back" changes nothing. After it, it shows the plan and "Bloom will remind you at 11:48 PM." If a task couldn\'t be moved, it says it is still on tonight\'s schedule and shows the plan again for you to look at before any reminder is set. If the time you chose passes while it saves, it says "That time has passed. Review what’s left tonight." with what did move. While it saves, Close waits until it is done, and what moved on an earlier try stays in the list',
      'A task that only mentions sleep, like "Review sleep physiology", now counts as one of tonight\'s tasks. Only a task named "Sleep" or "Bedtime", or in your Sleep category, is left out',
      'A task you keep stays at its time: with Call Sam at 11:20, the time for Claude ends at 11:20. A task you keep that has already started comes first',
      'At that time a reminder says "The time you set for Bloom is up. Save the rest for tomorrow?" with "I’m done" or "Put it in my Inbox for tomorrow"',
      'Keep it tonight, and what you were working on goes in your Inbox for tomorrow. Naming it is optional ("Name what you’re working on"), and the keyboard doesn\'t open by itself. With no time left after the routine: "Put it in my Inbox for tomorrow" or "It\'s urgent, I\'m doing it now". Close is always there, and if you close it Bloom may check in again in 30 min',
      'If you say it\'s urgent, or don\'t answer, Bloom checks in 30 minutes later if the app is still in use. After a plan, 30 minutes after its end. After it goes in your Inbox, or "I’m done", not again that night. At most 3 a night',
      'How long the routine takes: set it in Sleep & evenings ("How long your night routine takes"). Left blank, Bloom uses your timed tasks with that name from the last 3 weeks (3 or more), or a guess (shower 20 min, face 5, teeth 5, clothes 5, meds 2), and says when it is guessing',
      'The log is read every 15 minutes, so the notification can come up to 30 minutes after you start. Turn it off in Sleep & evenings: "Notice apps in use near bedtime"',
      'Only app use from when that time starts counts, so something you stopped before then doesn\'t set it off. An answer given offline is kept on the phone and sent when you\'re back online; until then the sheet says Bloom may still check in. A task put off at 6 AM, still inside the night, goes to that same morning',
      'In Sleep & evenings, "Sleep I need" is now "Sleep I need, for the late-night check-in", since bedtime plans and the goodnight reminder use 8½ hours',
      'This needs a database step and the web-sync function deployed again before it works (supabase_night_watch.sql)',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Before bed: when to go to bed for tomorrow morning, an hour ahead',
    changes: [
      'An hour before your bedtime reminder, a notification says "Hey, check this out." and what tomorrow starts with, like "Tomorrow starts with Coffee with Jillian at 9:00 AM." If plans overlap tomorrow, it says "Two plans overlap tomorrow." (or "There are overlapping plans tomorrow.")',
      'Tapping it opens "Before bed" with the answer in big type: "Bed by 12:05 AM (Thu)" (the day shows when it is after midnight), and "2h 35m until bedtime." Under it, the steps, earliest first: "Wake up by", "Leave by", then your first thing, each with where the time comes from ("25 min from this task’s Prep time.", "Based on 9 mornings when you left about 50 min after waking.")',
      'How long you take to get ready and to travel is worked out from your last mornings: when you woke up and when you left home, from check-ins. It needs 3 mornings. Until then the bedtime is marked "Estimate" and says what is missing',
      'If "Wake up" on your schedule is after your first thing (a call at 7, wake up at 8), it says so ("Your wake-up is set for 8:00 AM. Call with Sam starts at 7:00 AM."), works the bedtime back from the call, and has "Review wake-up"',
      'If tomorrow has plans that overlap, like coffee with Jillian at the same time as lab work, they are listed under "Overlapping plans tomorrow" with "What would you like to do?": "Open" either one (it opens tomorrow at that task) or "Keep both for now". They show even when there is nothing in the morning ("No morning plans")',
      'If tonight’s schedule has a Sleep time that is different, both are shown, with "Review schedule"',
      'Answering the bedtime questions after midnight: a "Brush teeth" on a checklist set for just after midnight (12:30 AM, say) is now ticked there, on its own date, instead of being added as a separate task',
      'If tomorrow morning needs you in bed earlier than usual, the bedtime reminder comes earlier too',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Inbox fixes from ChatGPT\'s review: the right wait, the right tasks, any day, one celebration',
    changes: [
      'How long a task waited in the Inbox now stops when you give it a day. A task that sat there for an hour and got done a week later no longer counts as a week. Put back in the Inbox, it starts a new wait',
      'Asking the assistant for "File notes in my inbox, and Read chapter tomorrow" puts only File notes in the Inbox. A time you gave is never taken away. If it can\'t tell which task you meant, the review card asks: "Add to Inbox" or "Add to schedule"',
      'In Saved tasks, an Inbox task has "Schedule…", which picks a day as well as a time. If you asked for a day when you made it, that day shows under its name ("For Thu, Dec 10") and Schedule… starts there',
      '"✓ Already done" is now "Mark done today", and the sheet closes after it',
      'The 📥 Inbox folder is always there. It says "When you schedule a task, it leaves the Inbox." Empty, it says "Your Inbox is empty. Tasks without a date will appear here." A search with no results says "No tasks match \'…\'."',
      'When you schedule an Inbox task it asks "When should it start?", and the button says exactly what will happen: "Schedule for Thu, Dec 10 at 9:00 AM". The day you asked for is kept with its year, so it is right even weeks later. Older tasks that only have the day in their notes show it as written and start on today',
      'The assistant tells similar tasks apart ("Read chapter 1" and "Read chapter 2"). If it isn\'t sure where one goes, or you said "saved task" (which could mean a reusable copy), the card asks "Where should this go? The Inbox is for one-off tasks with no day yet." with the day it suggested on "Add to schedule", and Accept waits until you choose',
      'Undo after "Mark done today" now puts the task back in your Inbox, unticked, with the same wait as before',
      'The celebration card now reads "Done after 8 days in your Inbox." It sits in the lower part of the screen, above the More button, and has its own Undo, which only ever undoes that task (ticking something else while it shows takes it away), and a "Dismiss celebration" button, and has no flowers if your phone is set to reduce motion',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'The assistant can put tasks in your Inbox; Saved tasks has an Inbox folder; finishing a task that waited there gets a celebration',
    changes: [
      'Tell the assistant to make something an inbox task (or a saved task, or "no day yet") and it goes in your 📥 Inbox with no day or time, keeping the length you gave. If you named a day too ("tomorrow"), that day is written at the start of its notes, like "For Thu, Dec 10."',
      'On the assistant\'s review card these read "Add “Refill LN2” to your Inbox" with a "📥 Inbox · no day yet" tag. In Edit, the "📥 Inbox · no day yet" button switches a task between the Inbox and a day',
      'The 📋 Saved tasks sheet now has folders across the top for All, 📥 Inbox (with how many are in it) and 📋 Saved. All lists your saved tasks, then the Inbox under its own heading. Search looks in both',
      'Tap an Inbox task there to give it a time today (Start now or Different time), and it leaves the Inbox. "✓ Already done" checks it off as it is',
      'When you finish a task that was in the Inbox for 3 days or more, even if you gave it a day first, a card drops in at the top with its name and "In the Inbox 8 days. Done." while blooms open around it. Tap it, or wait a few seconds, and it goes',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Saved tasks and the night routine question, reworded with ChatGPT',
    changes: [
      'In a task\'s More actions, "Save to Saved tasks" is now "Save a reusable copy". It copies what the editor shows right now, so a name you just changed is the name that is saved; the task on your day only changes if you save it',
      'It confirms with "Saved to Saved tasks." If a saved task already has that name: "A saved task already uses this name." Change the name to keep both',
      'The Saved tasks search box is there from the first saved task. Searching while a folder is open says "Searching all folders"',
      'Folders: "Put in a folder", or "Move to a folder" once it has one; then "Choose a folder", "No folder", "New folder name" and "Create folder". Removing asks "Remove \'{name}\' from Saved tasks? Copies on your schedule will stay."',
      'Night routine question: "Not yet" is now "Remind me in 45 min", and an × closes the question without answering. With a keyboard, opening it goes to "Yes" and Escape closes it',
      'In the goodnight check-in list, the mood slider reads "How healthy the mood felt: 4 of 5"',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Goodnight recap: plainer status lines, one task by name, a quieter routine question',
    changes: [
      'Statuses are said by name, like "Fatigue was logged for 3h 20m." or "Migraine has been marked active since 7:30 PM." A status you made yourself reads "{name} · 1h 30m logged"',
      'If a status started again later in the day, the recap gives the time it started again, not the first time',
      'On a busy night the recap names one finished thing and counts the rest; "See today\'s timeline" shows them all',
      'A day with nothing logged now says "No mood or body entries today."',
      'Night routine questions wait as a small "…" beside the blob instead of covering the task underneath. Tap it to see the question',
      'Two or more answers saved together all stay ticked, and "Set out clothes" on a task\'s checklist gets ticked instead of a new item being added',
      'Screen readers: each cloud on the recap is a button that says how many check-ins it holds and when, and both statuses drawn are read out',
      'The Morning, Afternoon and Evening labels stay at the right times on the day the clocks change',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Goodnight fixes from the Codex review',
    changes: [
      'Check-ins a few minutes apart now share one cloud with a number, instead of four clouds stacked on top of each other',
      'The "how healthy does it feel" slider is about your mood, so the recap no longer calls it a body rating. In the check-in list it reads "how healthy it felt", and it sits with the clouds, not with your body',
      'If you said yes to brushing your teeth and then untick it at goodnight, the "Brushed teeth" Bloom added for you is removed. Anything you ticked yourself is left alone',
      '"See today\'s timeline" now takes you to Today, even when you opened the recap from settings',
      'If the only things you finished were tasks without a time, the recap says how many you checked off again, instead of leaving them out',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Goodnight recap redesigned with ChatGPT',
    changes: [
      'Your day is now one picture: your check-in clouds where they happened, and what your body was carrying below them, from morning to now. Clouds close together share a place with a number; tap one to see them',
      'Under it, a line or two saying what the picture shows, using the words you logged, like "You logged ‘anxiety’ in the morning and ‘calm’ in the evening." No scores',
      'Up to two finished things by name, with "See today\'s timeline" for the rest. "See check-ins" lists every check-in',
      'A dusk-blue sheet, and the choices are "Not tonight" and "Sleep tight", always on screen',
      'Keyboard: focus stays inside each bedtime step, and Escape skips the check-in',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Night routine fixes',
    changes: [
      'A yes only ticks a task that is that thing ("Shower", "Brush teeth"), never one that just mentions it, like "Pick up meds". Meds never tick a task: your doses are confirmed the usual way',
      'At goodnight, what you leave blank stays blank. The recap says what you did ("Tonight you brushed your teeth.") and doesn\'t list what you didn\'t',
      'Night routine has its own settings in Sleep & evenings: on or off, which things it asks about, and notifications, which start off. A notification says only "Night routine: Open Bloom to check in.", one at a time',
      'Fixed: a task like "Buy a bed" or "Sleep lecture" no longer counts as your sleep time',
      'Fixed: on the nights the clocks change, the typed wake-up time still gives 8½ hours',
      'Fixed: "Show tonight\'s now" in settings no longer runs your Sleep shortcut',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Goodnight shows your whole day: clouds, body, done',
    changes: [
      'How you felt: every check-in cloud of the day in order, the times they cover, and your average mood and body rating',
      'Your body: each status you had that day, with how long it ran',
      'Done: how many of the planned things you finished, with a bar, and the first few by name instead of a long sentence',
      'Logged: places and rides as small tags',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Night routine check-ins: teeth, face, meds, shower, dinner, clothes, workout',
    changes: [
      'In the evening the blob asks one small thing beside itself, like "Have you showered yet?", with Yes, Not yet and Not tonight. It is never a screen of its own',
      'Never a barrage: one question at a time, at least 40 minutes apart, and no more than four a night. Not yet asks again later',
      'It learns when to ask: a quarter hour before the time you usually say yes, and later if you often say not yet',
      'A yes goes on your schedule: it ticks a matching task (a "Shower" task, say), or a matching subtask, or writes it in as done at the time you said it',
      'Sometimes it says a past night back: how you took care of yourself last night, or a night you skipped something and checked in low',
      'Starting goodnight shows the whole list on one screen to tick, and the recap has last night and tonight',
      'With notifications on, your phone gets the next question only, never all of them',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Save a task from your day into Saved tasks; folders and search there',
    changes: [
      'Open a task on your day (or in the Calendar), tap ⋯ at the top, then "Save to Saved tasks". It is added to the 📋 Saved tasks list with its length, labels, colour, icon, notes and steps, and no day or time. The task on your day stays as it is',
      'If a saved task already has that name, it is not added twice; the sheet says "Already in Saved tasks"',
      'In Saved tasks, tap a task and then "Put in a folder" to file it in a folder, new or existing. Once there are folders, a row of them sits above the list: All, then each folder. Tap one to see just its tasks',
      'Once you have 8 or more saved tasks, a search box sits at the top. It looks in every folder, at names, folders, notes and steps',
      'Tap a saved task and then "Remove from saved tasks" to take it off the list. Anything it already put on your days stays',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Drag a task to a new time; tap a pill or a block\'s icon to open it; time in Bloom is recorded',
    changes: [
      'Tap a task\'s coloured pill to open it, the same as tapping its name',
      'Press and hold a pill, then drag it up or down the day. The time it will land on shows above it as you go, in 5-minute steps. Let go and only that task moves; a repeating one moves for that day only. Undo puts it back. Near the top or bottom of the screen the day scrolls along with you',
      'A quick swipe that starts on a pill still scrolls the day',
      'Tap a time block\'s round icon to open the block. Its other actions (clear from today, delete) are on its name now',
      'A block\'s icon, check circle and collapse button are a little bigger, and each takes a tap across a fingertip-sized square around it',
      'Time spent in Bloom is recorded, from when it comes to the front to when it goes to the back, on every device you use it on. It shows as "Bloom" alongside the apps your phone already reports: on the day\'s layers and in Informatics. A few seconds is not counted, and a computer tab left open counts three hours at most',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Focus Now times each step',
    changes: [
      'Tap Focus Now on a task with steps and each step is a header with its own countdown and a ✓ to tap when it is done. Ticking one starts the next',
      'The ring is split into the steps, shaded dark to light, and fills in as you go until it is a whole ring',
      'Finish a step early and the time it didn\'t use spreads over the steps still to go, and Bloom says "Good job, you finished early!". Run over and the steps still to go shrink to fit, and it says "Completed, good job!"',
      'Tap "+ step inside this one" to break a step into smaller steps, each timed too. Ticking the bigger step instead counts all of it as one time. The smaller steps are kept for next time',
      'Every step\'s time is saved. Next time, each step starts with what it usually takes. Steps with no times yet split what is left of the task evenly',
      'Once every step has been timed twice, the task shows what its steps usually add up to, with a button to make the task that long. Nothing changes unless you tap it',
      'Leaving Focus stops the step clock. Opening it again carries on where you left off',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Two things at the same time are drawn side by side; a block\'s header stays on one line',
    changes: [
      'When something starts while another thing is still going (a reception 11–3 and a lab run from 12), the first one\'s pill now stops where the second starts. The rest of it carries on as a thin bar in its colour down the left of the second, to where it ends. Before, the lab run sat under the whole four-hour pill, as if it started at 3',
      'Something inside both of them (Check email at 12) goes in the one that started last. That one becomes the box; the other stays a plain task, with its bar running alongside the box. Before, the reception became a box with the lab run inside it, though the lab run goes on two hours longer',
      'A block\'s name, its time and its buttons stay on one line. A long name is cut short with "…" instead of spilling onto lines of their own',
      'The "+ Add a task in …" hint in a block is now just "+ Add a task", and it no longer sits on top of the block\'s name and time',
      'Overlaps under 10 minutes are drawn as before',
      'Something that starts while another thing is going only sits inside it ("meanwhile") when it is also over by the time that thing ends. Breakfast 8:35–8:50 no longer shows as happening during a walk that ends at 8:45; it has its own row',
    ]
  },
  {
    date: '2026-12-09',
    summary: '"Now" shows once on the timeline',
    changes: [
      'When two tasks overlap, both drew a "now" with the time, so it showed twice. Only the first one in progress draws it now',
      'The time sat on top of the task\'s title ("d Shine"). It now goes at the end of the task\'s time line, like "8:26 – 8:56 AM (30 min) · now 8:37 AM"',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'The morning screen no longer guesses when you got up',
    changes: [
      'The "Good morning" screen used to say "Up since about 7:33 AM." That time was only the first sign of your phone after a quiet night, which can come from the phone itself (an alarm time, the location app reporting in) while you are still asleep. It now just asks about the quiet minutes',
      'This morning the location app checked in at 7:33 while your phone was still on the charger, and Bloom took that as you being up. A check-in on its own no longer counts as waking, and it no longer sends the good-morning notification. Taking the phone off the charger in the morning still does',
      'Last night\'s wake-up is set to 8:00, the first time you used your phone',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'The ✨ assistant can move one day of a repeating task',
    changes: [
      'The assistant now sees each day your repeating tasks land on over the next two weeks, not only one-off tasks. Ask it to move this week\'s lab work and it finds the tasks even when they are set up to repeat',
      'Moving one of those days moves that day only. The rest of the series stays where it was, the same as editing "this occurrence" yourself',
      'It can cancel a task for a day too, when it is not happening and is not moving anywhere',
      'Tell it which day each step now happens ("run Wednesday, prep Thursday, run Friday") and it puts each task on the day of its step. A booking you name ("I booked the Cytek 12–5 Friday") is where that day\'s instrument tasks go, in their usual order',
      'Between midnight and 5 AM, "today" means the day you are finishing, and the plan says which date it took "today" to be',
      'Each suggested move shows where the task was and where it goes, like: Move "Run flow, round 2" Fri, Dec 11 → 1:00 PM (that day only)',
      'The assistant is also told each task\'s label, length and note, so a request about a kind of work finds tasks whose titles don\'t say so',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'The blob says what your day actually holds',
    changes: [
      'Tap the blob on Today and it tells you what is on now, what is done and what is still open, by name, instead of a general line',
      'Under that, a quote from Audre Lorde, bell hooks, Toni Morrison, Mary Oliver or Virginia Woolf, with where it is from. A new one every time, picked for what your day holds: studying, people, a low mood, a lot still open, or an empty day',
      'Goodnight ends on a quote too, unless you have written your own lines',
      'Between midnight and 5 AM the blob still talks about the day you are finishing, and a check-in saved at bedtime then counts toward that day\'s recap',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Goodnight: your day, a goodnight, and a coin for the calendar',
    changes: [
      'Bloom takes the first timed thing on tomorrow morning\'s schedule as when you\'re up. Eight and a half hours before it, the blob on Today thinks "Zzz". Nothing opens by itself. For mornings with nothing scheduled, or when you\'re up before your first thing, there is a time to type in How you\'re running → settings → Sleep & evenings',
      'Tap the thought: any question Bloom still had waiting, one check-in you can skip, then a short recap: what you finished, what was logged, how many times you checked in, and one line to end on',
      'Choose Goodnight or Not tonight. Goodnight turns the screen to night, says "Sleep tight" and brings up the day\'s coin: a silver coin with a symbol for the day. It catches the light as you move the mouse, or as you tilt your phone once you tap "Enable tilt". With reduced motion on it stays still',
      'The coin is saved to your calendar, under that day\'s number. Hover the day, tap it, or press Enter on it to see what was on it instead. The symbol is a finished task\'s own icon when it has one, otherwise the moon; "Change symbol" offers others',
      'The closing line can be your own words: "Goodnight wording" in the same settings copies a question for ChatGPT and takes its reply back',
      'With reminders on, your phone gets "Bloom wants to go to sleep with you." at the same moment',
      'Bloom can\'t lock your phone itself. If you name a Shortcut in the same settings, Done opens it in the Shortcuts app, and the Shortcut can turn on Sleep Focus and lock the screen',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Search finds the app itself, and every connection is in one place',
    changes: [
      'Search now covers Bloom, not only what you wrote in it. Type "dns", "api key", "font", "sign out", "spotify", "notifications" or "mantra" and the page or setting it lives in comes up first, with the path to it. One tap opens it',
      'Every page, every Settings section, every view in Insights and every group in the How you’re running settings is in it. A check now fails the build if a new section is added without being made searchable',
      'Settings has a new section, Connections: Websites (NextDNS), Music (ListenBrainz) and Location & phone signals together, each with whether it is working. Before, the NextDNS key could only be entered five taps deep inside a card in Insights',
      'When a connection fails, Bloom says what is wrong and what to do ("The API key saved here isn’t a key: something else was pasted into the box") in place of the raw error, both in Connections and on the Sites tile',
      'Fixed directions that pointed at places that had moved: Saved places is under Settings → Reminders; the thought journal is under ⋯ on Today; the Insights page is called Insights',
      'Fixed: a search result with a highlighted word no longer breaks its title onto three lines',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'A tidier corner; the walk sits where its session happened',
    changes: [
      'The bottom corner is two buttons again: + to add, and one "⋯" above it. Tap ⋯ and Saved tasks, Thought journal and Assistant fan out with their names; tap anywhere else to fold them away. The assistant\'s count shows on the ⋯ while it is folded',
      'A task that carries another ("Walk Prince" carrying the MCAT walk) now sits at the time the session it carries actually happened, once that session is on the day as finished. The two show as one row, whatever time the walk was planned for or had been moved to',
      'The streak calendar is drawn evenly: every number sits at the same height whether or not its day has a dot, and a stretch that crosses the end of a week is rounded off on each row',
      'Anything saved as finished (a ride Bloom logged, time in an app) reads as done instead of overdue, and a task you have already ticked is never listed as cut to catch up',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Saved tasks, one tap from the day',
    changes: [
      'A 📋 button sits with the others in the bottom corner. It opens your saved (premade) tasks, plus anything on today that has no time yet',
      'Tap one and choose: Start now puts it on the day at this minute; Different time lets you pick the time; Cancel does nothing',
      'A premade task is copied onto the day and the saved one stays for next time. An unscheduled task is simply given its time',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'After Work starts when you leave work; a walk inside a walk inside a task still shows',
    changes: [
      'A block planned to follow a place (After Work, after Work) now begins the moment you leave that place, not at its planned time. Leave at 4:39 and the bus home is the start of your evening, not a gap before it. Its end stays where it was',
      'Walk Prince rides in the MCAT walk. When the MCAT walk itself sat inside another task ("Fanfic and MCAT"), Walk Prince had nowhere to show and vanished. It now shows alongside the MCAT walk inside that task',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Running behind: what can be cut is cut, what can\'t steps around',
    changes: [
      'When the day has slid (you woke late, or got to work late) and a task now lands on something fixed, Bloom no longer leaves the two overlapping. What can be cut is cut for the day: a walk, breakfast, a chore. Work, study and medication are never cut; they move to just after the fixed thing',
      'What was cut is listed at the top of the day ("2 cut to catch up"), each with a Keep button. Kept, it steps around the fixed thing instead',
      'Like the slide itself, this is worked out fresh each time the day is drawn and nothing is deleted: on a morning you are up on time, nothing is cut',
    ]
  },
  {
    date: '2026-12-09',
    summary: 'Websites and services: the laptop too, told apart from the phone',
    changes: [
      'The same NextDNS ID can now go on your laptop as well as your iPhone. Give each a name when you set it up ("iPhone", "Laptop") and Bloom keeps which device each site was on',
      'The Sites tile for a day now has a line per device ("Laptop about 2h 5m · iPhone about 1h 20m"), and each site says which device it was on. A stretch with both online counts once toward the day',
      'The setup steps under Settings → Websites in that card now cover the laptop (Mac and Windows)',
      'To switch it on, supabase_web_sync.sql has to be run again (it adds the device column) and the web-sync function deployed again. Until then the sites still show, as one unnamed device',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Hey Bloom: say a to-do out loud, and free time offers what is waiting',
    changes: [
      'A shortcut named Bloom on your iPhone can now hand Bloom what you say. "Hey Siri, Bloom", then "I need to buy paper towels", and "Buy paper towels" is on tomorrow as a to-do, with Bloom closed. Say "tonight" or "on Friday" and it goes on that day instead',
      'The link for it is in the check-in setup, under "Hey Bloom", with the three actions the shortcut needs',
      'A free stretch on today now offers up to two of the day\'s to-dos that have no time yet ("Buy paper towels now?"). Tap one and it takes that time',
      'The offers hold back while your newest mood check-in of the day is low, and come back with the next okay one. With no check-in yet that day they show',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Rides and outings go on the day, not only in the time log',
    changes: [
      'A bus ride, a car ride or an outing Bloom reads from your check-ins now lands on the timeline as a finished task at the time it happened. Before, only named app time did, so twenty minutes in an app on the bus home showed as that app and nothing said you were on the bus',
      'It still appears a quarter of an hour after the trip ends, so the whole journey is in before it is written down',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Happens during this: one task carries another, and you set it up in the task itself',
    changes: [
      'A task has a new row, "Happens during this". Open Walk Prince, type how the other thing\'s name starts ("MCAT morning walk") and add it. From then on anything that day with that name sits inside the walk, like "meanwhile · Jacob" inside a class',
      'The task you named it on is always the outer one, whichever is longer, and the one inside lasts as long as it does. Before the session has been logged, its name holds the place inside the walk',
      'Two tasks can carry the same name (a morning and an evening walk both carrying "MCAT"): the nearer one in time takes it, and nothing more than three hours away is taken at all',
      'It works both ways for done: ticking the outer task shows the one inside as done, and a session logged as finished logs the walk it rode in, unless you untick the walk yourself',
      'Insights counts the shared time once, on the thing inside and at the outer task\'s length, so "how many hours on MCAT?" is right and the walk is not added on top. A session that was logged for you already finished now counts even though it never went through the completion log',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Named app time goes on the day; the break\'s number is the button',
    changes: [
      'When you say what a stretch in an app was for, it now goes onto the day as a finished task at the time it happened, so it sits on the timeline inside whatever it was part of. Before, it went into a separate time log and never showed on the day',
      'On a past break, only the length ("33m") is tappable. The "what was it?" prompt beside it is gone',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Tap a past break to say what it was',
    changes: [
      '"Took a 33m break" is tappable now. It opens the add sheet on exactly that stretch, with your premade tasks (Bus ride and the rest), and what you save goes in as already done',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Ask Bloom about anything you recorded; it asks you back; app time gets a name; the bus is the bus',
    changes: [
      'The You page has a question box. Ask in plain words about anything recorded: "How much time with Jacob?", "When did I last have a migraine?", "How was my mood last week?", "What did I do yesterday?", "When do I usually wake up?". It answers from your records and lists what the answer rests on. Add "last week", "in November" or "the last 10 days" to narrow it',
      'It answers by counting through your own records on your device. Nothing is sent to an outside AI, so it can find and count but it cannot reason about things the way a chatbot would',
      'Bloom asks you questions too: one or two at a time, each from something it found ("your mood dips at one time of day; what is it about that time?"), with likely answers and room for your own. What you say is kept on the page',
      'After a quarter of an hour or more in one app, Bloom asks what it was for (for a video app, what you watched). One tap on something you called it before, or a few words, and the time is logged under that name, so it counts in your hours and comes up in search',
      'A ride with a wait of four minutes or more in the middle is read as the bus, and a journey is logged whole once it has been over a quarter of an hour. This morning went down as a 7-minute car ride because the first leg was logged the moment you reached the stop',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Insights opens on "the study of you"',
    changes: [
      'Insights now opens on a new page, You. You are the subject and Bloom keeps the notebook: it reads when your phone is first and last used, how long it is on, what you planned against what happened, the moods you log and when you reach work',
      'Findings: plain statements about how you run, each with how many days it rests on and how sure it is. They start broad (when you get up, how much of a plan happens) and get more specific as days add up: weekdays against weekends and the time of day your mood dips after a week; what follows what (how a late night changes the next day) after two weeks',
      'Mark any finding True or Not me. Not me is kept, and Bloom stops leaning on it',
      'Predictions: each evening it writes down what it expects of tomorrow (when you will get up, phone time, when you will reach work, where your mood will sit, whether a morning plan will slip). Nothing is changed afterwards',
      'The score: every past prediction is checked against what actually happened and the hit rate is shown. That number is the honest measure of how well it knows you',
      'It lists what is still out of reach and how many more days of records each needs. The older charts are all still there, on the tabs beside it',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Search looks through everything',
    changes: [
      'Search only ever looked at task names, events and things you finished. It now covers everything you have written or logged: a task\'s notes, subtasks, who it was with, where and its label; repeating tasks; the thought journal; day notes; the thoughts board; notes; mood check-ins (the why and the feelings); conditions and their notes; logged time; papers; saved places',
      'Type any words in any order; every word has to appear somewhere in the thing. Results show the words around the match',
      'Tap a result to read all of it right there, with a link to its day or its page',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'A thought you are writing is never lost',
    changes: [
      'The thought journal keeps what you are typing on your device as you go (the words, the mood, and photos when they fit). Close the sheet, lose signal, or have the app reload, and it is still there when you open it again. It clears when you save',
      'Bloom updates itself by reloading when a new version arrives, and that reload wiped a half-written thought. It now waits while you have a text box open: the update lands when you leave the field, put the app down, or stop typing for two minutes',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'The cloud faces step down in order',
    changes: [
      'The purple cloud (second lowest) had slanted, angry-looking eyes and read as lower than the blue one. Now the blue cloud is plainly the lowest (sad brows, a deep frown, a tear) and the purple one is just a little down',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Feelings: hold to edit the set, the same as conditions',
    changes: [
      'Holding a feeling chip no longer selects its text. It puts the whole set into edit mode: every chip wiggles with a ✕, you remove as many as you like, then tap Done',
      'The same in the Wellness tab\'s check-in',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Settings, cut down',
    changes: [
      'The bar at the bottom of Settings went from eleven sections to six: Look, Reminders, Calendars, Labels, Account, More',
      'More holds what you have not been using: undo history, saved versions, this list of changes, the task-menu arrangement (never customised) and Notes (one line, untouched since August). Nothing was deleted; each is one tap further in',
      'Look shows three things: theme, accent colour and background. Font, layout, summary display, sound and ambient motion are behind "More options" at the bottom',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'App time is worked out from the order of signals, not their open/close label',
    changes: [
      'Each tracked app sends one kind of signal for both opening and closing, and the server guessed which by taking turns. When you switch apps, the new app\'s signal often lands a few thousandths of a second before the old one\'s, and the old app\'s "closed" was then read as it opening again. That is how LinkedIn collected time you never spent in it',
      'Bloom now ignores that guess for ordinary apps and follows the signals in order: a signal from the app in front means it closed, one from the app you just left is its late close, and one from any other app means it opened',
      'Video apps keep their own opened and closed signals, since a show plays on under other apps',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Conditions: you say positive or negative; 1–10 with 5 as average; hold to edit the list',
    changes: [
      'When you make a condition you now mark it Positive or Negative. That replaces Bloom guessing from the name',
      'Every condition has the 1–10 slider again, with 5 marked as average. A negative one runs to "worst it gets"; a positive one runs to "best it gets" and is green',
      'Hold any tile and the whole list wiggles, each with a ✕ that stays still, so you can remove several in one go; tap Done when finished. Holding no longer highlights the tile\'s text',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'App use: no more phantom two-hour sessions, one mark per stretch, a breakdown when you tap',
    changes: [
      'LinkedIn showed as open from 9:12 to 10:59 because one signal was missed, which flips that app\'s open and close from then on. An ordinary app now ends the moment a different app opens, since a phone shows one thing at a time. Video apps are the exception: a show keeps playing under other apps',
      'The apps lane shows one mark per stretch on the phone (no gap over ten minutes): the app you were in most, with a small number for how many apps it covered, and its trail for how long',
      'Tap it for the breakdown: time and number of opens per app, most time first, then the order they came in',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Strength is a slider, and good states are not rated at all',
    changes: [
      '"How strong is it?" is one slider now, from barely there to the worst it gets. All the way left clears it',
      'A good or steady state (Healthy, Well-rested, Calm, Focused, and any of your own whose name says so: fine, okay, stable, better…) no longer asks how strong it is. "Healthy, 9 out of 10, worst it gets" was backwards',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'A body check after a low mood or a rough pattern',
    changes: [
      'When you log a low mood, Bloom follows up with "How is your body feeling?" Tap anything that applies (migraine, nauseous, fatigued, your own) and it starts that condition now, or say your body feels fine',
      'It also asks when the day shows at least two of: a long stretch on your phone after midnight, two hours or more of video, under five hours of sleep, two or more planned things missed. It says which ones it saw',
      'Once a day for each reason, never within three hours of you logging a condition yourself, with "Not now" and "Not today". It can be switched off in Informatics → How you\'re running → Details → the gear',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Removing a condition from the list is one tap',
    changes: [
      'Under the condition tiles ("What are you feeling in your body or mind?") there is now an "Edit list" button. Tap it and every tile shows a ✕; tap the ✕ to remove that one, then "Done". Before, the only way was a long press on the tile',
      'Removing one takes it off the list only. Anything you already logged with it stays in your history',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Covers are looked up online when a song arrives without one',
    changes: [
      'Songs that came through with no cover (most of them, it turned out) now have theirs found online: Bloom asks the iTunes catalogue for the song and uses its artwork, in the songs popup and on the lane',
      'Each song is looked up once and remembered on that device, a few at a time, so the first open of a long stretch fills in over a few seconds',
      'A song the catalogue does not have keeps the green note',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Leftover moved times can no longer scramble a day; tap songs for a proper timeline',
    changes: [
      'A morning of shifting things left times pinned in impossible places (Breakfast pinned at 7:35 on a day you woke at 7:57; Work pinned to start an hour after you had arrived). A pinned time counted as "you put it there", so nothing corrected it. Bloom now drops any moved time that cannot be true: a task pinned to end before you woke, a block pinned to start after you were already there, a work task pinned to before you got to work. Those go back to following when you woke and when you arrived',
      'Tap the cover in the songs lane and a popup opens with that stretch as a timeline: each song with its cover, when it started and how long you listened',
      'Repeats fold into one row: a song played again and again reads "×6", and the same two to four songs going round read "2 songs on repeat ×8" with both listed',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Sleeping in fixes itself, on every device',
    changes: [
      'The sleep-in slide used to be applied once, on whichever device you opened first, and only if nothing had been moved yet. So the computer could still show Breakfast at 7:35 on a morning you woke at 8. It is now worked out fresh every time the day is drawn, the same on the phone and the computer: everything that is not fixed and that you have not moved yourself sits later by however late you woke',
      'Nothing is saved by it. Moving any one task yourself takes that task out of it; fixed things never move; a gap of over four hours is treated as a phone left alone, not a lie-in',
      'Inside a block you arrived late to (Work), the arrival time still decides, so Clock In and Check email start when you got there',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Songs lane: one cover per stretch of listening, with a count',
    changes: [
      'The songs lane drew a cover for every run of songs, and a green note for each song without a cover, so an hour of music was a column of the same picture. Now one stretch of listening is one mark: the cover you heard most, a small number for how many songs, and its trail for how long',
      'Tap it for the list: the songs played most, with counts, so a song on repeat reads "×6" rather than six pictures',
      'The same song reported twice within a minute and a half counts once',
      'A word you gave a day ("mixed") now speaks for that day only. Yesterday\'s no longer makes today read "Mixed, by your own word"',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Each album trails its own colour',
    changes: [
      'In the songs lane, a cover now leaves a trail for as long as you listened, in the colour of the cover itself (its most colourful part, so a black cover with a red figure trails red)',
      'If the picture host does not let Bloom read a cover\'s pixels, that album gets a steady colour of its own all the same',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Today is just your day: the location card and the read moved to Informatics; moved times follow you between devices; an optional nightly report',
    changes: [
      'The "where you are" card and the "how you\'re running" card are gone from the top of Today. Places are in Informatics → Places; the read, with sleep, phone, songs and its settings, is in Informatics → How you\'re running',
      '"Mixed" is now only said when your own check-ins show a high and a low together (or you tied songs to it, or said so yourself). A late night plus one low check-in reads as low, and days that merely alternate are not called mixed',
      'Times you move for a day are saved to your account, so the computer shows the same shifted day as the phone. Before, each device kept its own, which is why Clock In and Check email sat at their old times on the computer',
      'Nightly report, off unless you switch it on (Informatics → How you\'re running → Details → the gear): once an evening after 9 PM, opening Bloom shows the day in a few lines: the read and why, last night\'s sleep, the phone, the songs',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Songs show as album covers in the side tab',
    changes: [
      'The songs lane now shows the album cover where you started listening to it, in place of the green note and line. An album played through is one cover; tap it for the song and time',
      'A song ListenBrainz could not match to an album keeps the small green note',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Songs now come from ListenBrainz (free), not Last.fm',
    changes: [
      'Last.fm now charges for the key Bloom needed. Bloom reads your listening from ListenBrainz instead, which is free and needs only your username: connect Spotify there once, and every song is kept whether Bloom is open or not',
      'The setting is on the card on Today: Details, the gear, "Listening"',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Folding a block no longer throws the blob down the day',
    changes: [
      'When the block you are in right now was folded up, the "now" dot had nowhere to go and dropped to the next open spot, sometimes hours later (10:44 AM showing under After Work), and the blob went with it. The dot now rides the folded block\'s own row, as far down it as the block is through, and the blob stays beside it',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Getting to work late moves what was planned at work; the orange "Overlaps" and "same time as" notes are gone',
    changes: [
      'When you arrive somewhere later than its block was planned (Work at 9:44, not 8:30), everything planned inside that block starts from when you got there: Clock In, the thaw, checking email, each later by the same amount. Fixed things (a class) stay where they are, and so does anything you already moved by hand that day',
      'The orange "Overlaps …" lines under block names and the "SAME TIME AS …" tags on tasks are removed. Overlapping blocks still show a slightly deeper tint where they cross',
      'A task no longer turns into a container just because a block begins before it ends (the MCAT walk around Morning routine). It only does when most of that block falls inside it',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Blocks stop swallowing each other; the side tab is its own panel; sleep shows as the night, not a mood',
    changes: [
      'A block could "swallow" the next block that started while it was still going, and stretch over it. That chained: Morning routine took in the thaw, the thaw took in Work, Work ran into After Work, so the morning routine claimed to overlap the evening and everything sat inside the wrong thing. Now one only holds another when most of the later one falls inside it, and Work (a place you were at) is never swallowed',
      'Getting to work late no longer pushes the end of Work out by the same amount. Work planned to 5:40 and reached at 9:44 still ends at 5:40, so it stops cutting into After Work and your evening tasks land in After Work again',
      'The layers now live inside the side tab. Open it and a frosted panel runs down the right of the day with a lane for each thing you switched on, lined up with the tasks beside it. Close it and nothing is drawn over the day',
      'Sleep: in the mood lane, the night shows as a moon band from when your phone actually went down to when you picked it up. The mood ribbon stops there and does not run through the night; a check-in you make in the small hours still shows',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'The mood tint is gone; Clock In moves with the rest of the day',
    changes: [
      'The mood tint over tasks and blocks is removed. They show in their own colours again. (The spiky and drippy outlines for a high or low that felt unwell are still there, and the mood ribbon is still in the layers bar when you switch it on)',
      'Shifting the day now carries tasks the clock had ticked for you. "Clock In" sat inside Work, so once 8:35 passed Bloom counted it done and left it behind when you pushed the morning later. Only things you ticked yourself stay put now; a moved task is un-ticked so it can happen at its new time',
      'Slept in: when your phone shows you first picked it up after your morning had already started, Bloom slides the day down to when you woke, once, leaving fixed things and anything you ticked yourself. Undo puts it back. It does not do this on a day you have already moved things by hand',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Clouds back to how they were, with the extras on top; tints keep each task\'s own colour; blocks easier to see; asleep is not done',
    changes: [
      'Clouds, the low-to-high slider and their colours are back to the earlier version. The new things only take over when you use them: tap "＋ Energy" and slide it, and the cloud puffs up or shrinks; pick a feeling and the cloud takes that feeling\'s colour (and its weather); the healthy slider lightens or darkens it. Leave them alone and a cloud looks exactly as it used to',
      'The mood tint on tasks and blocks is now a shade of the thing\'s own colour: deeper when you were low, paler when you were high. It no longer lays blue-grey over the colour you chose',
      'Blocks are tinted more strongly so they stand out from the background',
      'Bloom no longer ticks morning tasks by the clock when your phone was not picked up until after they ended. If you slept through "Rise and Shine", it stays open',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'A layers bar on the right edge; clouds mean energy, health and feeling; folded blocks keep their hours',
    changes: [
      'There is a small handle on the right edge of the screen. Tap it and a slim bar slides out with four buttons: apps, places, mood and body, songs. Tap it again and the bar tucks away; whatever you switched on stays on, and is remembered',
      'Each layer you switch on draws down the right side of the tasks, lined up with the time of day. A mark is its icon with a trail in its colour for as long as it lasted: an app and how long it was open, a pin and how long you stayed (a dashed trail for a trip), a note and the stretch of songs. Tap a mark to read it',
      'Mood is a ribbon: its colour is the feelings you tagged, its lightness healthy to sick, its width your energy, sliding from one check-in to the next. Conditions run beside it',
      'The line of bars down the left edge and the app and song chips under task names are gone; the layers replace them',
      'App marks are a coloured badge with the app\'s initial. Bloom cannot get the real app icons from the phone',
      'Clouds changed meaning. The slider is now energy, drained to buzzing, and sets how BIG the cloud is. The second slider, sick to healthy, sets how LIGHT or DARK it is. The feelings underneath give it its COLOUR and its weather: sadness, loneliness and regret rain; excitement, gratitude, contentment, pride and hope glimmer; anxiety and overwhelm are windswept; anger carries a bolt; disgust hangs as fog. A cloud with no feeling tagged is plain grey-white',
      'Check-ins you already made read as before: their old low-to-high value is taken as energy',
      'A folded-up block now holds on to its hours. Check-ins and marks made during it stay on its row, where before they slid off toward the next task',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'One outing, one entry: Walk Prince sits inside the MCAT walk',
    changes: [
      'When two things on a day are plainly the same outing (both names say walk, or run, gym, bike… and they are within two and a half hours of each other), the shorter one is shown inside the longer one instead of as its own row later on. So "Walk Prince" now sits inside "MCAT night walk", and the morning pair the same way',
      'Once the outing is ticked, the one inside it reads as done too',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Fixed tag on what you already have, and the assistant sets it on new things',
    changes: [
      'Everything already on your calendar that happens at a set time (classes, meetings, seminars, appointments, receptions, deadlines) now carries the Fixed tag, stamped once. You only set it by hand on new things, and you can take it off anything',
      'The assistant decides fixed or not for each task it adds, from what the thing is. If it does not say, Bloom reads the name and label for clues ("meeting", "class", "appointment", "CTI"…). Either way the switch in the editor has the last word',
      'When the assistant adds a fixed thing, older tasks with the same name in its timeframe that day are removed and the new one takes their place (it stays done if the old one was)',
      'Two things at the same time nest more readily: the longer one hosts the other, down to short tasks, and when both start at the same minute the longer one is on top',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Push something later and the rest of the day follows; a Fixed time switch; the mood tint is a real gradient',
    changes: [
      'Move a task or a block later and everything after it that is not done moves down by the same amount, on its own. No list to tick through. Undo puts it all back. (This had stopped working when routines became blocks: only routine steps used to carry the day with them)',
      'Fixed things stay where they are. Every task and block has a "Fixed time" switch in its editor, and you can turn it on or off for anything. Where you have never touched it, classes, meetings, deadlines and urgent things count as fixed, as before. Fixed things show a small pin on the timeline',
      'Moving something earlier still asks what should come with it',
      'The mood tint on tasks and blocks was a flat grey film. It now follows time: deepest at the moment you checked in, thinning out over the hours either side, and sliding from one check-in to the next. On blocks it is half as strong so the words stay readable',
      'A block drawn in several pieces drips only off its real bottom edge, not off every piece',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Look up a person and see every time they appear',
    changes: [
      'Bloom now reads who a task was with: the "with" field, a name leading the title ("Jacob: continue the stain"), or "with Jacob Ray" in the title or description. A first name and a full name are treated as one person',
      'Informatics lists your people under the question box with the time logged with each. Tap one, or ask "Jacob" or "Jacob Ray CLL", and you get every finished session with them, the total, and what it went on',
      'This is people only so far. Places already have their own view; tagging things and actions the same way is not built yet',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'The day shows its layers: mood on the tasks, media on the rail, same-time things nested',
    changes: [
      'Each task now carries the mood it sat in. Its pill is lighter where you were high and darker where you were low, sliding from one to the other between your check-ins. A high that felt unhealthy makes it spiky; a low that felt unhealthy makes it drip. Container blocks do the same across their whole wash',
      'What was on shows where it happened: small chips on a task or block for the apps open and songs played through it ("▶ Crunchyroll 40m", "♪ Speed Drive +2"), and a thin lane down the left rail with a bar for each stretch an app was open and a dot for each song. Tap a bar or dot to see what it was',
      'Something at the same time as another task now sits inside it ("meanwhile · Jacob"), with its own tick, not as a second row underneath',
      'The card on Today is down to the read, the two-week beads and five dots. Sleep, phone, songs, sites and settings are behind one "Details" button',
      'Today on the calendar has a firm ring and its number on a filled badge',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'A healthy/unhealthy slider; check-ins are a proper screen; Bloom speaks up when you are up too late for tomorrow',
    changes: [
      'Every mood picker has a second slider under the first: unhealthy to healthy. A high can feel unwell and a low can feel sound, and now you can say so. It is optional and saved with the check-in',
      'The read uses it: a high that feels unhealthy counts strongly toward running high, a low that feels unhealthy toward running low, and both in one day reads as mixed',
      'When Bloom asks for a check-in it is a full screen again, not a line at the top that could vanish under your thumb. It stays until you answer, put it off, or say not today',
      'If you are still up past when you would need to be asleep for the first thing tomorrow (eight hours before it, changeable in settings), Bloom asks to talk: a notification if the app is closed, the screen if it is open, once a night',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'The card on Today, redrawn: a picture, not a page',
    changes: [
      'Opened, the card used to be a long column of headings, bullet lists and sentences. Now it leads with the read in two words beside a soft orb of its colour ("Running low"), and the reasons are a few small chips',
      'Two weeks are a row of beads. Tap one to look at that day',
      'The day is up to four tiles with one number each: Sleep, Phone, Songs, Sites. Tap a tile for its detail; only one is open at a time. A tile with no data is simply not there, so there are no more "not connected" paragraphs',
      'Naming a day is five small dots. Setup and the fine print live behind the gear',
      'The separate phone line on Today is gone; phone use is the Phone tile, so there is one card where there were several',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Routines are time blocks now; Bloom asks for check-ins; no more "stable for 20 days"',
    changes: [
      'Routines are gone. Each one that had timed repeating tasks (your Morning routine) is now a repeating time block covering those tasks, like Work and After Work. The tasks keep their times. The Routines tab and the "file under a routine" choice are gone with them',
      'Bloom asks for a mood check-in when your day gives a reason to, so you do not have to remember: phone use after midnight, a long stretch of video, getting back from the gym, or nothing logged by mid-afternoon. It shows as one quiet line above the card on Today saying why it is asking; tap it to answer, or × to wave it off. With the app closed it sends a notification for late-night phone use or after a long video sitting, at most one every six hours',
      'Bloom no longer guesses about days before it started watching, and no longer calls a day stable just because you opened the app. That is what produced "stable for 20 days"',
      'Two things at the same time (class and "Jacob continues the stain", both 2:00 to 4:00) no longer draw as two full-length stretches one under the other. The second is compact and says "same time as" the first',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Your phone use, shown quietly on the day and in Informatics',
    changes: [
      'Today has one new line under the place line: "📱 2h 10m on your phone · Crunchyroll 1h 12m, Claude 31m". It only appears on days with data. Tap it for the day as a 24-hour strip, one colour per app, and the apps by time, with how much was video and how much was after midnight',
      'Informatics has a new Phone view: total and daily average, video share, time after midnight, your most used apps, and every day as its own strip so you can see when in the day it happened',
      'A show playing picture-in-picture under another app is counted once toward the day\'s total, and for as long as the video app itself stays open',
      'Phone use now feeds the read, modestly and only after a few days of data: far more app-hopping than your usual leans high, three hours or more of video leans low. These are rules of thumb, and the card shows the numbers they went on',
      'The app automations can use one link for both "opened" and "closed"; Bloom works out which it was',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Websites and services, from the whole phone',
    changes: [
      'An iPhone will not let any app see which sites you visit. A DNS service (NextDNS) installed as one settings profile sees every site and service the phone contacts, from every app and browser. Bloom now reads that log every 15 minutes and shows, for any day you tap in the card on Today, which sites and services you were on and for about how long, including after midnight',
      'Set it up under Settings in that card: make the account, install the profile, paste your ID and API key. After that there is nothing to do',
      'It knows the site, never the page, the video or what you typed. Minutes are an estimate, counted in five-minute stretches. Apple, ad and analytics traffic is left out',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Fixed: a stop somewhere unnamed was swallowed by the drive home',
    changes: [
      'Checked against the real check-ins from Dec 7: the 47 minutes at the gym were still being read as part of one 58-minute car ride, because leaving an unnamed place turned the whole stay into the trip. A stay of five minutes or more now keeps its own time, and the trip home starts when you were last seen there',
      'That stay shows as an unnamed spot until you label it. Bloom will ask; name it and pick Exercise, and from then on it reads as climbing',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'No Shortcuts needed: Bloom reads the phone from the location app',
    changes: [
      'OwnTracks already sends the battery level and whether the phone is charging with every report. Bloom now uses that: it knows when you plugged in, when you unplugged, and when the battery was falling fast because you were on the phone. Each one is a moment you were awake, so bedtimes and wake-ups get more accurate with nothing for you to set up',
      'The good-morning notification is now sent from the first report after a quiet night, or the morning unplug. No alarm automation needed',
      'Shortcuts are optional now. They are only for things the location app cannot know: which apps you open, and the exact minute your alarm stops',
      'Limit: Bloom only knows what OwnTracks reports. In its "significant" mode that is almost nothing while you are at home overnight; "Move" mode reports through the night and costs more battery',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'Find and put back a task that was taken off today',
    changes: [
      'When a repeating task has been taken off a day (skipped, or pushed off by a schedule shift), Today now says so under the place line: "1 taken off today · MCAT". Open it and tap Put back to return the task to the day at its usual time',
      'This is how to recover the tasks the Dec 7 shift removed: that shift hid them from the day and then failed to save them to the next one',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'What you listen to, and what it says about how you are running',
    changes: [
      'Bloom now keeps your listening. Last.fm records every song Spotify plays, whether Bloom is open or not, and Bloom reads it back. Set it up under Settings in the card on Today: three links, then your Last.fm username and a key',
      'Tap any day in the card to see its songs: how many, from when to when, how many between midnight and 5 AM, most played first',
      'Tap a song to say which state it goes with: manic, depressive, mixed or apathetic. From then on, a day with those songs on it counts toward that state in the read, and the read shows which songs it went on',
      'When a song keeps turning up on days you named, Bloom offers to tie it to that state',
      'Apathetic is now a state of its own: you can call any day apathetic, and apathetic songs can make a day read that way',
      'YouTube: on a computer the Web Scrobbler browser add-on sends what you play to the same Last.fm account. The YouTube app on a phone cannot report what it plays',
      'The phone links no longer need deploying by hand: a GitHub Action now deploys the place-hook function and its SQL whenever they change, once a SUPABASE_ACCESS_TOKEN secret is added to the repository',
      'Fixed: app-use signals with an app name ("open:Instagram") would have been refused by the database. The rule that only allowed five signal names is gone',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'The gym counts, one After Work block, and no ticks for things you weren\'t there for',
    changes: [
      'Arriving somewhere and staying now reads as being there. Before, a drive that ended with your phone going quiet (OwnTracks in "significant" mode stops reporting once you stop) stayed a drive, so an hour at the climbing gym never showed. Now the trip ends at its last check-in and the stay starts there. If that spot is within about 400 m of a place you have named, it is that place',
      'Two blocks with the same name whose times overlap (After Work twice) now show as one block, from the earlier start to the later end. The unnamed leftover band under them is gone with it',
      'The "Overlaps…" note no longer sits on top of the "+ Add a task" button',
      'A task inside a block, or a routine step, is no longer ticked by the clock when your check-ins have you somewhere else doing something for the whole of it, like Walk Prince while you were at the gym. It stays open; tap it if it did happen',
      'OwnTracks Regions are now understood: add the gym as a region in OwnTracks and Bloom gets the exact moment you arrive and leave (needs the place-hook function redeployed)',
    ]
  },
  {
    date: '2026-12-07',
    summary: '"It did happen": tell Bloom a missed task was done',
    changes: [
      'The "didn\'t happen" question now has "✓ It did happen — tick it off". Tap it and the task is checked off on your timeline and Bloom drops the question. With several tasks listed, each has its own "✓ Did it"',
      'Bloom no longer asks about tasks your timeline already shows as ticked. Tasks inside a time block, routine steps and auto-complete tasks are ticked by the clock, and Bloom was wrongly counting those as missed',
    ]
  },
  {
    date: '2026-12-07',
    summary: 'Phone use, recorded without you logging anything',
    changes: [
      'iPhone does not let a web app read Screen Time, so Bloom gets it another way: your phone tells Bloom each time you open the apps you choose. Set it up once under Location & phone signals → App use (a Shortcuts automation per app), and it runs by itself after that',
      'From that Bloom knows when you were really still up, even on days you never open Bloom, so late nights are caught without you saying so',
      'The card on Today shows phone use for any day you tap: how many opens, about how long, first and last use, how much was between midnight and 5 AM, and which apps. It also says when a day is well above or below your usual',
      'Add a second automation for "Is Closed" and the minutes are exact; without it they are an estimate from the gaps between opens',
      'Needs the place-hook function redeployed once',
    ]
  },
  {
    date: '2026-12-07',
    summary: 'Tell Bloom when you really went to sleep',
    changes: [
      'Bloom only knows you were awake when something showed it (Bloom open, your phone moving, a phone signal), so a late night away from Bloom read as an early one. Now you can put it right: in the card on Today, tap "Not right?" beside last night, or tap any day in the two-week strip, and enter when you fell asleep and got up',
      'Your times replace Bloom\'s for that night everywhere: the late-night check, your usual bedtime, and the high/low read',
      'Tapping a day in the strip also shows what Bloom went on for that day and lets you give any past day your own word, not just today',
    ]
  },
  {
    date: '2026-12-07',
    summary: 'Car, bus or walking: Bloom tells them apart',
    changes: [
      'Speed says feet or wheels. A trip at walking pace reads "🚶 Walking"; anything on wheels reads "🚗 In the car" unless Bloom knows the route',
      'Open the place line, tap the ✎ on a trip and pick Bus (or Train, Bike, Walk, Car). Bloom remembers the streets that trip ran along, and from then on a trip along the same route, in either direction, reads as the bus by itself',
      'A drive that only shares the start of your bus route stays a car. Walking along the bus road stays a walk',
      'This replaces the single "what I ride" word in settings',
      'Biking is told the same two ways: by its speed range (faster than a walk, slower than a car) and by route. Mark a trip as Bike once and that route is remembered; driving it at car speed still reads as the car',
    ]
  },
  {
    date: '2026-12-07',
    summary: 'On the bus: Bloom knows when you are riding',
    changes: [
      'When your check-ins show you covering ground at vehicle speed, the place line on Today reads "🚌 On the bus · since 9:40 AM" instead of the name of the road you happen to be on',
      'The whole ride is one row in your day\'s path, however far apart the check-ins were, and it ends when you reach a place or sit still for five minutes. A finished ride of five minutes or more goes in your time log as "Bus ride"',
      'Bloom can only tell a vehicle from walking, not which vehicle. It says "bus" unless you change the word (train, car) under Settings in the card on Today',
    ]
  },
  {
    date: '2026-12-07',
    summary: 'Shifting a routine no longer throws evening tasks onto tomorrow',
    changes: [
      'A shifted task used to be sent to tomorrow if its new time landed after 10:30 PM, so moving a morning routine a few minutes could push late-evening tasks off the day. Now a task only leaves the day if it would start at midnight or later',
      'Undo after a shift brings back anything that was sent to tomorrow',
    ]
  },
  {
    date: '2026-12-07',
    summary: 'Fixed: "Failed to add commitment" when a shifted schedule overflows the day',
    changes: [
      'Shifting the schedule when the day is full sends the leftover tasks to tomorrow. Those tasks carried a "Shifted from…" note the database has no place for, so saving them failed with "Could not find the \'note\' column". They now save, and the note shows as the task\'s description',
      'Saving a task can no longer fail this way for any other extra field either',
    ]
  },
  {
    date: '2026-12-07',
    summary: 'Slide your mood along the gradient; add your own reasons',
    changes: [
      'The gradient under the clouds is now a slider. Drag it anywhere between low and high and the clouds swell toward where you are; tap a cloud and the slider jumps to it. In-between moods are saved as they are (a 4.4 stays a 4.4)',
      'After a late night, "＋ Your own" lets you write a reason that is not in the list. Bloom keeps it and offers it next time',
    ]
  },
  {
    date: '2026-12-07',
    summary: 'Bloom watches the shape of your days: sleep, mood states, missed things, a morning mantra',
    changes: [
      'Mood pickers: the words under the clouds are gone. One low-to-high gradient sits under them instead. Tap a cloud and every feeling opens at once (they say what kind of low or high it is), with a separate "Why? (optional)" button',
      'A card on Today reads the last two weeks as running high, running low, mixed, or steady, and lists what it went on (sleep, mood, feelings, how much you logged). It is a pattern-spotter built from simple rules, not a diagnosis. Your own word for a day always wins',
      'After a late night (past 1:30 AM by default) Bloom asks what kept you up and how you feel on that much sleep. Bedtime is the last sign of you awake, so it reads "at least"',
      'Skip something you scheduled, or reach work late, and Bloom asks how you feel about it: a mood, and why if you want to say. One question at a time, never twice for the same thing. Skipped MCAT is called out by name',
      'When Bloom sees you are up it offers a good-morning session: about 10 minutes, soft music, your mantra fading in a phrase at a time, a bell at the end. Change the words, length and music under Settings in that card on Today',
      'Places: a stay at a restaurant, climbing gym, cafe and so on reads as what you did there ("Climbed at…") and goes in your time log. Bloom asks if you want to name a place you stayed at ("Mom\'s place"), and you can say what kind of place it is',
      'Check-in setup now shows the last thing Bloom actually received from your phone, and has links for phone signals (waking alarm, sleep focus, charger) so bedtime and wake-up are accurate. These need the place-hook function redeployed and supabase_phone_signals.sql run once',
    ]
  },
  {
    date: '2026-12-03',
    summary: 'A run-over swallows the next block; the evening starts when you leave',
    changes: [
      'An event still going when a block starts swallows it: staining 4:40–8:25 holds After Work from 5:45, and your walk and shower nest in After Work inside it. The event keeps its own times on its label. Two blocks with the same name (a stale copy of Work) still sit side by side, flagged as overlapping',
      'After Work is a repeating block on weekdays, 5:45–10:00 PM. I\'m off work moves that block for the day instead of making a new one',
      'Left work late? The evening keeps waiting in the Off work card until you tap, instead of the walk you never got to reading as done. It starts from when you left Guggenheim (your check-in), a bus or commute task first if one is in there, and there\'s a "Starting at" time to change it',
    ]
  },
  {
    date: '2026-12-03',
    summary: 'Still at work? Your evening waits for you',
    changes: [
      'Once you are past when work should end (Work\'s planned end, or when you usually leave) and your check-ins still have you at work, the evening\'s flexible tasks come off the timeline and wait in a card: "Still at work — your evening is waiting"',
      'What never waits: work itself, class, meetings, deadlines, urgent, social plans, anything with a person on it, sleep, and anything already done',
      'Tap I\'m off work and the ones you keep checked line up back to back from that moment inside an After Work block. Unchecked: a one-off goes to Inbox tasks, a repeating one is skipped for today. Undo puts it all back. Keep my evening as planned brings everything back as it was',
      'The Work block keeps running while you are still there, instead of reading done at its planned end, so work that runs late sits inside it',
      'After Work is now an ordinary block. The routine-based version (and the Night routine group behind it) is gone',
    ]
  },
  {
    date: '2026-12-03',
    summary: 'Set when a routine starts today',
    changes: [
      'Edit routine (tap the routine\'s name on Today, e.g. AFTER WORK) now has "Starts today at". Change it and everything in the routine that day, and its block, moves along, keeping the spacing between them. Sleep keeps its own time. Undo puts it back',
    ]
  },
  {
    date: '2026-12-03',
    summary: 'Off work: one tap brings in your After Work block',
    changes: [
      'Around the time you usually leave work (worked out from your iPhone check-ins, the middle of your last 10 workdays) Today shows "🌙 Off work? Start After Work". Tap Start now and an After Work block goes on the day from that moment, with the tasks filed under After Work lined up back to back inside it. Stay late and you just tap later; nothing to re-time by hand',
      'What is in it is whatever you file under After Work in a task\'s editor (it replaces the old Night routine group). Sleep keeps its own time. Not today hides the card for the day, and Undo puts every time back',
      'Checking off a task now checks off its subtasks too. For a repeating task it ticks that day\'s steps, only the ones for that weekday. Unchecking the task leaves the subtasks as they are',
      'Questions to the ✨ assistant about what you did ("how long did the CD34 protocol take?") now read your subtasks as well as your notes',
    ]
  },
  {
    date: '2026-12-02',
    summary: 'A task added for earlier today lands checked off',
    changes: [
      'Adding a task whose time has already ended today now checks it off, the same way adding one to a past day always has. "Walked Prince 6:00–6:34" added at 6:40 is done, not overdue. It counts toward your stats and streak like a manual check',
      'A task that has started but not ended yet, or one with no time, stays open. Time blocks are never checked off this way',
      'Scheduling an Inbox task into time that has already passed checks it off too',
    ]
  },
  {
    date: '2026-12-01',
    summary: 'Inbox tasks — a home for tasks with no date',
    changes: [
      'A task whose date you clear (or that you add without one) is now an Inbox task. Before this, those tasks were kept but no screen listed them',
      'Adding a task: the first bubble at the top of the sheet is 📥 Inbox tasks, with a count. Tap it for the list, then tap a task to schedule it on the day you were adding to. It moves the task itself, it does not make a copy',
      'Thoughts has an 📥 Inbox tasks dropdown above the board. Open it to see every undated task; tap one to pick a day and time, tap Today to put it on today, or ✓ to mark it done (it lands on today, checked off)',
      'The date row in the task editor now says where a task with no date goes',
    ]
  },
  {
    date: '2026-10-05',
    summary: 'The AI assistant reads syllabi and agendas — PDF and Word files',
    changes: [
      'New 📄 Add a PDF or Word file button in the AI assistant. Attach up to 3 documents (PDF, Word .docx or plain text), with or without photos and an instruction',
      'From a syllabus it plans each dated assignment, quiz, exam and due reading, titled with the course ("BIO 210 — Quiz 1"), and adds your class meetings as one weekly repeating task that ends on the last day of classes. Holidays and lecture topics are left out',
      'From an event agenda it plans each session at its own time, with the speaker and room in the description, and adds the whole event when it spans several days',
      'Narrow it down by typing, e.g. "just the exams and due dates" or "only Day 2". As with photos, anything without a date it could find is marked ⚠ so you pick the day',
      'A PDF is read as the file itself, so tables and scanned pages work. A Word file is turned into text on your device first, keeping each table row together. Old .doc files need saving as .docx or PDF first',
    ]
  },
  {
    date: '2026-09-29',
    summary: 'The AI assistant can make repeating tasks — and birthdays repeat every year',
    changes: [
      'New Yearly repeat option, for birthdays and anniversaries, in the add sheet, the task editor and the AI assistant. The Recurring tab gets its own Yearly section and filter. A Feb 29 birthday shows on Feb 28 in other years',
      'The AI assistant can create repeating tasks ("gym every Mon & Thu at 7", "rent on the 1st of every month"), and a birthday or anniversary is always set to repeat yearly, even if the AI didn\'t say so',
      'On the review screen, Edit on a planned task now has a Repeat choice (Once / Daily / Weekly / Monthly / Yearly), with weekdays, "every N" and an end date. Each planned task shows how it repeats',
      'You can ask the assistant to make an existing task repeat ("make Mom\'s birthday repeat every year"). It turns into a series, just like using Repeat in the task editor',
      'A birthday with no date is marked ⚠ until you pick the day, so it can\'t end up repeating on today\'s date',
    ]
  },
  {
    date: '2026-09-28',
    summary: 'Photos read together — and the assistant stops guessing "today"',
    changes: [
      'Fixed: sending two related photos (say a flyer and its agenda) no longer drops everything onto the current day. The assistant now reads the photos as one set, so a date printed on one applies to the items on the other',
      'When no date can be found, the assistant used to fill in today without saying so. Now it leaves the date blank, or if it still says today, has to show where the photo or your instruction said so',
      'Any item without a real date is marked ⚠ on the review screen, and Apply waits until you set its date (tap the warning) or remove it',
    ]
  },
  {
    date: '2026-09-28',
    summary: 'Version history — roll all of Bloom back to an earlier point, like a Google Doc',
    changes: [
      'New Settings → Versions: every change you make is saved as you go and grouped into versions (a burst of edits), newest first, each listing what changed — "Added task “Dentist”", "Edited Notes", "Checked off a task"',
      'Restore any version to put the whole app back the way it was then — tasks, events, time off, labels, recurring tasks, notes, thoughts, routines, trackers, wellness and check-offs',
      'Quick "Go back to" buttons undo everything from the last 15 minutes, hour, 3 hours or day in one tap, and show how many changes that would reverse',
      'A restore is its own version, so if you restore the wrong point, restore the version just before it to undo',
      'Restores sync to your other devices like any edit, and work offline (they upload when you reconnect)',
      'History is kept on this device for 7 days; your look & theme settings are left alone',
      'Fixed behind the scenes: an edit made right after reconnecting could be overwritten by an older change still waiting to upload — new saves now wait their turn behind it',
    ]
  },
  {
    date: '2026-09-11',
    summary: 'Reminders arrive at their moment, or not at all',
    changes: [
      'Fixed: a task that ended hours ago no longer announces "finishing now — time to wrap up" the next time you open Bloom. End-of-task alerts were caught up with no limit on how late they were, so a 1:30–2:00 task could nudge you at 4:23',
      'A reminder whose moment has passed now only fires if it still means something: an end alert within ten minutes of the end, or a heads-up for something that genuinely hasn\'t started yet (still re-worded to the real gap, e.g. "in 20 min")',
      'A reminder timer that a sleeping phone parked and handed back hours later is checked before it shows, instead of firing whenever it happens to wake',
      'Checking a task off and changing your mind no longer replays a reminder you already got — Bloom remembers what it has delivered even while the task is out of the schedule',
      'Background push: a reminder that couldn\'t be sent near its time is retired instead of delivered late, and each push now expires if your phone can\'t be reached promptly, so nothing lands hours after it mattered',
    ]
  },
  {
    date: '2026-09-05',
    summary: 'The leftover Morning / Night Routine dropdowns are gone from Today',
    changes: [
      'Fixed: Today no longer shows the empty "Morning Routine" and "Night Routine" dropdown cards — they were left over from the old routines system and pointed at a Settings → Routines page that no longer exists, so there was no way to fill them in or turn them off',
      'Routines still live where they belong: file recurring tasks under a routine from the add/edit sheet, and manage them in Recurring → Routines',
      'Removed the orphaned routines editor and its storage behind the scenes; Look → Layout density no longer mentions routine cards',
    ]
  },
  {
    date: '2026-09-01',
    summary: 'Rescheduling one recurring occurrence actually moves it — plus a "this & future" option',
    changes: [
      'Fixed: opening a recurring task to reschedule no longer shows the date the series *started* — the picker now opens on the day you actually tapped, so you\'re editing the right occurrence',
      'Fixed: moving a single occurrence to a different day now removes it from the old day and lands it on the new one (before, "just this event" quietly ignored the new date and left it where it was)',
      'When you move one occurrence onto a day the task already repeats on, the regular instance for that day steps aside so you see the moved one only — no accidental duplicate',
      'New "This & all future events" choice when saving a change to a repeating task — it splits the series at that day, so a tweak going forward never rewrites the occurrences you already did in the past',
      'The Recurring tab now labels a task\'s start as "Started <date>" (was "From <date>"), so that info lives where it belongs instead of leaking into the reschedule picker',
    ]
  },
  {
    date: '2026-08-18',
    summary: 'Week tasks check off like Today, and "Move to Thoughts" replaces "Move to Inbox"',
    changes: [
      'This Week now checks tasks off exactly the way Today does: a routine, time-block or auto-complete task shows ticked once its window has passed, and tapping it always flips what you actually see — the two screens no longer disagree about what\'s done',
      'The task editor\'s ⋯ menu drops the old "Move to Inbox" (unschedule) action; "Duplicate" stays',
      'In its place: "Move to Thoughts" — pull a task off the calendar and it lands on the Thoughts board as a sticky note (Ctrl+Z brings the task back)',
    ]
  },
  {
    date: '2026-08-11',
    summary: 'Shift a whole routine earlier/later, and a cleaner Recurring tab',
    changes: [
      'In Recurring → Routines, each routine now has a start-time control: set a new start time (or nudge ±5/±15 min) and every task inside it moves together, keeping its spacing — no more hand-editing each downstream step to fit a slower or earlier morning',
      'Shifting a routine keeps each task\'s category, days and routine tag intact; editing a single task\'s time also keeps its routine tag',
      'The Recurring tab now opens on Routines first (instead of the Schedule list)',
      'Fixed the confusing schedule layout: a daily task no longer shows under every weekday — the list is grouped into "Every day", "Weekly", and "Monthly", with matching Daily / Monthly filter chips, so a monthly task only appears under Monthly',
    ]
  },
  {
    date: '2026-07-28',
    summary: 'Polished filled icon set (Material Design Icons)',
    changes: [
      'Task icons are now filled, solid Material Design Icons — a big, consistent, professional set (like Structured) instead of the thin hand-drawn lines',
      'Auto-pick and search run on the new set, so “walk” gives a filled walking figure, “dentist” a tooth, “dress” a hanger, and so on',
      'Icons you\'d already chosen keep working; the app\'s nav/menu chrome is unchanged',
    ]
  },
  {
    date: '2026-07-28',
    summary: 'Icons auto-pick intuitively — “walk” finds a walking icon',
    changes: [
      'Fixed two icons that were showing up blank (walk/run and hourglass were referenced but never drawn) — now they render',
      'Rebuilt the auto-icon guess around a direct word→icon map: typing “walk” gives a walking figure, “dentist” a tooth, “budget” a dollar, “groceries” a cart, and ~140 other everyday words map straight to a sensible icon',
    ]
  },
  {
    date: '2026-07-28',
    summary: 'Pale-yellow morning film + a cleaner minimalist icon set',
    changes: [
      'The morning routine film is now a soft pale yellow (an existing morning routine still on the old pink gets upgraded automatically)',
      'Switched back to a single minimalist line-icon set to match Structured — no more colour emoji — and added clothing & beauty icons, so searching “dress” finds one (258 icons total)',
    ]
  },
  {
    date: '2026-07-28',
    summary: 'Emoji picker, beach-peach themes, and auto-completing routines',
    changes: [
      'The Color & Icon picker now has real emoji (dress, clothes, food, animals and more) — searchable alongside the line icons — and the sheet keeps a steady height instead of shrinking when you search',
      'Themes are now a beach-peach family (Peach, Coral, Apricot, Shell, Sand, Sunset, Seafoam, Lagoon, Bloom), each with its own glimmer — a soft shimmer on the + button and the theme tiles',
      'Pick any color and it derives a matching glimmer too',
      'Routine tasks auto-check as their time passes (unless you uncheck them), and once done they collapse into “First thing in the morning” / “Last of the evening” — tap to expand and undo one',
    ]
  },
  {
    date: '2026-07-28',
    summary: 'Recurring tasks send reminders now',
    changes: [
      'Timed recurring tasks fire notifications just like commitments and events — using your reminder lead times from Settings',
      'Each day\'s instance reminds independently, and a task you\'ve already checked off that day is skipped',
    ]
  },
  {
    date: '2026-07-28',
    summary: '178 new icons + smarter icon auto-pick',
    changes: [
      'Added 178 new line icons in the Structured style — food & drink, sport, health, nature & weather, travel, home, tech, money, hobbies, animals, symbols and time (240 total now)',
      'The auto-icon guess is smarter: richer keywords, common abbreviations (appt, mtg, dr, meds…), and a bias toward the most on-the-nose match',
    ]
  },
  {
    date: '2026-07-28',
    summary: 'Routine film fixes + saved colors + the "now" marker stays put',
    changes: [
      'Consecutive tasks in the same routine now share one continuous color film — the wash runs right through the gap between them instead of breaking into separate boxes',
      'Recurring tasks keep the icon and color you pick — they were being dropped on save before',
      'The "now" indicator no longer jumps onto an unfinished morning task at night: a task only counts as happening now while now is actually inside its time window',
      'Color & Icon picker: save custom colors to reuse, delete saved ones, and a Bloom-default swatch that matches your current theme',
    ]
  },
  {
    date: '2026-07-28',
    summary: 'Routine groups, a Bloom theme family, and one-color theming',
    changes: [
      'New routine groups: file recurring tasks under Morning / Night (or your own) routines — set from the same add/edit sheet, in its Repeat section',
      'Tasks in a routine get a soft color film behind them on the timeline (pink morning, blue night by default — every routine\'s color is yours to change)',
      'Recurring tab has a new Routines sub-tab that groups tasks by routine; add new routine groups, rename them, recolor their film, or delete them (deleting keeps the tasks, just un-grouped)',
      'Themes are now a Bloom family — Bloom, Blush, Lilac, Meadow, Sky, Apricot and the rest — plus a Custom color that derives every surface from one color you pick',
      'Settings no longer has a Routines section (routines live in the Recurring tab now), and opens on Look',
      'Icons are only auto-suggested when the title clearly implies one — no more confidently-wrong guesses on vague tasks',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Tap a recurring task to edit it like any other; whole spine blends colors',
    changes: [
      'Tapping a recurring task on the timeline now opens the exact same full editor as a normal task — pre-filled with its time, duration, category, note and repeat rule — instead of the stripped-down Manage sheet (that\'s still on the ⋯ button for per-day skip / reschedule)',
      'Calendar\'s recurring rows got an edit (✎) button that opens the same editor',
      'Every connector on the timeline — not just the dashed gaps — now blends from one task\'s color into the next, so the whole spine flows through your day\'s colors',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Connector line blends between task colors',
    changes: [
      'The dashed line in a gap now fades from the last task\'s color at the top into the next task\'s color at the bottom — so the spine visibly bridges the two',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Turn an existing task into a recurring one',
    changes: [
      'Editing any task now shows the Repeat section — pick Daily / Weekly / Monthly (with every-N interval, weekdays and an end date) to convert a one-off into a series right from the edit sheet',
      'When you convert, the original single task is removed so it isn\'t duplicated next to the new recurring one',
      'Works from Today, Calendar and the Inbox edit sheets',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Settings feels native + editing a recurring task uses the real add sheet',
    changes: [
      'Settings no longer closes from a lone ✕ up top — it now has a themed bottom selection bar (Look / Routines / Reminders / Categories / Notes / Edits) with a big "Done" button, matching the rest of the app',
      'The active section name shows in the Settings header so you always know where you are',
      'Editing a recurring task now opens the same add sheet as everywhere else, pre-filled with its time, duration, category, note, and full repeat rule (frequency, every-N interval, weekdays, end date) — no more stripped-down editor',
      'You can delete a recurring task from that same sheet via its ⋯ menu',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'The "now" line lands inside the task you\'re in',
    changes: [
      'When a task is in progress, the current-time dot now sits inside that task\'s pill at the right point — instead of floating in the gap after it',
      'Day progress reads off the vertical spine: the pill fills like a gradient as time passes, with the current time on its right; the old full-width line is gone',
      'When nothing is running, a small dot + time still marks now in the gap',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Pills scale with duration + one add sheet for recurring tasks',
    changes: [
      'Timeline pills now grow with a task\'s duration — a 30-min task is clearly shorter than a 1-hour one (they were all clamped to the same size before)',
      'Recurring tasks can carry a duration too, so their pills scale as well',
      'The Recurring tab\'s “New Task” now opens the exact same add sheet as the rest of the app, straight into its Repeat section — so adding is identical from Today, Week, Calendar or the Recurring page',
      'Daily and monthly recurring tasks no longer hide under the weekday filter, and show a DAILY / MONTHLY chip',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Prettier day-progress bar; bigger pills; keep the done-fade',
    changes: [
      'Redesigned the day-progress bar: a taller rounded track, a soft green gradient fill, a "% through today" label, and a ringed handle that rides along the day',
      'Timeline pills are bigger with larger icons, and auto-suggest an icon from the title so a pill almost never shows a bare letter',
      'Completed tasks still fade out (kept as-is by request)',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'The + button follows your theme color',
    changes: [
      'The Today + button now uses your chosen accent theme (Settings → Look → App Icon) instead of a fixed dark, so it changes with your mood',
      'Its "+" auto-switches to dark or light so it stays readable on any accent',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Check subtasks off right on the Today timeline',
    changes: [
      'Tap a task\'s ☑ 1/1 pill to expand its subtasks and check them off in place — no need to open the task',
      'Ticking the last one auto-completes the parent, same as in the editor; all synced to the cloud',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Timeline detail polish to match Structured',
    changes: [
      'The progress fill now lives only on the Today timeline pill (and the task sheet), not as bars on the Week and Calendar rows',
      'The pill fill adapts to the task color — a light overlay on dark colors, a dark overlay on light ones — so it always reads',
      'Timeline times match Structured: "7:50 – 8:11 AM (21 min)" with the meridiem shown once, and a ↻ icon marks recurring tasks',
      'Subtask counts show as a ☑ 1/1 pill; the done-check and pill icons stay legible on any task color',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Smarter icon suggestions + readable icons on any color',
    changes: [
      'The auto-suggested task icon is much better: far richer keywords, plural/verb-aware matching (e.g. "budgeting"→money, "meetings"→calendar), and new bus, car and wifi glyphs',
      'Icons and header text now pick dark-on-light or light-on-dark automatically, so they stay legible whatever task color you choose — across the timeline, the task sheet, Focus mode, the calendar bands and the icon picker',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Progress highlight tracks both subtasks done and time elapsed',
    changes: [
      'A task now highlights by how far along it is — the fill reflects the share of its subtasks that are checked off as well as time elapsed, whichever is further',
      'Subtask progress shows any time (not only while the event is happening), across the Today timeline, Week rows, Calendar day detail, and the task editor',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Progress shade on Week & Calendar + consistent Add button',
    changes: [
      'The "happening now" elapsed shade now also fills the Week rows and the Calendar day detail, with an "Xm left" label — matching the Today timeline',
      'The + button on Today now opens the same add sheet as the Calendar\'s: the date is pre-filled to the day you\'re on but is editable, instead of being locked',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Live "happening now" progress shade + Focus Now timer',
    changes: [
      'A task that\'s happening right now fills up: the timeline pill shades from the bottom as it elapses, and its editor shows "Xm remaining" with a matching shade on the icon',
      'Focus Now — a full-screen focus timer with a draining ring and live countdown, launchable from the current task on Today or from its editor',
      'From Focus you can mark the task done or exit back',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Full repeat rules (daily/weekly/monthly + every-N) & streak summary',
    changes: [
      'Repeat now offers Once, Daily, Weekly and Monthly — with an “every N days/weeks/months” interval stepper',
      'Weekly repeats keep the weekday picker; Monthly repeats on the start date’s day each month',
      'Add an optional end date to any repeat, or leave it to repeat indefinitely',
      'Today, Week and Calendar honor all of these when placing recurring instances',
      'Settings → Look adds Summary Display: the week strip shows category dots, or a streak flame on days you fully completed',
      'Repeat rules ride in a synced side-store, so no database changes are needed',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Task menu (Duplicate / Move to Inbox / Delete) + more Look options',
    changes: [
      'Editing a task now has a ⋯ menu in the top corner: Duplicate it, Move to Inbox (unschedule — strips its date/time so it returns to Commitments), or Delete',
      'Available wherever you open a task’s editor — Today, the Calendar, and Commitments',
      'Settings → Look adds a Layout control: Full, Simplified (hides routine cards) or Minimal (also hides the free-time gaps on the timeline)',
      'Settings → Look adds an In-App Sound toggle to silence Bloom’s reminder chimes and sound previews',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'Customization — reading font + accent themes (Settings → Look)',
    changes: [
      'New Look tab in Settings: choose a font and an accent theme, Structured-style',
      'Font: switch the whole app to OpenDyslexic (a dyslexia-friendly typeface) or back to the System font',
      'App Icon themes: Bloom, Day, Night, Nature, Classic, Pride, Trans, Ocean and Amber — each recolors Bloom\'s accent everywhere at once',
      'Your choices are remembered on the device and applied before the app paints, so there\'s no flash of the old look on load',
    ]
  },
  {
    date: '2026-07-27',
    summary: 'One unified scheduling system across Today, Week & Calendar',
    changes: [
      'Today, Week and the Calendar month view now read the exact same schedule — a day\'s items are its commitments plus its active recurring instances — so the three screens can no longer disagree',
      'Recurring tasks finally show on the Calendar month view (and in each day\'s detail), matching what Today and Week already showed',
      'Add a recurring task from anywhere: the add sheet on Today, Week and Calendar has a new Repeat option (pick the weekdays) that creates a recurring task instead of a one-off',
      'Recurring tasks are still fully viewable and editable in the Recurring tab',
      'Skip or delete a single recurring occurrence from Today, Week or Calendar and it hides on all three — skips are now stored in one cloud-synced place instead of per-device, per-view lists',
      'Manage a recurring item on Today to either skip just that day or delete the whole series',
    ]
  },
  {
    date: '2026-07-22',
    summary: 'Per-row cloud storage, custom categories, tab cleanup',
    changes: [
      'Fixed the recurring "deleted item comes back after refresh" bug at the root — every collection (commitments, vacations, recurring tasks, done-state, log) now lives in its own database table with one row per item, so deletes/edits are atomic and can no longer be clobbered by a competing save from another tab or device',
      'Automatic one-time migration moves existing data into the new tables; nothing lost, no manual data entry',
      'Custom categories — add / rename / recolor / delete your own task categories in Settings → Categories; used everywhere you pick a category (commitments + recurring tasks)',
      'Removed the Log and Info tabs; Notes moved into Settings',
      'Reloading now returns you to the tab you were on instead of jumping to Today',
    ]
  },
  {
    date: '2026-04-09',
    summary: 'UX overhaul — Today timeline, Log analytics, nav restructure',
    changes: [
      'Today: live timeline with "you are here" marker at current time, tasks sorted overdue → now → upcoming → done',
      'Today: current active task highlighted green, overdue float to top with red border',
      'Today: location badge extracted from task text (e.g. Youngchild 316), day progress bar',
      'Log: analytics dashboard — streak, avg/day, best day, category breakdown bars, 35-day heatmap',
      'Log: day-of-week completions chart, tag filter on history view',
      'Log + Notes merged into one tab with Stats / History / Notes sub-views',
      'Nav: 11 tabs → 7 tabs — Routines/Scheduler/Recurring/Edits moved to Settings drawer',
      'Settings drawer: slide-in panel (⚙️) with Recurring Tasks, Scheduler, Edits sections',
    ]
  },
  {
    date: '2026-04-09',
    summary: 'Recurring Tasks manager + date-scoped toggle state',
    changes: [
      'New Recurring tab — view, add, edit, delete recurring tasks per day of week',
      'Separate panels for Week Panel tasks (brief summaries) and Today Schedule items (hourly)',
      'Changes save to cloud immediately; Reset to defaults button to restore originals',
      'Task done-state now scoped by date (2026-04-09_thu-lab) — no more cross-week bleed',
      'WEEK_PLAN is now dynamic (today → today+6) — week view never goes blank again',
      'getDailyTodos now accepts live override from DB instead of only reading schedule.js',
    ]
  },
  {
    date: '2026-03-30',
    summary: 'Initial hub created (HTML file)',
    changes: [
      'Built morning, night, weekly, monthly, calendar tabs',
      'Added Coral Reef BIOL 505 deadlines to calendar',
      'Added Capstone BIOL 651 week-by-week schedule',
      'Added today checklist with localStorage persistence',
    ]
  },
  {
    date: '2026-03-31',
    summary: 'Major HTML restructure + new features',
    changes: [
      'Added This Week tab with carry-forward logic',
      'Added auto-log on task completion',
      'Fixed calendar to scroll on mobile',
      'Added Notes tab, Edits tab, Info tab, Study tab',
      'Added Export/Import state buttons',
      'Fixed duplicate function definitions that broke the app',
      'Added self-instruction comment block',
      'Added Sheppard chapter labels to all readings',
    ]
  },
  {
    date: '2026-03-31',
    summary: 'Migrated to React + Vite app with Supabase',
    changes: [
      'Full rebuild as proper React app — no more single HTML file',
      'Data separated into schedule.js and flashcards.js — Claude only edits these files for updates',
      'Supabase integration for persistent cloud storage — progress never disappears',
      'Falls back to localStorage automatically if Supabase not configured',
      'Smart Scheduler tab — type a task + duration, app finds best open windows',
      'Flashcard modal — full flip-card experience with learned/unlearned tracking',
      'Study progress persists in cloud — last studied date + learned count per set',
      'GitHub Actions auto-deploy — every push to main deploys to GitHub Pages',
      'Today tab auto-detects date — no more hardcoded dates',
      'This Week auto-highlights current day based on real date',
      'Carry-forward only applies to carry:true tasks, only to next day',
      '35 coral reef ID flashcards added to BIOL 505 Week 1',
    ]
  },
]

export default function Edits() {
  return (
    <div>
      <div className="page-title">Edits Log</div>
      <div className="page-sub">Every change Claude makes is documented here</div>

      {[...EDIT_LOG].reverse().map((entry, i) => (
        <div key={i} className="edit-entry">
          <div className="edit-header">
            <span className="serif" style={{ fontSize:16, color:'var(--green-light)', fontWeight:600 }}>{entry.summary}</span>
            <span style={{ fontSize:11, color:'var(--green-mid)', letterSpacing:1 }}>{entry.date}</span>
          </div>
          <div style={{ padding:'10px 18px 14px' }}>
            {entry.changes.map((c, j) => (
              <div key={j} className="edit-change">
                <span style={{ color:'#52B788', flexShrink:0 }}>✓</span>
                <span>{c}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
