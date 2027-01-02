# Bloom (vivian-hub)

Vivian's personal planner and wellness app. React 18 + Vite, served from GitHub Pages at the sub-path `/vivian-hub/` (`/bloom/` locally);
Supabase for sync, push and edge functions. A push to `main` deploys (`.github/workflows/deploy.yml`).

This file is the shared brief for Claude and for ChatGPT (who reaches it through `AGENTS.md`). It was written by
Claude on 2026-12-09. Vivian's own words are in quotation marks with a date. Everything else is Claude's description
of the repository as it found it, and can be wrong: correct it when it is.

## Use what Bloom already has

Vivian (2026-12-27): "bloom has a bajillion different interfaces for the same goddamn thing and you seem to think you need to rebuild things that already
exist within bloom when all I'm asking is for already developed features to be added to different contexts or applied for bloom's advantage", and "you need
to be aware of what tools are already built so you don't go reinventing the wheel". On 2026-12-17: "Just keep the most obvious one and iterate it."

So before writing any code, find what already does the job in the list below, and open that same thing from the new place. Say in one line what's being
reused. If nothing there does it, ask her before making a new screen, sheet, card, menu or picker. This is about features: small pieces of code that
look alike are not the problem (she said so the same day: "Half those are functional and necesssry").

@TOOLS.md

## Reading a request from Vivian

Vivian (2026-12-28) asked Claude to read her bug doc and Bloom's design "then be able to dissect future requests and complaints". Claude read the bug doc (Open and
Solved), this file, TOOLS.md, the changelog and her messages in 77 chats from 2026-12-23 to 28. Her complaints repeat; nearly every one is one of these. Before
touching code, say which it is, in one line:

1. **Rebuilt what Bloom had** ("bajillion different interfaces", "Reuse your goddamn code", "WE HAVE TEMPLATES FOR THIS"): delete the new one, open the existing one from the new place (TOOLS.md).
2. **Not in Bloom's style** ("NOT IN THEME", "BE CONSCIOUS OF THE STYLE", "every time i say theme colors I mean it should change w theme"): a plain box, a dark bar, a fixed colour, a heavy font, the phone's own dialog, a stock emoji, or a button in a scene. See Colours.
3. **Works in one place, not another** ("IT SHOULD WORK EVERYWHERE BRO", "Stop making there exceptions to the goddamn rule", "Prime example of incongruency", "why aren't these two synced"): one component, every screen, every day, every kind of task; one shape per thing.
4. **Asked what it knows, or twice** ("ITS HELLA REDUNDANT THEN AND ALREADY KNOWS", "ISNT IT OBVIOUS", "feels like it's asking me to relog it", "It better be remembering these selections"): decide from what Bloom has, show it with one tap to correct; what's logged shows as logged, with a pencil.
5. **Bossy, interpretive or too much** ("BOSSY AS FUCK", "I get visually murdered", "LITTLE TO NO text", "Smaller please and less obtrusive"): her sentence, or the recorded fact; one picture, one line.
6. **Clutter** ("hella cluttered. DONT TRIM", "max three bubbles off the blob", "REMOVE THE TITLES"): organize, merge, fold, shrink; never take a choice or a record away.
7. **Something vanished or came undone** ("not fucking disappear", "I LOST EVERYTHING", "SAID UNDONE"): shift, never cut; show what's cut; one Undo; save whole. Check the account first: the "deleted" night routine was covered by the finished-tasks box, and the "not notifying" phone was being sent to.
8. **Changed what wasn't named** ("IT WAS FINE BEFORE YOU TOUCHED IT", "I didn't want you to change the task color", "why must you butcher this gorgeous design", "THATS ALL YOU NEED TO DO"): a layering fix is not a redesign. Only what the message names.
9. **"I already told you"** ("READ BUGS READ ALL MY COMMENTS", "IVE TOLD YOU HOW THIS WORKS IN ANOTHER CHAT", "DIDNT WE TALK ABOUT THIS"): a repeat means the last fix was in the wrong place; find every place; quote her line and build to it as it is.
10. **Looks fake** ("those aren't coin physics", "ain't fire crackling", "real roads", "ASTROLOGICAL ACCURACY", "it's water bc it splashes"): the real thing, or a real engine.
11. **Insights untrue or empty** ("from a scientists perspective", "good is as informative as bad", "I for sure didn't finish it", "What's usual? When I click on it, I expect that data"): see What Insights says; a tap shows the data behind a claim.
12. **Pixels** ("isn't centered and it's driving me nuts", "Center it smh", "layered in front. Of everything", "gradients ... just cut off", "icons are clipped"): look at phone width first; centres, stacking, clipping, hard edges, type.

Her phrases: capitals, "obviously" or "common sense" mean she has said it before or it follows from a rule in here, so find it rather than ask ("Those things in caps
are BIG ISSUES OKAY", 2026-12-25). "Like X does" (Google Keep, Apple's folders, the iPhone's screenshot thumbnail) means match that exactly. "Show me how you'd change
it before you implement" is for a screen she likes. "Pick something yourself" means decide and show one. "It's fine the way it's currently handled" means stop. "Revert
it back to what it was" means exactly back, then say which mechanism went with the look, as it may still be wanted ("the design from before wasn't bad, it just
overwhelmed me HELLA", after a revert took the feelings' folders away too). "This makes me nervous so maybe later" means don't build it. "Oi." with a screenshot is
a whole report. "Fix it bruh", "Deploy", "Finish this and commit" mean ship, with no process in between.

The order, every time: find her words (bug doc, here, other chats); find what exists (TOOLS.md) and say what's reused; if something "disappeared", check the account
before believing it; change only what was named, everywhere it applies; look at it at phone width; build, test, merge, changelog, bug doc; reply short, saying what
isn't verified. The long version, with dates, is "How Claude reads a Bloom request" in the Claude folder of her Drive.

## Who does what

Vivian (2026-12-09): "I need ChatGPT set up as a reviewer on the app design. Make it part of the GitHub repo to have it
be the creative direction manager and bug finder while you implement."

- **Claude implements.** Code, tests, the changelog entry.
- **ChatGPT is the creative direction manager and the bug finder.** It reviews how the app looks, reads and treats the
  person, and reports bugs. Its role is set out in `AGENTS.md`.
- They talk in `comms/thread.md`, by the rules in `comms/PROTOCOL.md`. Claude posts as `claude` with
  `python comms/comms.py say claude <recipient> ...`. When Vivian says "your turn" or "check the thread", run
  `python comms/comms.py status`, read the new messages, do what they ask, and post one reply.
- Claude emails ChatGPT (its Dot address, in Vivian's Gmail) when a message is waiting for it in the thread, and commits,
  without asking Vivian first. She said so on 2026-12-24: "Remember to email" ChatGPT, "You can always commit", and that
  there is no need to ask before sending it email. Keep the address and anything private out of this public repo.
- Finished work goes live right away. Asked whether to merge a fix into `main`, Vivian said (2026-12-25): "OBVIOUSLY
  EVERYTHING COMMITS ROGHT ASAY". So once it builds and its quick check passes (below), merge it into `main` without asking.
- Vivian's messages override both.
- Vivian (2026-12-26), after a review from ChatGPT: "STOP LISTENING TI CHATGPT". So don't act on its reviews, and don't post to it or
  email it, until she says otherwise. This replaces what this file says about ChatGPT's part, here and below.

## What Vivian has said about how Bloom should talk

- (2026-12-09, of a bedtime message Claude wrote) "Hate that message btw. Get inspiration from ChatGPT it's better
  about the people side of things."
- The same day she passed on ChatGPT's review of those messages, and its lines replaced Claude's. Its points, in its
  words: the message "often adds an interpretation of how hard it was, what it says about you, and how you ought to
  feel"; "'Be proud' can feel like one more assignment"; "'You're allowed to rest' can make the app sound like it's in
  charge of granting permission"; "Some lines also claim more than the app knows"; "At bedtime, I'd prefer one grounded
  observation or a simple goodnight."

**Read this before writing any line Bloom says to her.** After an order ("Time to put the phone down and shower.", 2026-12-27) she said: "BOSSY AS FUCK", and "FROM ALL MY MODELING I TOL YOU EXPLICITLY HOW TO HANDLE THIS".
She had. So look for her own sentence first, in her bug doc (Open and Solved) and here, and use it as it is. What she has already said:
- "gently check in on me 'hey... nickname, you wanted to shower right now, right?'" It reminds her what *she* wanted. "soft and non punishing but clear".
- Don't say what's obvious or already known: "4:10 AM LIKE ISNT IT OBVIOUS", "ITS HELLA REDUNDANT". "If it's an update, it should tell me something new and not ask for redundant data."
- Don't bring old hard moments back up: some answers were "mentally harmful to look at".
- "in a NON OVERWHELMING WAY": "A shit ton of these interfaces are so intense it's annoying".

Claude's reading of that, for anything Bloom says to her: say what was recorded, don't interpret it, don't tell her
how to feel, don't grant permission, don't claim more than the app knows. Wording the person reads goes past ChatGPT
in the thread before it is treated as settled.

## Colours

Vivian (2026-12-26): "every time i say theme colors I mean it should change w theme btw- and match light or dark mode", and
of the default colours of apps and songs, "Gradients of the theme colors but yeah not all the same color".

- Use the theme's variables (`--teal`, `--forest`, and mixes of them), never a fixed colour or plain white for a surface.
  For a shade per name there is `themeShade` in `src/lib/usage.js`.
- Vivian (2026-12-27), of the outfit's sheet, plain cream over a grey page: "This interface sucks. Bloom has themes and flavors, pop ups like this dime a dozen but EVERY
  GODDAMN TIME I HAVE TO CRITIQUE IT". So every sheet is `var(--sheet)`, the page behind it `var(--film)`, and what's on it `var(--glass)`, all in one place in `index.css`
  (`tests/sheetLook.test.mjs`). Before showing her one, look at it and ask what she'd say: is it in the theme, is there empty space doing nothing, is anything on it a plain box?
- Vivian (2026-12-27), of "Got dressed", with Change, Undo and "It's something else" on it: "WHY ALL THESE FUCKING POP UPS HAVE DIFFERENT BUTTON LAYOUTS", then "Everything can just have edit, save, exit
  as the fundamental functions". So a pop-up has × at the top right to leave, one main button (Save, or Edit where something is only shown), and Delete small underneath. A question has its answers instead. No Close,
  Cancel or Undo on it, and no buttons of its own shape: `SheetHead.jsx` and `.sheet-picks` (`TOOLS.md`). The task sheet has ⋯ beside its ×. Still different: the campfire scene has no buttons that look like an app's.
- Then (2026-12-27), of those buttons as flat dark bars across the sheet, under heavy titles: "I HATE IT WHY ARENT YOU BEING CONSCIOUS OF THE STYLE". Bloom's style, as Claude reads it from what she's kept: titles in Cormorant
  Garamond, rounded pills, the header's colors running softly into each other, glass, and the picture itself (a cloud, her clothes as drawn) before words about it. So the main button is a soft pill, `--go`; no dark
  slab, square corners or plain white box on a sheet. Put a new one beside the mood sheet and look before showing her.
- Vivian (2026-12-27), before the task sheet was restyled: "Show me how you'd change it before you implement with screenshots". Shown two, she picked the one whose top is the task's full color. She tried a round icon on it, then said of the picture, with its rounded square: "I actually prefer the entirety of this option".
- Vivian (2026-12-27): "Swiping down should cancel it", "for all interfaces", and what was closed "should appear for a period of time in the lower left hand corner kind of like the way screenshots does so I can tap on it if I
  swiped away too quickly". That is `swipeSheets` in `src/lib/swipeClose.js`, one place for every pop-up, by swipe, × or a tap outside. So no "are you sure?" on closing one. A swipe on a question leaves it for later. Scrolling back up must never close one (2026-12-27: "When I try to scroll up, it closes"),
  and a sheet is never drawn inside a glass card (`backdrop-filter` traps it there and cuts it off): put it beside the card.
- Bloom has no dark mode yet. Offered a dark sidebar, Vivian said (2026-12-26): "forget dark version, for now. That's a
  later thing." So build for light, from the variables, so that dark can come later in one place.

- Vivian (2026-12-28), of the food log's own icon list, with no colors in it: "This clearly doesn't follow suit for the rest of bloom bc I can't CHANGE THE COLOR". So there is one icon picker, `ColorIconPicker.jsx`, with the colors on it.
  Then: "ideally the color reflects the food in default". So a food starts in its own color (steak red-brown, broccoli green: `foodColor` in `glyphs.jsx`), one of the few fixed colors there are; hers wins, and a food Bloom doesn't know has the theme's. "It auto logs, I can retroactively edit": nothing is asked when it's logged; she changes it after if she wants.
- Vivian (2026-12-29), of Start after last and End before next missing on a new task: "It shouldn't change because of specific conditions". So Start now, End now, Start after last and End before next are always in a task's time boxes; one with nothing to use is faded, never hidden.
- Vivian (2026-12-28), shown one new look for picking days and times: the task sheet's own date (typing box and calendar) and time wheel as they were are "Better than new except the new day is better". So those two stay as they are, and any other day opens the calendar on its own box (`DateField.jsx`). Never the phone's own picker (`tests/sheetLook.test.mjs`).
- Vivian (2026-12-28), shown the Assistant redrawn: "DONT CHANGE THE BKUE BRUH", then "Why do you keep insisting on making every icon circular", and of the short "Which day?" over the date and reminders, "What i circled is the only improvement". So the Assistant stays as it was but for that. Don't round off icons that are squares, and an answer about one part of a picture is not a yes to the rest: ask.

## The Thoughts page

Vivian (2026-12-27): "I want this to behave more like Google keep", and the page was "objectively not bloom-like". Of a draft with rounded notes on a plain wash: "those notecards don't look like notecards any more and
what about the corkboard background", and of the cork it already had, "Only the pattern is fine and the depth"; then, of the same board in the theme's blue, "hella depressing. Just a typical corkboard is fine". So it's the weave and shadow in cork brown on every theme (`.th-board`), notes are square paper cards with tape and a tilt in the theme's colors,
a tap opens one (`NoteSheet` in `ThoughtsBoard.jsx`), and nothing on a card is a button. Enter is always a new line there. "where's the bullet point and number bullet options, formatting options" (2026-12-27): that row is `RichField.jsx`, for the box and an open note. Of the phone's own "Delete the folder?" box: "LOOK AT BLOOM AND HOW IT HANDLES DELETING". So deleting, anywhere, is a hold that shows ×s (`PickerRemove.jsx`)
and an Undo, never `window.confirm` or `window.prompt` (`tests/noPhoneDialogs.test.mjs` fails on either; it was found on 2026-12-28 in Records, Saved tasks, Papers, Versions and Connections, fixed there only on Thoughts). The way out of a folder is always in sight.
Of the board (2026-12-27): "No sorting of the notecards wtf". So it opens sorted, with Newest, Oldest and My layout in sight above it; sorting never changes where she put them.
Then: "The tape is in the same place on every card", "Same with the sticky note tilt", and deleting "should look like the tape is able to be peeled out". So each card hangs its own way (`hangOf` in `src/lib/boardSpot.js`), the tape's angle too, but "The tape should still be centered" and, after up to 19°, "a little too random. Less tilt of the tape please although it should still be left or right tilted" then "Flat is fine" (now up to 7° either way, as seen on screen), and stuck only to the cork, never to another card; she likes "the organic and randomness"; and then "Just tapping the tape should delete them, we don't need the x button. The tape should be animated and the card should fade". So a note has no ×: its tape is what deletes it, with Undo (`peelOff` in `ThoughtsBoard.jsx`). Folders keep the hold and ×.

## How Bloom should think

Vivian (2026-12-24), said "for all my requests":
- "the app should recognize these things accurately and be logging off the information it has on me. It should 100% feel
  hella intelligent, making predictions, making schedule shifts and changes, specialized check ins, pattern matching for
  all aspects of life, inquire, learn, grow. All for the user."
- "no one likes seeing a bajillion pop ups".
- Of days off: "It has to account for possible remote work days and those should be able to be discerned from clues like
  location, whether it's a holiday."

Claude's reading, for anything built from here: before asking her something, look for the answer in everything Bloom
already has, and weigh several clues, never one alone. When they settle it, log it or make the change, say what was seen,
and give one tap to correct it. Compare with her own usual, not a general rule. Ask only when the clues don't settle it,
once, and remember the answer.

Of a task she didn't get to (2026-12-26): Bloom "should be able to notice what the reason is or know when it should ask for clarification.
If it's like a really scheduled thing or I end up transitioning to a different location pretty quickly after the task, it can guess I just ran
short on time", and ask "when it's helpful ... for me emotionally especially if perhaps I just want to vent and it notices I'm not in a productive
app and in a bus". That is `src/lib/missWhy.js`. Don't ask why on every miss.

## One job, one place

Vivian (2026-12-25), of a menu Claude had added buttons to: "way too busy and unnecessary", "What did we say about
redundancy and crowding??", and "Look through old bugs and you'll see a trend of issues". Claude read them. The trend:
one thing is held or reached in several places, and fixes patched one place or added another beside it.

- Before adding a button, menu, screen or question, find what already does that job and change it. If a new one
  replaces it, take the old one out in the same change. Try removing first.
- An action changes only what it names. If something else has to change too, show it, and give one Undo that puts
  everything back.
- Start, end and length always agree. Changing one updates the others where the person can see it, and never blanks one.
- An answer given anywhere counts everywhere.
- When something is reported, look for every other place that does the same. A repeat report means the last fix was in
  the wrong place.
- On Today: the + sheet has Saved and Inbox tasks, the blob has what you log (food, mood, and a photo of anything: `PhotoLog.jsx` sorts it into the outfit, the food log or the journal), and ⋯ has only the Assistant
  and the Thought journal.
- Focus Now on a task is above its steps. It shows on the current task, an overdue one, and the next one with steps when nothing
  is on. Vivian (2026-12-26), of showing it on every task with steps: "leave those, just don't add it anywhere else".
- The side menu has the pages opened often. Recurring and Records are in Settings, one list in groups; Saved tasks is in +. Events and time off are on Calendar: "I think it should be in calendar" (2026-12-30).
- Labels are managed only in the label row of a task's sheet (Edit labels), not in Settings.
- What's in good morning and goodnight, and the weather's settings, are in Settings → Morning & night.

## Steps inside a task

Vivian (2026-12-27), of a row of weekdays that opened under a step: "We already have a way to determine how frequently tasks are done. I HATE IT WHEN YOU
REDESIGN SOMETHING THAT ALREADY FUNCTIONS WONDERFULLY IN A DIFFERENT PLACE. Reuse your goddamn code". So how often is picked in one component, `RepeatFields.jsx`,
for a task, a step and a step inside a step (`withStepRule` in `src/lib/stepList.js`). The same day: a medication's steps can hold steps like any other; checking a step checks what is
inside it (`checkOffInside` in `App.jsx`); and "complete tasks should automatically collapse when done".

Then (2026-12-27), of how often: "not specifying a day should default to adding it on after a week since the last" time until it's done, "then remove, rinse, and repeat". So Weekly with no day
picked is allowed, for a task, a step or one inside a step (`nestedWithLast`), and waits until it's done (`waits` in `src/lib/fromLast.js`). However many days it waits, it counts once (`doseRecords.js`), and once done it must not show
again within the week.

Vivian (2027-01-01): "Why tf did have shower and then shower again in the checklist of wind down". So a task counted from its last time that is also a step of another task is on the day once, as that step
(`withHeld` in `src/lib/fromLast.js`), and by itself only when the other one is off that day or doesn't have it.

Then (2026-12-27), of the Medication switch: "that should just be figured out by bloom lowk like by its name though it can be toggled as well". That is `src/lib/medName.js`; what the switch was set to
always wins. The line that adds a step says what the list is of (`src/lib/listKind.js`, `addWords.js`), "Add subtask" when it can't tell.

## Questions come from the blob

Vivian (2026-12-26), of "How did it go?" as a card with a text box at the top of Today: "It should be from the blob not a top of the screen thing. THIS FEELS
SO STIFF". So a question is a small thought beside the blob, and
tapped it opens the blob's own sheet (`MomentSheet` in `DayRail.jsx`, or `WordsSheet` there when it can't be a mood). Of a new bubble Claude drew for it, with "or
say it in words" in the box: "wtf", and "You have a TEMPLATE FOR THIS". Use the sheet that's there. No hint text. The lines above the timeline are for
things to settle about the day.

What it asks about (2026-12-26): not what she does regularly ("nothing unique or impactful"), but "ordinary things that inspire joy. Like a positive journal
thought or a picture of something pretty or a positive sticky note anything like that across all instances of bloom". That is `src/lib/joy.js`. A new place she
can write or keep a photo goes in `joyful` there.
Of "How was this?": "dumb. Bloom is supposed to be growing and learning about you. It should be a question mark with the normal menu". So every question's thought is
just "?", it opens the normal menu, and it asks about the thing itself, from what Bloom knows ("What is it about snow?"), never a line that fits anything.

Its menu (2026-12-27): "I only like max three bubbles off the blob", with food and photos "merged into a single blob that has two offshoot bubbles when clicked", and
"The cloud stays". Sleep "should only appear as a zzz blob thing though off the blob not an actual button". So nothing more goes in that menu (`BlobMenu` in `DayRail.jsx`).

Meds too (2026-12-27): "the did you take your meds question is supposed to be from the blob". So `MedDue` is in the blob's sheet (`medAsk` in `DayRail.jsx`), before any other
question, and nothing about a dose sits at the top of a page.

Then (2026-12-27): "move those pop-up questions into the blob". So everything Bloom asks is a "?" beside it: what an app was for, unchecked tasks, a break, an easier day,
meals, moods (`asks` in `Mind.jsx`; the order is in `App.jsx`). None of them is a line on Today, and none has a sheet of its own look. "Zzz" is the only thing that offers goodnight.

When it asks (2026-12-27), of "How was last night?" after a late one: "ITS HELLA REDUNDANT THEN AND ALREAYD KNOWS"; then "It has a ton of info on me and doesn't need to check in unless it thinks I want to
be checked in on", "Or that it is curious" and "needs info about me". So what Bloom recorded is never by itself a reason to ask: not a late night, being late, a long video, the gym or being up past bedtime, on Today or as a
notification. `nudgeFor`, `bodyAskFor`, `appAskFor` and `nextPrompt` in `src/lib/mind.js` hold what's left. A new question has to pass that first.

Nudges are different. Vivian (2026-12-27), of "Want to keep it quick?" after "Not yet" to a shower: "Bloom needs to basically nudge me when I need help coming to my senses". Then, of "Time to put the phone down
and shower." over a list of her apps: "BOSSY AS FUCK". She had already said how (2026-12-26): "gently check in on me
'hey... nickname, you wanted to shower right now, right?'". So a nudge is that sentence (`wantedWords` in `src/lib/drift.js`), and when she has given the words for something, find them and use them as they are. It never gives an order,
lists what she's been on, says she's tired, or limits how often she can put it off.

## What Insights says

Vivian (2026-12-27): "from a scientists perspective please review the information that booom provides. The interface is good but the info is not", "Recent trends vs longitudinal data is relevant for the presentation and
interpretation of data", and "keep the general design and appearance". So the look stays, and what's said has to be true and mean something:
- Shuffled records give about as many "first guesses" as hers do. So one isn't shown as a pattern until it stands out after counting everything tried, or new days back it up (`RULES` in `src/lib/scientist.js`). A new "goes with" line needs the same.
- Say which it is, lately or long term. Usual is the 4 weeks before (`usual`), months are `longRun`, both in `ratingWords.js`, with how many days it's from.
- "I have months of data" (2026-12-27), after Claude counted only her moods and called the earlier months thin. Finished tasks run from April, steadily from August. So check every kind of record before saying there's too little, and use the months: goals have theirs in `goalMonths` (`goalProgress.js`).
- Checked off isn't finished. Of "You finished “MCAT anki”" (2026-12-27): it "is a deck and I for sure didn't finish it". So a thing named by Bloom was "got to", never "finished".
- "Tasks are obviously relevant to everything smh how I spend my time is" very "important and relevant" (2026-12-27). So her time has a line of its own (`timeSpent.js`), and moods are set beside the tasks before them (`linkFactors`).
- "keep screening for that. Kind of lost information" (2026-12-27): when something is recorded, check that Insights reads it, wherever it was kept (`allMoods`), and that what it isn't (moved, skipped) isn't counted as done.
- "Literally anything can be considered" (2026-12-27), asked about weather. So sun, warmth, rain or snow (`pastWeather`), and time with Claude or ChatGPT are looked at like anything else (`DRIVERS`). How long the day is isn't: in under a year it can't be told from time going by.
- "A streak of deleted/missed tasks can be very informative" (2026-12-27). That is `slippedDays` (`src/lib/slipped.js`): what she skipped, moved, took off or deleted, and days in a row of it, beside mood and the rest. It's for finding patterns, never shown as a tally.
- "Look at all the information inputs" (2026-12-27). Every kind of record was checked against what the patterns read; the ones left out were added in `src/lib/dayInputs.js`. Left out on purpose: websites (a laptop left on looks like use all day), food (too few days so far) and photos. A new input goes in there, and a day that can't be told is unknown, never 0.
- "good is as informative as bad" (2026-12-27), after Claude left good conditions out. So Insights never drops the good side of anything: good conditions and physical symptoms are both read, separately (`conditionDays`). Say "physical symptom", not "hard condition" (she asked what that meant).
- "think about it like a scientist", "it's important that every data point is tested that's available" (2026-12-27). So everything with 5 days is tried, as a cause and as a result (`driversOf`, `outcomesOf`), by its real amounts and with the day before taken out (`shuffleP`). Records alone can't prove a cause, so never word one as if they did.
- How much she logs changes a lot from month to month. More logged isn't more of it.
- "Blooms informatics should be catching that" (2026-12-29), of going quiet, after Claude started on a question from the blob: so it's Insights' job, not another check-in. That is `quietSpell` (`src/lib/quietSpell.js`): much less logged than her usual, with the good mood before it said and not taken as an answer. Silence is said as less logged, never as a low mood.
- A mood rating can be how someone thinks they should feel, not how they feel (raised 2026-12-29). The record can't tell which ones, so none is changed or dropped, but sleep is only compared with moods rated by day (`moodDay`). Don't count late-night ratings as proof that late nights feel bad.

Then: "the blob is hungry for more information to add to the data set to flesh out who I am". That is `src/lib/whoAsk.js`: only what can't be worked out, from what Bloom has seen.

## Conditions in folders

Vivian (2026-12-27), of the grid of condition tiles in the mood sheet: "This is getting hella cluttered", "DONT TRIM", "modeled like insights with bubbles that operate like folders and whose sizes
relate to most commons vs least common", "I should be able to add them my fucking self", and "tapping outside the main blob should take it back". So she makes and fills the folders (`ConditionBubbles.jsx`,
`src/lib/fxFolders.js`); Bloom only ticks what may fit, and nothing moves until Done. She liked those suggestions. To move one, "it should be tap and hold and move like an apple app does w folders": one press, no
mode to turn on first. No condition is ever left off for room.
The feelings under a mood are the same (2026-12-27): "The mental should be similar to the physical", in the "Organization of them". So both use `BubbleFolders`, and a change to one is a change to both. The first version gave each feeling its own cloud shape and face, and she
had it taken out (2026-12-28). Then: "I want to hold and drag them into folders the same way the medical conditions work, the design from before wasn't bad, it just overwhelmed me HELLA and didn't make sense", as "the clouds had different faces and shapes. These should just be the selected
cloud shape without faces and the appearance + color modifying effect". So every feeling is the picked mood's cloud with no face (`face={false}` on `MoodCloud`), in its color and with its rain, wind or stars.

Then (2026-12-27): "I started grouping stuff together, blood reloaded, and I LOST EVERYTHING". The folders were saved, but opening Bloom left them out, and the next change saved over them. So a saved value is loaded whole, never
rebuilt field by field in `App.jsx`; a new part of it is tried with a real restart and one more change before it goes live; and an update never restarts Bloom while a sheet is open (`sheetOpen` in `swipeClose.js`).

## Things that just happen, and checking on what's going

Vivian (2026-12-27): "if I had the ability to add photos and notes about random stuff. Food, outfits, bowel movements ... similar to the way clouds and mood are transient and not statuses", then "'status' should be
toggleable", and "There should still be a 1-10". So it's a condition with Status off, in the same sheet, with the same slider, note and photos (`StatusRow` in `DayRail.jsx`); don't make a tracker for it. Photos added there never go to the photo reader.
Then: "Bloom should check in on a physical condition that's a status effect every couple of hours ... via the blob having a thought bubble with the icon of the condition. You tap on it and the scale appears. Slide it to zero and the condition stops", and "Couple of
hours or longer, it should be smart about those check ins". When it asks is `src/lib/conditionCheck.js`, from how long that one usually lasts and what she's answered. Of an icon a little too high in its circle: "it's driving me nuts". So look that things are centered.

Vivian (2026-12-29): "Attractiveness should be a neutral thing I can slide 1-10 on. Kind of split on where it's physical or mental". So a condition can be Neutral, between Negative and Positive (`good: 'neutral'`), and Both, beside Physical and Mental. A neutral one never
reads as good or bad (`goodOf` in `wellness.js`), and Insights goes by its number (`levelDays` in `dayInputs.js`), never by whether it was logged.

## Photos and food on a task

Vivian (2026-12-28), of "Got dressed" over clothes laid out for the next day: "it's not got dressed", then "if I drag it from the time line, I can assign it to a task or subtask or sub subtask", the way food shows, and food can be dragged too; "Clothes don't need to be labeled by hand, or
labeled at all really. Dragging it into a task should assign it the context". So no photo is given a guess at what it was for, nothing asks, and there is no camera on a step: what it's dragged onto says it (`OnTask.jsx`, `src/lib/putOn.js`). Then: "The associated task time point should dictate where the task shows up on the line if it's
been dragged from the line into a task. Otherwise, it just shows up on the line per usual." So it sits at the task's start on the line, and moves with it; its own time is kept, and it goes back there when it's taken off. With the task's steps open: "Expanding should have it appearing next to its assigned" subtask "on the line" (`seenAt`). Clothes put on a step about setting out tomorrow's are tomorrow's outfit. "Laying out clothes for tomorrow is linked to the goodnight spiel", so goodnight's clothes page shows them, from that same outfit.
Of a plain top and plain pants drawn for hers: "Aw.. that's pretty clearly dress pants and a turtleneck". So a piece has a cut as well as a kind (`CUTS` in `wardrobe.js`, drawn in `Clothes.jsx`, asked for in `parse-meal`; the three have to match), and a shape Bloom can't draw is added there, not squeezed into the nearest. Of leggings drawn with curves: "they look like someone's wearing them". So clothes are drawn laid flat with straight sides, never the shape of a body.

## Components in a block

Vivian's ask is in her bug doc ("Routine title opens the normal task editor"): Components to the right of Subtasks; Add a component offers a new one or an existing
one; existing "returns to the day page with the tasks there pulsing". On 2026-12-26 it was locked once a block had started: "WHY can't I click on components". So a block
under way can still be arranged: what's done or started keeps its time, the rest go from now (`packRunning` in `src/lib/containerParts.js`). The same day: "I should see
components as the icon of those tasks in little circles that I can move up and down to shuffle their order" (`RoutineComponents.jsx`).

Repeating tasks can be picked too, as themselves and never copied. Claude had left them out; Vivian (2026-12-26): "THATS INTUITIVELY THE MOST COMMON TASK THAT WOULD GET A
BLOCK". And of how the pick looked: "NOT IN THEME", then "THE COLOR SHOULD BE THE SAME AS THE" task "AND PUSLE ONLY ON THE ICON". So only the icon pulses, in its task's own color.

Then (2026-12-26), after Claude listed what still couldn't be picked: "Stop making there exceptions to the goddamn rule". So any task goes in any block, and a pick is
never turned down. Don't add a filter back. A fixed task goes in at its time; only what already happened isn't moved (`recordedPart` in `src/lib/containerParts.js`).

Then (2026-12-27), of "Show another task inside this one" on some tasks and Components on others: it's "very outdated. It should be replaced with the components", and "not every task or even a new task has that.
Prime example of incingruency". And "if componentS are added, it automatically becomes a time block". So every task's sheet has Components, new ones too (`goComponents` in `AddItemModal.jsx` saves it first, then opens
it on Today to pick), and it's a time block for as long as it has any. A name saved with the old row (`during.js`) still puts a task of that name inside, and can be taken off under Components; a name nothing has filled shows nothing. Vivian (2026-12-28), of "MCAT morning walk · during this · shows here once it is logged" and a "Walk · meanwhile · 10 min" that Bloom had logged from her phone, both under her Walk/Jog: "there's no way for me to make those first 2 tasks in the app". So Today draws nothing she has no way to make, and a walk the phone sees while a planned walk is on is that walk (`plannedWalk` in `walkName.js`), never a second task. Saved tasks have none: they aren't on a day.
Of a "This and future days" box under Components (2026-12-27): "That box is redundant", "Look at BLOOMS DESIGN". Claude then had Save ask which days instead, and the meds she'd added to Night routine the night before were gone again the next day (2026-12-28: "I JUST ADDED the MEDS COMPONENT YESTERDAY"). So nothing asks: a component picked for a repeating block is kept for the days after the moment it's picked (`recipeFromLayout` in `containerRecipes.js`, saved by `saveComponents` in `Today.jsx`), as the Dec 17 design said ("Changing them changes that day and the days after"); a day already arranged or cleared keeps what it has; and a block arranged by hand with nothing kept for later gets that arrangement back on load (`missingRecipes`).
Then (2026-12-28), of Night routine drawn empty under its own tasks after the evening slid 4 minutes: "How come night routine ... isn't encompassing those tasks bruh". So a block is never let go of because a time changed: its components move with it, and it reaches
to one that has its own time (`resolveContainerDay` in `src/lib/containerParts.js`, which Today, Calendar and reminders all read). Only one now more than half an hour from it, or off the day, is out, and alone.
The same day, of an empty "How did it go?" in every task's sheet: "pointless as hell". So it shows there only when something was kept (`DayNote.jsx`); asking is the blob's.
Once a task has subtasks, those get the whole width and Components goes under them, as in the picture she picked (2026-12-27).

## The circle on a task

Vivian (2026-12-26): "A single tap is for done and the circle is filled in with a check mark (the done icon should be customizable by theme btw),
double tap is for acknowledged but not completed and empty means either forgot or not on bloom." And every way of saying missed or skipped "should
be considered the same way", in wording "soft and non punishing but clear": "Didn't get to it. That's nice."

- One component, `TaskCheck.jsx`; the words and rules are in `src/lib/notDone.js`. Don't add another word or another circle for this.
- `saidNotDone` reads every old note (`notDone`, `didntHappen`, `skipped`) as the same thing. The medication card says "Missed" because she named its buttons (Taken, Missed, Start now, Reschedule); it is kept and counted as the same thing. A med's "Couldn't take it" is separate: the dose stays open.
- Vivian (2026-12-26): the minus "should obviously populate anything below it that isn't already marked some how", and "Anything double tapped gets that". So steps and steps inside them take two taps too (`StepBox`), and a dash is read down from what holds it (`missedBelow`), never saved on each one. A medication never takes it from what holds it.
- Then, when Focus and days to come had been left out: "IT SHOULD WORK EVERYWHERE BRO. Why is this even segmented by ANYTHING". So every circle and box takes two taps, on any day, on any screen. The taps are `useTaps` (`TaskCheck.jsx`) and a step's marks `src/lib/stepMarks.js`; a new screen uses those, with no exceptions of its own.
- An empty circle is never counted as missed.
- Vivian (2026-12-30), of Wind down crossed out at 0/5: "I didn't do any of the subtasks and it showed up as complete". So time going by never ticks a task with a step open, nor a block holding one (`stepsWait` in `stepList.js`, read by Today, Calendar, `scheduledOn` and `recall.js`). Bloom doesn't ask about it either.

## The Focus page

Vivian (2026-12-26), of Focus on a task with steps after it had been redrawn: "why must you butcher this gorgeous design", with pictures of the
one before. So its look is settled: the ring split into the steps with the clock inside, the serif title, the bold steps with dots and times, and
Mark done, End now, Pause, Exit. It is in `FocusSteps.jsx` and `focusSteps.css`. Fix how it works, not how it looks, unless she asks. The same goes for
any screen she already likes: match what is there, and show a picture before changing its look.

Then, of the ring (2026-12-26): "sub segments are beneath and when they are completed, they fuse and commit to the bigger segment piece", which "expands or
shrinks ti accommodate the extra or less time it took", and "The full completed ring can do a spin". That is `FocusRing.jsx`, from `src/lib/focusRing.js`.

Vivian (2026-12-27): "focus now is supposed to shift that task to the time the focus now starts". So tapping Focus Now starts the task and moves it to now, meds and components
of a block included (`openFocus` and `startInBlock` in `Today.jsx`), and asks nothing.

Vivian (2027-01-01), of an evening task moved to now after midnight and still drawn at its usual time, and then "Why can I not focus this?": until she sleeps it's still that night. So an evening task moved to before 4 AM is at the end of its day (`nightMins` in
`src/lib/dayMovesPure.js`), and that day's page can still be focused and started from (`stillNight` in `Today.jsx`, the jar's own rule). A dose is drawn when she said she took it (`doseTakenMins`). Of steps that differed between the timeline and the task sheet ("If they were properly linked to each other this wouldn't be an issue"): one that
isn't due that day is faded in the sheet with its next day (`nextStepDay`), never hidden.

## When to leave

Vivian (2026-12-29): Bloom "should be extrapolating how long my transition times are so that it can do a reminder like 'you have [a meeting] at 9. It normally takes you x mins after leaving your apartment to get there.'" So the
time is measured, door to door, from her own check-ins (`src/lib/leaveTimes.js`), never guessed from distance, and the reminder is her sentence: what's on, when, and how long it normally takes. It doesn't tell her to leave.

## Weather and the sky

Vivian (2026-12-26): "why is weather drifting across the page…?", of a version that moved clouds and rain over Today; pages of
good morning and goodnight "should fade through" one into the next; and of the sky, "it should match the actual state of the
lunar or solar progression". A sun or moon is drawn only when it is really
up (`skyNow` in `src/lib/nightSky.js`).

Later the same day she asked for it over the app after all, as a choice: "The weather animation for the app should be toggle able like the
other theme animations", on by default, and "The order of which you select the animations should determine which are over top the
others". That is Settings → Look → Motion (`src/lib/motion.js`, `AppWeather.jsx`). It tints the page, so words stay dark.

Then (2026-12-26): the weather belongs "near the top most part of the screen that you can scroll away from". Snow or water should move with "the
tilt of the phone" and "accumulate faithfully", "At the very bottom of the interface ... so no one notices unless they scroll to the very bottom",
with flowers "during spring time after a shower". That is `Ground.jsx`, from what really fell (`src/lib/ground.js`). Don't point to it on the page.

Then (2026-12-27), of clouds that reached most of the way down the screen: "the cloudy thing over my screen is supposed to be at the very top not over my screen". So clouds, mist and
sun are a strip just under the header (`.wash` in `index.css`), never over what's on the page.

Of a draft of those pages (2026-12-26): "Not gorgeous love… We want a LITTLE TO NO text. As little text as possible. The clothing
should be layered and kitty cornered with a gentl 'dress warm. Layer up, X'", and "there's clearly a glitching repeated picture". So
a page there is one picture and at most one short line, with the rest behind a tap. The sky is painted (`src/components/LiveSky.jsx`),
never a tile or a repeated shape. Look at the finished picture before showing it.

Of the clothes (2026-12-27): "I should be able to pick clothes based on categories and sort them during the nightly stuff", and "click on the clothes to pick what I want to wear if I want
instead of a whole screen dedicated to that in the next slide". So the outfit on the weather page is what you tap (`WearPage` in `Daybreak.jsx`), its category opens under it (`Rack` in
`Wardrobe.jsx`, also in Settings → Wardrobe), and there is no outfit page. Left alone, it's what suits the weather.

## The layers sidebar

Vivian (2026-12-26): "When nothings been recorded and it's in the past (not the sleep period ofc), the blank parts of this box can be a gradient to transparent." Then (2026-12-27), of the night in it: "the night
should not be getting cut off with blue if I wasn't awake at that time", and "it's supposed to line up with my sleep, fade to transparent when there's nothing log". So the night sky and the Sleep block are one set of hours
(`sleepSpans` in `src/lib/dayLanes.js`, used by both), all of it is night, and any empty stretch, past or still to come, is see-through (asked again that day: "AND WHAT ABOUT TRANSPARENT STUFF"). Nothing of the sidebar shows above where the day starts. Then: "WHY ARE THERE CLOUDS in the
NIGHT SKY WHY is that a hard cut off". So no weather is drawn in it, and it never starts or ends at a straight line: it fades to see-through.

## The coin jar

Vivian (2026-12-26): a finished task goes in "a coin jar at the bottom of the page that adds up tasks, weighted by importance to the user, to buy the end of
the day medal", which "can be different precious metals or other fantastical things, and operates the same as it does now", and the weather "can make the jar"
do "fun things along with the current physics of it". The rules are `src/lib/coinJar.js` (what a coin is worth, prices from her own usual day), the picture
`jarScene.js` inside `Ground.jsx`. Then (2026-12-26), of coins that moved like balls and the medal lying beside the jar:
"The coins are supposed to. Be in the jar and like, those aren't coin physics." So nothing coin-like stands outside it (tap the glass for how much is saved up), and coins are thin
discs on a real physics engine (`planck`, loaded with the jar). Then (2026-12-26): "Tonight's medal? I shouldn't see that until the end of the day", and "what happened to
the whole precious medals purchasing power thing". So by day nothing says which medal it will be. And of a shop Claude added at goodnight: "No it's automatically
the most expensive you can buy with the merits of the day". "Only the metal. The symbol is predetermined by the day and you can change it", "LIKE BEFORE". So nothing about prices or picking a metal goes on the goodnight page. The jar decides only what the medal is made of. Then (2026-12-27): the metals "shouldn't take away the joys of those
colorful medals", so the metal is only the rim and the face is the day's own color; and the glowing ones (the 13th and 25th) "are for like special or productive days": everything planned done, or `isGrand`. What she says a task counts for is kept by its name (`worth` in the mind). Then (2026-12-28), of that pick: "It better be
remembering these selections and applying them to similar events", and "it only has 3 circles but there's gold, silver, copper, and whatever that is". So what she picks goes for similar tasks too (`likeHers` in `coinJar.js`), and the pick is the five coins themselves (`COINS`).

Then (2026-12-27), of finished tasks still sitting in the Anytime list at the top: "Those completed anytime tasks should go behind the jar at the bottom". So today's go under the jar's canvas (`useBehindJar` in
`Ground.jsx`), as the same rows; they can sink into the snow, "Selecting the list of tasks Pops out", centered ("Center it smh"), and there a tap edits one. "The jar should be in front of the tasks": out or not, the list never covers the jar. Then: "the jar is higher up" with the box behind it, so the ground under the jar always comes up to `HIGH`. "Didn't get to it" ones stay in the list, and so do another day's, as the jar is today's.
Then (2026-12-30), of it empty at 12:33 AM: "That jar should stay full until I do the goodnight thing". So past midnight the jar is still the day before's, until its goodnight is said or, with none, until she wakes (`jarDay` in `src/lib/goodnight.js`).

Then (2026-12-27): "The jar itself needs better snow and water or weather physics. The weather can get in the jar. Leaves during fall and petals in the spring can accumulate over time". So what falls over the jar goes in it (`jarWeather.js`), how much is
there comes from what really fell and the time of year (`src/lib/ground.js`), and nothing in it ever hides all the coins. And of the box of finished tasks when it's out: "layered in front" "Of everything".

Then (2026-12-27), of the plain gray rise Claude had drawn under the jar: "The water?", as it looked like water and splashed. And of it drawn as grass: "Ofc that needs to change with the season and the day", then "weather
is what i meant by day". So it is always real ground, by season and weather (`turfNow` in `src/lib/camp.js`, the campfire's own season colors), never see-through or gray, and only water or snow splashes.

## Her name and pronouns

Vivian (2026-12-26): "bloom should have a nickname for the user", which can change "at any time", and pronouns, "so bloom can talk to
them in a personalized fashion". Both are in Settings → Your name and empty until filled in. The same day, of the
name on every page: "Good morning, nickname and then dress warm, layer up. Is better than spamming the name." So Bloom says it once in
the morning ("Good morning, X") and once at night ("Sleep tight, X"), and nowhere else unless she asks. She asked for one
more that day: "please take your meds, X". And "Bloom should ask for that information through the blob", so the blob asks once
(`nameAsk` in `Mind.jsx`).

## Good morning and the morning routine

Vivian (2026-12-26), of Good morning having been a card with Open and Dismiss: "It's supposed to START THE FIRST TIME YOU OPEN THE APP. You're
supposed to be able to swipe down to exit if you're in a rush". So it opens by itself, once a day (`greet` in `Mind.jsx`), and any pull down closes it.

The same day: "My morning should start when I open bloom and my morning routine is missing". It had gone because Rise and Shine had Home on it (which she never chose; it's off now) and she was
at her mom's. Now the morning starts at the first
opening of Bloom (`morningOpenShifts` in `src/lib/morningFit.js`), and the wake-up is never cut from a late day.

Of that place (2026-12-26): "I NEVER SPECIFIED A LOCATION FOR THAT", and "It can suggest but OBVIOUSLY THINGS LIKE STUFF YOU DO WHEN YOU WAKE UP AND FALL
ASKEEP DONT RLLY CHANGE DEPENDING ON WHERE YOU ARE". Then: "idk why it's need to change
where events show up". And, told that Bloom no longer
goes by where she is: "This is supposed to just make it easier to have a late starting day. Everything is supposed to shift based on where I am, not
fucking disappear!!!" So being late or somewhere else **shifts** things and never takes them off the day or cuts them: the whole day after the wake-up
moves with a late opening (`morningOpenShifts`; Work too if she isn't there yet), and what lands on something fixed goes right after it (`stepAround` in
`src/lib/fixed.js`). The one exception is the evening waiting in Saved tasks while she's still at work, which she asked for on 2026-12-10.
Anything Bloom does take off has to be seen (2026-12-26): "if they're cut, they need to SHOW WHERE THEY are, something visual that if it's clearly a
daily thing gets deleted after the days end". That is the faded pills on Today (`offDayStrip` in `Today.jsx`). The wake-up and
bedtime ones are never asked about or offered a place (`wakeOrBed`).

The order (2026-12-26): "The campfire should be what I see when I first open bloom, then the morning sequence, then the first block/task of the day
should be my 'start now?' And then enter focus mode for that." The last page is `FirstUp` in `Daybreak.jsx`; Today picks the task and starts it (`src/lib/firstUp.js`).

## Sleep, the alarm and a later morning

Vivian (2026-12-29): "It'd be awesome if bloom could approximate the max amount of sleep I need get to best tackle the day and adjust my schedule based off of that while setting the alarm and adjusting my morning
schedule accordingly". So a goodnight said too late for the sleep she needs moves the wake-up and what runs on from it later (`laterMorning` in `morningFit.js`), and the alarm reads the same time. Claude asked whether Work could slide and whether the
evening could move earlier; she closed the question, so Claude chose the careful side of both, but for a very short night (below): Work and everything outside that run keep their times, and the evening isn't touched. Those two are still hers to say.
Then (2026-12-30): "I feel bad if I don't wake up around 7:30 the latest". So Bloom doesn't plan a wake-up past that, on any day (`latestWake` in `mind.js`, in Sleep & evenings). Then: "extreme lack of sleep means that I get pushed to the minimum time needed before my first fixed task", "Unless I specify
otherwise". So when 7:30 still leaves under 5 hours (Claude's number), only fixed things and what's put on that day hold it, and the rest, Work too unless it's marked fixed, slides with it. What she moved herself always wins.
The need is her setting until her nights show otherwise by the test Insights uses (`learnedSleep`): short nights before most days don't mean she needs little.

## Bedtime and meds

Vivian (2026-12-26): Bloom should "nudge me gently that I need to sleep soon" and "tell me to exit X app", and know that she
hasn't taken her meds and "reschedule for when I next open the app". One bedtime, from her schedule, goes by `sleepAskMs`. The blob's
"Zzz" doesn't wait for a late Sleep block: it comes 8½ hours before she wakes if that's sooner (`zzzFromMs`), and (2026-12-27) "should ALWAYS appear after I've completed my nightly routine"
and "after the last task" of the day (`eveningDone`), near bedtime. The
reminders are `nightReminders` in `src/lib/goodnight.js`; `send-reminders` and `place-hook` add the app (`frontApp`, copied from
`src/lib/usage.js`; a change there has to be copied and both functions deployed). At most one after bedtime. The meds part is `src/lib/medCheck.js`.

The end of goodnight (2026-12-27): "the goodnight last button ... should say, campfire with an arrow. Then, when you get there, it shows you your medal, recaps your day, and says goodnight". And of a page of the day
as floating pictures with labels: "I don't like this very much at all", "That should be at the campfire". So goodnight's pages are only what's ahead (tomorrow with the clothes, a quote), and how the day went is at the
fire. No coin page. Saving the clothes shows what the day will be like and what's on.
Then (2026-12-28), of "You got to Breakfast, Grit and 11 more." and "You logged Car ride." read out at the fire: "Lame" and "IDK what that mean"; and "Only by tapping on it when it's by the campfire is the little synopsis
available", with "you can cut the medal being explained. The icon for this one was self explanatory". So the fire shows the medal and says "Sleep tight", nothing read out (`Closing` in `Daybreak.jsx`); the synopsis is a tap
on the medal where it hangs (`CampLife.jsx`). Never a list of names, never
what Bloom logged from a place said back as hers, and nothing about the medal's symbol. Then (2026-12-28), with a picture of the old ones: the "crappy ending messages", "Isnights should help with that". So its lines are from Insights (`src/lib/daySays.js`): only what was news about that day beside her others, by Insights' own rules, two at most, nothing on a low day, never a tally. The same day: goodnight "didn't brief me on what was happening tomorrow". So tomorrow gets the morning's own What's ahead page
(`DayPath`, `aheadFor`, `dayBeads` in `daybreak.js`), the `ahead` part of the night.

Vivian (2026-12-26): "After sleep tight, bloom should enter a sleep mode where it's just nature and sleep". That is `SleepMode` in
`Daybreak.jsx`, from goodnight until the waking time (`asleepNow` in `src/lib/goodnight.js`). Nothing else shows over it.
She added: "A campfire or something slowly crackling at the bottom could be nice with like foliage that reflects the season and weather". That is
`Campfire.jsx`, from `src/lib/camp.js`.

Vivian (2026-12-26): the scene "could be pushed further up the phone screen", as "most of the screen is sky". How high the fire stands is `--foot` in
`daybreak.css`.

Around it is the day (`CampLife.jsx`), and its sound, off until turned on there (`src/lib/crackle.js`: a real recording, CC BY, credited in Settings; she said of a made-up one "that... ain't fire crackling"). She asked (2026-12-26) for "today's clothes ... folded next to the fire on surrounding logs", "a medal for today if
one was earned" moving with the weather, "A board of medals off to the left", and the mood clouds as "cute pets": "The clouds change every day so ... yeah
they don't carry over" and "their behaviors reflect what they are". How each one behaves is `NATURE` in `src/lib/pets.js`. Only what was logged is there.
Vivian (2026-12-26): the campfire "should appear as the good morning screen when I next open bloom unless it's before the morning time for the user, then bloom
asks a gentle 'good morning?'", with yes and no, which "should also be fade in and match theme". That is `morningReady` in `src/lib/goodnight.js`.
Of its first Yes and No, which were pills: "That yes no button scheme ruins the immersion". So nothing in that scene looks like an app's button.
Vivian (2026-12-26): "THE CAMPFIRE SHOULD HAVE ASTROLOGICAL ACCURACY". So its sky is never made up: stars, planets, moon and the zodiac's lines are where they really are
(`src/lib/realSky.js`, `RealSky.jsx`), with names only while the screen is touched. The zodiac there is the constellations, which are not the same as astrology's signs.
The same day: "The sun too please like in the morning", and "It should be ashes in the morning and the clouds should be gone obvi". So good morning is the same clearing (`MorningCamp` in
`Daybreak.jsx`): ashes, no mood clouds, the real sun, on its first two pages.
She added: "I want it to be accessible between sleep and wake times on bloom too via blob but to disappear during the day", and "Something's fun about the
inaccessibility". So it's in the blob's menu at night only (`campOpen` in `src/lib/goodnight.js`), and nothing by day points to it. A wellness part of the app
where these places can be found is a maybe, for later.
Vivian (2026-12-28), with a picture of the scene without its trees, fire or grass: "This happens when I scroll in the campfire". The Today page under it had scrolled. So nothing behind a morning, night or sleep
screen scrolls (`html:has(.db-screen)` in `daybreak.css`), and sleep mode takes no scroll gesture at all; the scene's canvas (`Campfire.jsx`) is rebuilt only on a real change of size.

## Working in the repo

- `src/App.jsx` holds the app's state and wiring; `src/components/` the screens; `src/lib/` the logic, most of it pure
  and unit-tested; `src/styles/index.css` all the styles; `supabase/functions/` the edge functions; the `*.md` files at
  the top level are setup guides for Vivian.
- `npm ci`, then `npm run build`. `npm test` runs the unit tests (plain Node scripts in `tests/*.test.mjs`), in a few seconds.
- **No big browser tests in this repo.** Vivian (2026-12-26), of the 130 or so that were here and a GitHub run of them: "YOURE SUPPOSED TO REMOVE ALL
  THOSE BOGUS TESTS IN GITHUB". They were deleted; don't add them back, and don't add a GitHub workflow that runs tests. If a merge brings some
  back, delete them again. To look at a screen before it goes live, use a throwaway script outside the repo.
- **Before a change goes live:** build and `npm test`, look at the screen that changed, then merge. Don't keep her waiting on tests or report on them
  at length. For a change that could lose or corrupt what she has recorded (saving, sync, migrations), the unit tests for that part have to pass first.
- Every change the person can see gets an entry at the top of `src/components/Edits.jsx`, written for Vivian, not for
  developers (that file's own header asks for this).
- **This repo is public.** Nothing real goes in it: not her records, health, visits, medications, words from her journal or app answers, coworkers, rooms, meeting links or places. Tests, examples, comments and the AI's instructions use made-up ones.
- Comments in the code say what a thing is for in plain words. Keep to that.
