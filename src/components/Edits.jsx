// src/components/Edits.jsx
// Claude adds a new entry here every session where changes are made.
// Format: { date, summary, changes: [] }

import { InlineIcon } from './IconPicker.jsx'
import { emojiGlyphId } from '../lib/emojiGlyph.js'

// Older entries name a button by an emoji. Bloom's own icon is drawn in its place.
const EMOJI = /((?![0-9#*©®™])\p{Emoji}[\uFE0E\uFE0F]?)/u
const withIcons = (text) => text.split(EMOJI).map((bit, i) => { const id = i % 2 ? emojiGlyphId(bit) : ''; return id ? <InlineIcon key={i} id={id} /> : bit })

const EDIT_LOG = [
  {
    date: '2027-01-01',
    summary: 'Shower shows once, not by itself and again in Wind down',
    changes: [
      'Shower was its own task at 9:35 PM and also a step in Wind down. Bloom counted them as one thing once you’d done it, but still put both on the day. Now, when it’s in Wind down’s list, that’s the only place it is, on every screen and in reminders.',
      'On a night without Wind down, or if you take Shower out of its list, Shower is on the day by itself. One you already ticked by itself stays.',
      'The tab beside Focus no longer offers something that’s already in the list.',
      'The Wind down in your Saved tasks had Shower twice as well. A step added for one night doesn’t go into a saved copy any more.',
    ],
  },
  {
    date: '2027-01-01',
    summary: '“Hmm.. I don’t remember” isn’t a task’s name either',
    changes: [
      'A “no idea” answer that starts with “hmm”, “um” or “well” now keeps the app’s name too, like the plain ones already do.',
    ],
  },
  {
    date: '2027-01-01',
    summary: 'Undo a new task and you’re back where you were making it',
    changes: [
      'Tap Undo right after making a task and its sheet opens again with everything you’d put in, so you can fix it and save. Close it to leave the task undone.',
      'It works wherever you made it: Today, Calendar, Thoughts or Recurring. A new repeating task has an Undo now too; it didn’t before.',
      'A task added with one tap, like a saved one, never had a sheet, so Undo only takes it away.',
    ],
  },
  {
    date: '2027-01-01',
    summary: 'A thought that couldn’t be saved stays open',
    changes: [
      'If saving a changed thought fails, its card stays open with your words in it, so Save can try again. Before, it closed.',
    ],
  },
  {
    date: '2027-01-01',
    summary: 'Take meds reminds you wherever you are',
    changes: [
      'Take meds had “Remind on arrival” at Home on it, so its reminder only went out at home and never at Mom’s. That place is off it now, so tonight’s reminder comes wherever you are.',
      'A phone with Bloom open from before can no longer save its older copy of a repeating task’s details over a change made since. Only what that phone itself changed is saved.',
    ],
  },
  {
    date: '2027-01-01',
    summary: 'No After Work on a day you took Work off',
    changes: [
      'Take Work off one day and that day’s After Work goes with it. It used to stay on the evening by itself.',
      'It stays if you’ve put tasks inside it or started it, and it comes back if you put Work back.',
    ],
  },
  {
    date: '2027-01-01',
    summary: 'After midnight, it’s still tonight',
    changes: [
      'Move an evening task like Wind down to now at 12:23 AM and the timeline puts it there, at the end of that night. It used to stay drawn at its usual time.',
      'When you say you took a dose at another time, the timeline shows the time you said.',
      'Focus Now works on that night’s tasks until you go to sleep.',
      'A subtask that isn’t due that day is faded in the task editor and says when it’s next, so it matches the timeline.',
    ],
  },
  {
    date: '2027-01-01',
    summary: 'New saved and inbox tasks start at the top, and no day means the Inbox',
    changes: [
      '“+ New saved task” is above the list now, and stays there while you scroll.',
      'Inbox tasks has one too, in the same spot: “+ New inbox task”. It’s the same task editor with no day on it, and the new one shows first in the list.',
      'On a new task, tap “Today” to take the day off it. With no day, the button says “Save to inbox” and that’s where it goes. Tap “Today” again to put it back.',
    ],
  },
  {
    date: '2027-01-01',
    summary: 'Change or copy a thought you’ve saved',
    changes: [
      'In the Thought journal, tap a saved thought or its pencil to change the words or the mood, right in its card. It keeps its time and place.',
      'The two little squares copy its words. They turn into a check once it’s copied.',
      'If you close the journal before tapping Save, what you changed is still kept.',
    ],
  },
  {
    date: '2027-01-01',
    summary: 'A task for later isn’t marked done when you start from a past gap',
    changes: [
      'Tap a gap that’s already over, make a “+ New inbox task” from there and give it a later day: it stays open until you tick it.',
      'The same if you change the gap’s own task to a later day. What you log in the gap itself is still marked done.',
    ],
  },
  {
    date: '2026-12-31',
    summary: 'A subtask you add mid-task no longer ends the task',
    changes: [
      'Add a subtask while you’re in something like lunch, tick it, and lunch keeps going until its time is up or you tick it.',
      'A task that already had subtasks still finishes on the last one, like Wind down.',
    ],
  },
  {
    date: '2026-12-31',
    summary: 'Opening Bloom for a moment no longer clears your reminders',
    changes: [
      'Bloom used to clear the reminders waiting for your phone before it saved the new ones. Opened for a few seconds and closed, it lost them all. Now it saves first.',
      'Your reminder settings are the same.',
    ],
  },
  {
    date: '2026-12-31',
    summary: 'Once you say a day is off, the card goes away',
    changes: [
      'You tapped “Day off” and the card stayed, said it back to you and asked again. Now it leaves once you answer, and so does the one for remote work. It’s the same on past days.',
      'Tapped the wrong one? Undo is at the bottom right after. Later, or for more days off, it’s in Calendar → Events & time off.',
      'If your phone was near work on a day you said was off, the card still says so.',
    ],
  },
  {
    date: '2026-12-30',
    summary: 'A drive you log yourself isn’t added again as a “Car ride”',
    changes: [
      'When your check-ins show a car ride during a drive you started or ticked, Bloom keeps yours and adds nothing beside it.',
      'Insights still counts the ride’s time from your check-ins.',
    ],
  },
  {
    date: '2026-12-30',
    summary: 'A running task no longer holds back the whole evening’s reminders',
    changes: [
      'If you started something with no end time and closed Bloom, the reminders for everything after it that day never went out. Now only what’s in the next two hours waits.',
      'Your reminder settings are the same.',
    ],
  },
  {
    date: '2026-12-30',
    summary: 'Sleep is only compared with how you felt after it',
    changes: [
      'Something you rated at 12:30 AM has the new day’s date, so Bloom could read it as how you felt after sleep you hadn’t had yet. Now it doesn’t.',
      'This covers how much sleep Bloom thinks you need, how you are after a busy day, and what Insights says about sleep with your mood, energy, health and feelings.',
      'Everything you logged is still there, and Insights still uses it for everything else.',
    ],
  },
  {
    date: '2026-12-30',
    summary: 'Events and time off are on Calendar now',
    changes: [
      '“Events & time off” is a button at the top of Calendar. It’s the same thing that was in Settings, which no longer has it. Search and the bottom bar still open it.',
      'Tap a day first and it starts on that day.',
      'Time off now shows on the month as a band, and when you tap a day. It said it did before, but it never had.',
    ],
  },
  {
    date: '2026-12-30',
    summary: 'A task with steps still open is never ticked off for you',
    changes: [
      'Anything inside a block used to be ticked once its time had passed, so Wind down showed as done at 0 of 5. Now, if any step is open, it waits for your tap.',
      'A block waits too, while something in it has open steps or a dose has no answer. So Night routine isn’t crossed out over an unfinished Wind down.',
      'It’s the same on Today, the Calendar, Insights and Ask, and for days gone by: ones Bloom had ticked by itself show an empty circle. What you ticked stays ticked, and Bloom won’t ask you about them.',
      'Tasks with no steps still tick themselves inside a block. “Auto-complete when it’s over”, in a task’s sheet, still does what it says.',
    ],
  },
  {
    date: '2026-12-30',
    summary: 'The coin jar stays full until you say goodnight',
    changes: [
      'The jar used to empty at midnight. Now it keeps the day’s coins until you say goodnight, however late that is. The finished tasks behind it stay too.',
      'Anything you finish for the new day before then drops in after goodnight.',
      'If you never say goodnight, the new day’s jar starts when you wake.',
    ],
  },
  {
    date: '2026-12-30',
    summary: 'A later morning stops at 7:30, unless you’ve barely slept',
    changes: [
      'After a late goodnight, Bloom starts your morning later, but no later than 7:30 AM, weekends and days off too.',
      'When even that leaves less than 5 hours of sleep, it goes as late as it can and still leave time to get ready and get there before your first fixed task, up to 4 hours later. Everything not marked fixed, Work included, moves with it.',
      '“Zzz” stays by the blob until an hour before you’d wake. It used to go away 3 hours after bedtime, so on the latest nights there was no goodnight to say.',
      'A morning you move yourself stays where you put it, and a tap on “Up at” at the fire still puts it back.',
      'The time is “Up by, after a late night” in How you’re running → settings → Sleep & evenings.',
    ],
  },
  {
    date: '2026-12-30',
    summary: 'A late goodnight gives you a later morning, and a later alarm',
    changes: [
      'When you say goodnight too late for the sleep you need, Rise and Shine and what runs on from it start later the next morning, as far as there’s room. Work, fixed things and anything put on that day keep their times, with your usual trip left before them.',
      'The fire says “Up at 7:30 AM”. Tap it to go back to the time you planned, and again for the later one.',
      'The alarm Shortcut and sleep mode go by the same time. Wake later than that, and the morning still moves with you.',
      'How much you need is your own setting (8 hours to start) until your better days clearly follow longer nights. It’s in How you’re running → settings → Sleep & evenings.',
      'The iPhone alarm only changes once the Bloom Alarm Shortcut is made and named there (ALARM.md has the steps).',
    ],
  },
  {
    date: '2026-12-29',
    summary: 'A short drive home is no longer logged as a walk',
    changes: [
      'When your phone only caught you moving fast on the last stretch to a place you’ve named, Bloom left that stretch out and could call the drive a walk. It counts now.',
    ],
  },
  {
    date: '2026-12-29',
    summary: 'You can ask Insights who or what affects you',
    changes: [
      '“Who affects me badly”, “what helps my mood” or “does Sam bring me down” now get an answer from your days. Before, Insights looked for those exact words and found nothing.',
      'It names someone only when the difference is more than chance would give. Weaker ones are listed as “Could be chance”, and tapping one shows the days behind it. It says what goes together, not why.',
      'It only knows the people you’ve logged or written about, on days you also rated.',
    ],
  },
  {
    date: '2026-12-29',
    summary: 'Insights notices when you go quiet, and stops trusting late-night moods about sleep',
    changes: [
      'A stretch where you logged much less than your own usual now shows under Mind in Insights, with its dates, what was on your calendar just before it, and your last mood before it. A good mood right before doesn’t hide it.',
      'By itself a gap has to be unusual for you to be shown. One that starts within 3 days of something big, like a presentation or an exam, is always shown. It says you logged less, never that you felt bad.',
      'If you rate your mood differently after 10 PM than by day, Mind says so, with both side by side.',
      'Bedtime, waking and sleep are now only compared with moods you rated during the day. A rating made while you’re up late can be about being up late, so it was making late nights look worse than they may be. The ratings themselves are all still there.',
      'Both are drawn like the rest of Insights: as the mood they’re about, in its color. The quiet one is your last mood’s cloud, faded.',
    ],
  },
  {
    date: '2026-12-29',
    summary: 'A “no idea” answer is no longer a task’s name',
    changes: [
      'When Bloom asks what you were using an app for and your answer names nothing, like “no idea” or “not sure”, the time goes on your day under the app’s name. It used to become a finished task called that.',
      'It’s also never offered back to you as an answer. Anything that names something stays exactly as you typed it.',
    ],
  },
  {
    date: '2026-12-29',
    summary: 'Start now, End now, Start after last and End before next are always there',
    changes: [
      'Start after last and End before next were missing whenever you added a task. All four are now under or beside Start and End on every task, new or not. One fades when there’s nothing for it to use, like no task before this one.',
      'End now and End before next work before you’ve picked a start or a length. Tap End before next and Start after last, and the task fills the gap between the two.',
    ],
  },
  {
    date: '2026-12-29',
    summary: '“Nothing recorded for songs” is gone',
    changes: [
      'With the layers open, a label sat over your day to say a layer had nothing in it. It’s gone for songs, apps and places. An empty layer just isn’t drawn.',
    ],
  },
  {
    date: '2026-12-29',
    summary: 'When to leave, from how long it really takes you',
    changes: [
      'Bloom now works out how long you normally take between places from your phone’s check-ins, door to door, with the parking lot, the bus and the walk in it. It’s the middle one of your trips over the last two months, and it needs at least three.',
      'Before something with a set time, you get a notification like “You have Lab Meeting at 9 AM. It normally takes you 23 min after leaving your apartment to get there.” It comes 15 minutes before you’d need to leave.',
      'It’s only sent if your phone’s last check-in was still at the place you’d be leaving. A meeting inside Work counts as being at work, except on a remote day or when its name says Zoom, call or chat.',
      'Your other alerts are the same as before. The first one of these hasn’t arrived on your phone yet, so that part isn’t confirmed.',
    ],
  },
  {
    date: '2026-12-29',
    summary: 'Attractiveness is neutral, and both physical and mental',
    changes: [
      'A condition could only be Negative or Positive, and Physical or Mental. Now there’s Neutral between the first two, and Both beside the others.',
      'Attractiveness is set to Neutral and Both. Its 1 to 10 reads Barely there, A little, Some, A lot, Most it gets, in your theme’s colors.',
      'Any other condition can be changed too: Wellness → Conditions, then the pencil on it.',
      'For a neutral one, Insights goes by the number you gave it, beside your mood, energy and the rest. It isn’t counted as a good or a bad condition. It takes at least 10 days with a rating before it can say anything.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Tomorrow’s path shows what’s inside your blocks',
    changes: [
      'You asked where a meeting was on goodnight’s page of tomorrow. Bloom ticks what’s inside a time block for you, and it was doing that for days that hadn’t happened yet, so this page took a meeting inside Work as already done and left it out. Only the blocks were showing.',
      'Now it’s there, at its time. Good morning’s What’s ahead had the same mistake and has the same fix.',
      'It’s still seven circles at most: exams and appointments first, then anything with a set time, a person or a place, then your blocks, then the rest.',
      'Checking on a condition also waits until a meeting inside Work is over. It was missing those for the same reason.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'A dragged photo sits by its own step, and isn’t doubled',
    changes: [
      'With a task’s steps open, a photo or food you put on one of them now sits on the line right beside that step. Folded, it’s at the task’s start, as before.',
      'The set-out clothes were on the line twice. Dragging the photo to the step moved it to tomorrow, but the save put the first one back, because your account keeps the same details in a different order and that looked like a change from another device. The save no longer goes by order, so anything taken out stays out, and the second photo is gone.',
      'What you’ve just logged hovers over the blob again. The dragging update earlier tonight had stopped that.',
      'Looked at in a test copy at phone width. Not tried on your iPhone.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Your clothes are drawn as what they are',
    changes: [
      'A turtleneck was drawn as a plain long-sleeve top and dress pants as plain pants, because those were the only shapes Bloom had. Now there are also turtlenecks, dress pants, jeans, leggings, tank tops, hoodies, cardigans, button-up shirts and blazers.',
      'A new photo is read for those, and named that way.',
      'Clothes you already had whose name says it, like leggings or jeans, are redrawn too. For any other, tap it and pick its shape.',
      'All of them are drawn laid flat, with no one in them.',
      'They look the same everywhere your clothes are drawn: on a task, goodnight, good morning and your wardrobe.',
      'Looked at in a test copy at phone width. Not tried on your iPhone.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'A time block always holds its tasks',
    changes: [
      'You asked why Night routine wasn’t around its own tasks. The evening had slid 4 minutes, and Bloom dropped a block’s whole arrangement if its start was off by even a minute. The same happened if one task in it was moved, made longer or taken off the day. It was every block, not just this one.',
      'Now when a block moves, its tasks come along. If one of them has its own time, the block stretches to reach it, so that night reads 9:24 to 11:39 with both tasks inside.',
      'A task made longer pushes the next one along. One moved more than half an hour away from the block, or taken off the day, leaves on its own, and the rest stay in.',
      'The “Its scheduled start changed” note under Components is gone. Today, Calendar and reminders all follow the same rule.',
      'Looked at on Today in a test copy at phone width. Not tried on your iPhone.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Drag a photo or food from the line onto a task or a step',
    changes: [
      'Press and hold a photo or a food on the line, then drag it onto a task, a step, or a step inside a step. The one it will go on lights up. It shows there the way food does, and food can be dragged the same way.',
      'What you drag it onto says what it was for, so clothes have no label to pick, and “Got dressed” is gone. Clothes on no task just show their time.',
      'Once it’s on a task, it sits on the line at that task’s time, and moves if the task moves. Everything else stays where it was logged. On an Anytime task, which has no time, it stays at its own.',
      'Drag it to another task to move it, or off every task to take it off, and it goes back to its own time. Each has Undo.',
      'Clothes put on a step about setting out tomorrow’s clothes become tomorrow’s outfit, not today’s, so goodnight’s clothes page opens with them already in it.',
      'Looked at in a test copy at phone width. Not tried on your iPhone.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'The two white up arrows, and more on splitting around an appointment',
    changes: [
      'You asked what the two white circles with up arrows were. Both folded the same block: one sat on its header, and the other was a second copy at the bottom of it. The bottom one is gone, on every block. The one on the header still folds it, and unfolds it.',
      'The split that went live earlier today didn’t work for the task in your screenshot: a task with the whole appointment inside it was still drawn as a box around it. And drawing any split could make Today fail to open. Both are fixed: it is two parts now, with the appointment on its own between them.',
      'A task split around an appointment now has a quarter hour free on each side even when the appointment has no place saved. Before, it stopped right as the appointment began.',
      'If you start the task at another time, or the appointment moves or comes off the day, the two parts follow. If they no longer overlap, it’s one task again.',
      'That free quarter hour doesn’t ask you to fill it any more, and “Time to wrap up” comes when the last part ends, not in the middle of the appointment.',
      'Looked at in a test copy at phone width. Not tried on your iPhone.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'A long task splits around an appointment, with room to get there; a Shower ticked inside Wind down counts',
    changes: [
      'From your bug doc: a task “cannot coexist with a doctor appointment. It needs to have something that lets it smartly split up with room to spare”, and on Dec 28 a three-hour task of yours had slid four minutes onto a fixed appointment, with no travel time left. Now a flexible task that would run into something fixed ends before it, with time to get there (the trip between their places when both are known; a quarter hour when only the appointment is somewhere), and the rest of it comes right after, with time to get back. Today draws the two parts of the one task, and one line says so (“Dentist is at 1:00 PM, so Read the paper pauses at 12:45 PM and goes on at 1:45 PM”), with Undo and Okay. Undo makes it whole again where it is.',
      'The cues settle it, so nothing is asked: a task of your own that is an hour or more, with at least half an hour of it before the appointment, is split. A trip, a meal, a dose, a hands-on lab step, a block, something under an hour, or something with someone isn’t, and goes whole to after it, as before. Only a trip to a fixed thing (the walk to coffee) still stays timed to it.',
      'The same when an appointment is added on top of a long task you had planned, and once for today’s plan as it is: the task sitting across Monday’s appointment is split in place when you open Bloom. The appointment itself was never moved.',
      'The Shower you ticked inside Wind down on Dec 27 came back for Dec 28, because the step it was ticked on was no longer in Wind down’s saved steps and Bloom only counted the tick while the step was there. Now a tick on a step added from the inventory counts whether or not the step is still in the list; a step with the same name as a repeating task is that task, so done as either, both count from then; and a step that repeats every few days counts from the last time it was done, like the task would. The Shower is next on Dec 29, in both.',
      'A Save in the task sheet no longer takes off a step it never showed (one added from another screen, or on another phone, since the sheet opened). That is the most likely way the step went; it isn’t certain.',
      'Unit tests for each rule, the full test run and the build. The split line was not looked at on your iPhone.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'A component you add to a repeating block stays on the days after',
    changes: [
      'You added Take meds to Night routine on Dec 26 and again on Dec 27, and on Dec 28 it was gone again (“I JUST ADDED the MEDS COMPONENT YESTERDAY”). Your account has both nights saved, each for that night only, and nothing kept for the nights after. The “This and future days” box live on Dec 27 did nothing when ticked after a component was added, and the fix that replaced it with a question on Save came that night, without carrying over what you’d already arranged.',
      'Now a component you pick for a repeating block is kept for the days after the moment you pick it, as it was meant to on Dec 17: “Changing them changes that day and the days after.” Nothing is asked. A day you already arranged or cleared keeps what you did. Taking every component out stops them coming back.',
      'A block you arranged by hand before this, with nothing kept for its days after, gets that arrangement back when you open Bloom: the last night you arranged Night routine is what tonight and the nights after get, Take meds at the start and Wind down half an hour in. If you’ve already checked off your meds when you open Bloom tonight, tonight is left as it is and it starts tomorrow.',
      'Save no longer asks “on which days?” about components. For anything else you change on a repeating task it asks as before.',
      'Checked in a test copy, from a saved night like yours. Not tried on your iPhone.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'No rows under a task that you can’t make: a name nothing filled, a walk Bloom logged twice',
    changes: [
      'You circled two rows under Walk/Jog, “MCAT morning walk · during this · shows here once it is logged” and “Walk · meanwhile · 10 min”, against its steps: “there’s no way for me to make those first 2 tasks in the app”. Right. Neither was yours.',
      '“Walk” was logged by Bloom from your phone’s check-ins at 8:40, a 10-minute walk seen from 7:54, while the Walk/Jog you had planned at 7:47 for 30 minutes was already ticked. Now a walk the phone sees while something you planned on foot is on (walk, jog, run, hike, by its name; at least half of it inside) is that task, and no second one is made. What the phone saw still goes in the time log. The “Walk” from this morning is still on your day: hold it to take it off.',
      '“MCAT morning walk” is a name saved on Walk/Jog by the old “Happens during this” row, which you had replaced with Components. On the day it held a place inside the walk for a task of that name, struck through as soon as the walk was. Now a name nothing has filled shows nothing. A task with that name still sits inside the walk when there is one, and the name can be taken off under Components in the task sheet.',
      'Unit tests for the walk rule, the full test run and the build. Not looked at on your iPhone.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'The Assistant’s missing-date warning is short',
    changes: [
      'When the Assistant isn’t sure of a date, it says “Which day?” or “Pick a day”. Tap it to set the day. It doesn’t show a guessed day beside the question.',
      'A new look for the rest of the Assistant was live for a few minutes and is taken back out.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Focus: name, move and change steps the way the task sheet does',
    changes: [
      'You said the Focus screen should work like the task screen for naming, moving around and editing tasks and subtasks. In Focus you could drag steps and add one inside the step you were on; for anything else you had to leave for the task sheet.',
      'Now every step in Focus, and every step inside one, has the same ⋯ as the checklist on Today: Rename, Set time, Move out (a step inside one becomes a step of its own), a step inside it, and Remove. Nothing new was drawn for it: it is Today’s ⋯, on the Focus rows.',
      'Rename turns the name into a box to type in. Enter or tapping away keeps it; Escape leaves it. The step keeps its ticks and times, and the new name shows in the task sheet, on Today and on later days of a repeating task (the same words under the same step in a one-day copy change too). Undo puts the old name back. It isn’t asked about per day: a name is the step’s. For one day only, the task sheet’s Save still has “This one only”.',
      'Under the list there is a “+ Add …” line, like the task sheet’s, for a new step after the last one. On a repeating task it asks Just today or Today and later days, as adding a step inside one already did.',
      'Rename is in the ⋯ on Today’s checklist too, so it works in both places. Dragging a step in Focus is as it was.',
      'Looked at in a test copy at phone width. Not tried on your iPhone.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'The words of a step inside a step can be changed in the task sheet',
    changes: [
      'A step’s words in the task sheet are a box you type in. A step inside one (Floss under Dental hygiene) was plain text, so nothing happened when you tapped it (“Why the fuck can’t I edit the text within the sub sub tasks???”). It has the same box now.',
      'Save keeps the new words and, on a repeating task, asks which days like anything else in the sheet: just this day, or this and later days. The same step on the task’s other days changes with it. A step with the same name in another routine (Floss under Wind down’s Dental hygiene) is left as it is: rename it there if you want it too.',
      'Tapping the words no longer ticks the step; its box does, as with a step. A press on the words still lifts the row to drag it; once you’re typing in it, a hold picks words.',
      'Looked at on a phone-sized screen: a step inside a step typed over, saved, and there with its new words when the task was opened again. Not tried on your iPhone.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'No “Walk Prince starting now” while you’re still in Rise and Shine',
    changes: [
      'You were on Dental hygiene in Focus, four steps to go, and your phone said “Walk Prince starting now”, then “Rise and Shine finishing now. Time to wrap up.” (“I’m still clearly not able to do that or wanting to do that yet”). This morning it sent four of those: Walk Prince in 15 min, in 5 min, starting now, and the routine finishing. All from the plan, none from what Focus could see.',
      'Now, while Focus is timing a task (or a task with no end is running), Bloom reads it as still going: it ends when the steps left would be done, or now at the soonest. Nothing is said about it, or about what comes after it that day, until it’s done. Things with a fixed time (a meeting, a class) still get their alerts.',
      'What it runs into moves along behind it, the way the evening follows Work when Work runs over: Walk Prince goes to just after the routine, in five-minute steps, and anything that would then run into Walk Prince goes after that. Nothing else on the day moves, nothing is asked, and nothing moves earlier. Then the alerts come at the new times: finish the routine at 7:41 with Walk Prince at 7:45 and you get “Walk Prince in 4 min”, then “starting now”.',
      'Once a task has run twice its length (half an hour over at least), Bloom stops reading it as under way and the plan speaks again. If Bloom is put away mid-task, the hold lapses after a quarter of an hour.',
      'Also: opening Bloom a few minutes before a task that had two heads-ups waiting said it twice (“in 4 min”, “in 4 min”). It says it once.',
      'Not tried on your iPhone: that the pushes stop arriving. The queue Bloom writes for them was checked in a test.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'An order you keep for later days reaches the same step in your other routines',
    changes: [
      'Rise and Shine and Wind down each have a Dental hygiene step, and each one holds its own Floss, Brush teeth, Mouthwash and Tongue scrape. Moving Brush teeth up in one left it last in the other.',
      'Now, when you keep a new order for today and later days, in Focus or with Save in the task sheet, every other step that holds the same things takes it too. The Undo line says where else it went (“In Wind down too.”), and one Undo puts everything back.',
      'Just today still changes only the task you’re in. Not tried on your iPhone.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'A step you typed is saved, even if you didn’t tap Add',
    changes: [
      'In a task’s sheet, a step still in the “add a step” box was dropped when you tapped Save, because only Add or Enter put it on the list. Save now puts it on the list first, then saves. Focus now already did this.',
      'It works for one-time tasks, repeating tasks (just this one, or all of them), saved tasks, and a step typed inside another step. If a save fails and you try again, the step is there once, not twice.',
      'Not tried on your iPhone.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'The pattern card: no white box, real words, and the top of it opens',
    changes: [
      'You said of the “Maybe …” box on a pattern: “That white bubble is obtrusive and the text looks shit”. It was a plain white pill laid over the picture. It is now a quiet small line under the picture, in the card’s own muted color, with the word, a small picture and the name only. The open card still says the whole of it.',
      'A result that is one of the new columns had been labelled by its key (“More on:Body: …”). It now has its own words: “More time on Body: …”, “Rated music higher”, “‘Lifted my mood’ less often”, “More caffeine”, and so on, with your names as you wrote them. A long label gets a slightly bigger picture and smaller type instead of spilling.',
      'You said: “I can’t tap people either”. The thing a card starts from (People, a place, a task) was a heading. It is now a button: tapping it opens the strongest pattern under it, with its days and what else was going on, and tapping again closes it. The same at the start of a chain.',
      'A goal’s minutes are drawn as that goal, and each new column has a picture of its family: headphones for music, a fork for food, a runner for moving, a book for study.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Insights stopped making Bloom stutter',
    changes: [
      'You said: “BLOOM IS SUPER JITTERY … ITS LAGGING SO BAD”. It was the last change. With every record now read, the search for patterns took about ten times longer, and it was being run again every time anything on the screen changed, on the same thread that draws it. Sorry.',
      'The search now runs in the background, off the thread that draws the screen, so Insights can take its time without anything else waiting on it. The last result stays up until the new one is ready.',
      'It is also much shorter: a pair whose difference is too small to ever be shown isn’t put through the shuffle test any more (it still counts as one more thing tried), a family of named columns (each song effect, each goal’s minutes) adds at most its six most-recorded names, and a phase you named is read as a condition of the day, not as something a day leads to.',
      'An empty field no longer counts as a change, so the patterns aren’t worked out again for nothing.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Insights writes the lines behind your medal',
    changes: [
      'You said of the lines at the end of the night: “crappy ending messages”, and that Insights should help. Now a tap on the medal by the fire says only what was news about that day beside your other ones. For example: “You rated your mood higher today than any day since December 9.”, “Your mood was at its best at the end of the day.”, or the most time on a goal in a while.',
      'When one of Insights’ patterns has held up on new days and the day had that in it, it can say so there. None of yours has got that far yet, so you won’t see one at first.',
      'The count of what you ticked is gone from there, and so is “Everything you planned is done.” by itself. It’s said from two days in a row. A low day isn’t brought back up. On a day with nothing that stands out, it says where the most time went, or nothing.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'One calendar and one time wheel, everywhere',
    changes: [
      'Picking a day opens Bloom’s calendar right there, and it reads “Sun, Dec 27” instead of 12/27/2026: food, Events, when a repeat starts and ends, Records, Insights, the Assistant, and spreading tasks out in Calendar.',
      'The phone’s own date and time pickers are gone from Bloom. Meds, sleep times and the Assistant use Bloom’s, too.',
      'A task’s own date and time look and work as before.',
      'The time wheel in a task’s sheet was see-through, with other words showing behind it. Now it’s solid.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'The campfire stays whole when you touch it',
    changes: [
      'You said: “This happens when I scroll in the campfire”, with a picture of the scene missing its trees, fire and grass. A finger on the campfire was scrolling the Today page underneath it, and on the phone that took the scene’s picture with it.',
      'Nothing behind the campfire, good morning or goodnight scrolls any more, and a finger on the campfire moves nothing. A tap still wakes it, and Open Bloom still opens Bloom.',
      'The scene is also redrawn only when the screen really changes size, and the old picture is let go of first, so a phone has room for the new one.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Look back is gone, and the timeline tap always answers',
    changes: [
      'The Look back line on Today, and the box it opened, are taken out. Tapping the line at the side of the timeline has the same purpose and does it better: tap the time you mean, on any day, or hold and drag for a stretch.',
      'Notes you saved in Look back aren’t deleted, but there’s no longer a page that shows them. A mood or energy saved there still counts in Insights.',
      'Tapping that line did nothing for about 8 seconds after you closed a mood sheet, while its small picture was in the corner. Now it opens right away.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Goodnight briefs tomorrow, the fire keeps the day’s synopsis behind the medal, and the campfire’s sound on an iPhone',
    changes: [
      'Goodnight didn’t brief you on tomorrow: after the clothes it only had a small line with the first thing. Now tomorrow has the same page the morning has for today: the path of beads, one per thing, tap one to read it, with the first thing, anything big, a busy run and free time. Settings → Morning & night → Goodnight → Tomorrow’s day turns it off.',
      'At the fire, “You got to Breakfast, Grit and 11 more.” and “You logged Car ride.” were lame, and the second was Bloom’s own place-log said back as yours. Neither is read out now. The day’s little synopsis is behind a tap on your medal where it hangs by the fire: how many you ticked beside your usual (the 4 weeks before, on days you ticked something), where the most time went, and, when everything planned got done, how many days in a row. Tap anywhere to put it away. The medal isn’t explained: its symbol is its own.',
      'The fire’s sound on an iPhone: the phone’s ring/silent switch mutes the kind of sound Bloom plays, so a silent track now loops beside the fire while the sound is on, the usual way round that, and the sound is woken by the tap itself. It stops with the fire’s sound, so your music isn’t held off. Not tried on your phone; if it’s still quiet, check the switch on the side and the volume.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Insights reads everything Bloom keeps',
    changes: [
      'The patterns in Insights now read every record Bloom has, not only the phone, moods, tasks and weather. New in the day table: the stars and effects you give songs (soothed, lifted, agitated…), songs you tagged manic or depressive, the days you named yourself, how far your timed steps ran over their plan, minutes worked in Focus and how many pauses, time in Bloom, calories, caffeine and added sugar from the food log, money out from Records, days off and remote days, minutes on the move and on foot, timed study, minutes on each goal, and how full the moon was.',
      'Your own bed and wake times for a night now stand in for what the phone showed, in the patterns too.',
      'Each new thing is tested like the rest: a difference has to be big enough and hard to get by shuffling the days, and nothing is said until it holds up on new days. Something unrecorded stays unknown, never 0, and a number from a log is said as “recorded”.',
      'There is now one list of everything Bloom keeps about you and what Insights does with each thing, or why it leaves it out. A test fails when something is saved and not on the list, so nothing gets missed again.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'The last step in Focus finishes the task, and a task you’re still on isn’t ticked by the clock',
    changes: [
      'Tick the last step in Focus and that’s it: the ring closes and spins, the task is ticked and ends now, and Focus closes to Today, where the task shines and its coin goes in the jar. No Mark done to tap after. Exit during the spin leaves it open.',
      'Wind down at 11:32 PM, 3 of 5 steps ticked, read as 10:00–10:35 PM and done: Bloom had ended it where its steps’ times added up to, and the clock ticked the routine. Now a task you’ve begun and left with steps open runs on to now, as far as the length it was given, and stays open.',
      'The clock never ticks a task whose steps are partly ticked, on any day. It waits for your tap: one for done, two for “Didn’t get to it”.',
      'A repeating task with no end time that you’ve started (Start now, or timed in Focus) runs until you tick it, like a one-off with no end, instead of shrinking to a dot.',
      'Focus’s “Planned” line says 12:10 AM for a task that runs past midnight, not 11:59 PM.',
      'The finished ring’s spin is drawn by a plainer route, and pulling down at the top of Focus no longer moves the page behind it. One of these may be the black box after scrolling up; it couldn’t be made to happen here, so say if it comes back.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'No more of the phone’s own “Are you sure?” boxes, anywhere',
    changes: [
      'You said it on the Thoughts page on Dec 27: “LOOK AT BLOOM AND HOW IT HANDLES DELETING”. That was fixed there and nowhere else. Records, Saved tasks, Papers, Versions and Connections were still using the phone’s pop-up. Now none of Bloom does, and a test keeps it that way.',
      'Records: hold a folder, a category or a person to show the ×s, or tap its own ✕. It goes at once, with Undo. Deleting a folder or merging two folders has Undo too, and puts everything back: the entries, the people and the labels that filed into it.',
      'Records: Rename happens in place. The name turns into a box you type in; Enter or tapping away keeps it, and a new person from the entry form is typed the same way.',
      'Saved tasks: the Delete inside a saved task no longer asks first. It goes with Undo, like deleting from the list did already.',
      'Papers: hold a paper on the shelf to show the ×s. Inside a paper, Delete paper and a figure’s Delete take a second tap, “Tap again to delete”, because the audio and figures can’t come back.',
      'Versions: Restore takes a second tap instead of the phone’s question. Replace link in Connections does the same, and Forget them (remembered places) has Undo.',
      'When a link can’t be copied to the clipboard, it shows in a box you can copy from, not in a pop-up.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Restart a step’s clock in Focus, and “Not yet” restarts it too',
    changes: [
      'In Focus, the small ↺ under the clock restarts the step you’re on from 0:00. Undo puts its time back.',
      '“Not yet” to “Are you flossing right now?” now restarts that step: the time it had run is forgotten and its clock waits at 0:00, saying “not yet”, until you start it: Start on that check-in, Yes to the next one, a tap on the step in Focus, or opening Focus again.',
      'The 0:43 on Dental Hygiene right after the shower was time Focus had counted on Floss, its first open step, while Shower was being added from the side tab. That stays as it was: the first open step is timed from when Focus opens, and tapping another step moves the clock to it. ↺ is for when that time isn’t yours.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Bloom keeps your pauses in Focus, and knows Khan Academy is Khan Academy',
    changes: [
      'A finished task with pauses in it now says how much of it you worked, after its times: “8:31 – 9:34 PM (1h 3m) · 48 min worked”. Yesterday’s “shows how long it took” counted the pauses as work.',
      'Pauses are kept for good and on all your devices. They used to be gone the next day, and since last night’s update, as soon as you finished. If this phone still has some from yesterday, they’re kept too.',
      'Insights counts the time you worked, without the pauses. After 3 pauses, Mind → More says how many there were, about how long, and which sites or apps were on around them more than while you worked.',
      'A task named for a site is matched to it, so Insights can say how much of Khan Academy MCAT Prep had Khan Academy on. Videos playing inside a page there count as Khan Academy, not YouTube. That’s likely, not certain, and it says so.',
      'Something checked off twice for the same day counted twice in Insights. Now it counts once.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Things from the side tab in Focus remember their place',
    changes: [
      'Drag Shower, or anything else you added from the tab on the left, to where it goes. The next time you add it, it goes there by itself.',
      'Bloom doesn’t ask which days that’s for any more, as it’s only in your steps on the days you add it.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Feelings stay in their folders, and Bloom won’t restart while you’re in the middle of something',
    changes: [
      'Folders you made for feelings were saved, but Bloom left them out when it opened again. The next one you moved then saved over them. That was a mistake in the new folders, and it’s fixed.',
      'Bloom restarts itself when there’s a new version. It did that while you were grouping. Now it waits until whatever you have open is closed.',
      'The first time it opens, Bloom looks in this phone’s version history for the folders you lost, and puts back any feeling that isn’t in a folder now. What you’ve grouped since stays as it is. Undo takes them out again.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'A finished task stays finished, and shows how long it took',
    changes: [
      'Finishing something in the first seconds after opening Bloom could make it look not done again. Bloom was still loading your day, and drew the older version over your check mark. The check mark had been saved. Now it stays, and so does anything else you change while it loads.',
      'Mark done, and the circle on a task you started, now end the task when you finished it. Started at 8:31 and done at 9:34 says 8:31 – 9:34, not the 9:30 it was planned for. One Undo puts back both.',
      'A repeating task changes for that day only. Fixed times and components of a block keep their length. So does a task that ran far past its end, since it was probably just left running.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Drag steps into another order in Focus',
    changes: [
      'In Focus, hold a step and drag it up or down. The ones inside a step (Floss, Mouthwash) move the same way, within that step.',
      'The task’s list on Today follows, and so does the order Focus goes through them.',
      'If it repeats, Bloom asks under it: just today, or today and later days. Leave that alone and it’s just today. Undo or Cancel puts it back.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'The coin you pick counts for similar tasks, and all five are there',
    changes: [
      'Tap a coin in the jar and you can pick any of the five, drawn as they are in the jar: copper, silver, gold, rose gold, and opal, the rainbow one. Before there were only three circles.',
      'What you pick was already remembered, but only for a task with exactly the same name. Now it also counts for similar ones: what you picked for Khan Academy MCAT Prep goes for MCAT study too. If one is off, tap its coin and pick, and that always wins.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Feelings go in folders again, as plain clouds',
    changes: [
      'Hold a feeling and drag it onto another to make a folder, or onto a folder to put it in, the same as your conditions. Tap + for a new feeling or folder.',
      'Every feeling is now the same cloud, the one you picked for your mood, with no face. Only its color and its effect change: rain, wind, lightning or stars.',
      'Every feeling you added is still there, and so are any folders you had made.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Food icons can have a color',
    changes: [
      'Tapping the icon in the food log opens the same Color & icon picker your tasks have. The color shows on the timeline and under the meal’s task, and around the photo if it has one.',
      'Until you pick one, a food has its own color: steak is red-brown, broccoli green, tomato soup red. It works for everything you’ve already logged. One Bloom doesn’t know has your theme’s color.',
      'The next time you log that food, it starts with the same color and icon.',
      'Conditions use that picker too, so their color and icon are picked together.',
    ],
  },
  {
    date: '2026-12-28',
    summary: 'Feelings are back to how they were',
    changes: [
      '“What kind?” under a mood is the rows of pills again, everywhere you log a mood. Tap to pick, hold one to remove some, + to add your own.',
      'Every feeling you added is still there, and nothing you logged changed. Conditions are still bubbles in folders.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Log time so far logs what you did',
    changes: [
      '“Log time so far” and “Log what happened” on a break opened the mood sheet. Now they open the normal add sheet, already set to that stretch, with Saved tasks at the top. What you save is checked off.',
      'Tapping the length of a break does the same. Moods are still in the blob, or hold the line beside the timeline at the time you mean.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Components: one question about which days, on Save',
    changes: [
      'The “This and future days” box under Components is gone. Save asks which days, the same as for anything else that repeats: just this event, or this and all future ones. The box also did nothing if you ticked it after adding a component.',
      'On later days each component keeps the time it has in the block, so Wind down stays at 10:00 instead of moving up to right after your meds.',
      'If nothing changed, Save just closes.',
      'The empty “How did it go?” box is gone from every task. The blob is what asks that. Anything you already wrote, a mood or a photo still shows on that day’s task.',
      'A long list of reminders wraps inside its row, and no longer pushes “Remind me” out of sight.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Focus Now works on a task with no end time',
    changes: [
      'A task that’s running with no end time, like Khan Academy MCAT Prep, has Focus Now on Today and in its sheet. Focus counts up from when the task started, the same time Today shows.',
      'If you pause it there, Today says Paused and the time holds still. Mark done and End now both end it at that moment.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'The end of the day is never hidden behind the coin jar',
    changes: [
      'The box of finished tasks behind the jar was sitting on top of the last thing on Today. A folded block is only one row, so Night routine, with Wind down and Take meds inside it, was completely covered and looked deleted. Now the page always leaves room for the whole box.',
      'When you add something to a folded block, the block opens, so you can see it went in.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Insights tests everything you record, more strictly',
    changes: [
      'Every task, person, place, medicine, topic, feeling and condition with at least 5 days is now tested by itself. Before, only the few most common were. Your nights, exercise, time out, video, music and time with Claude or ChatGPT are also looked at as things that can follow from something else.',
      'The test uses the exact amounts, not just “more” or “less”, and takes out how the day before was going, since a low day often follows a low day whatever else happened. So fewer things will look linked when they aren’t.',
      'A link still can’t prove a cause by itself, and Insights won’t say it does.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Good conditions count in Insights as much as symptoms',
    changes: ['Healthy, Well-rested and any other good condition are now in the Body page, the last 28 days, what Bloom says about you, and the patterns. Good ones and symptoms are looked at separately, so you can see what goes with each.'],
  },
  {
    date: '2026-12-27',
    summary: 'Websites off on your phone isn’t a problem',
    changes: ['A device that has sent no websites for 8 days, while another still does, now says Off under Connections. Bloom no longer says it’s missing reports from it.'],
  },
  {
    date: '2026-12-27',
    summary: 'Insights reads more of what you already record',
    changes: [
      'Your conditions are now looked at beside mood, energy, phone time and the rest, both ways round and over the whole year. Before, only the last 28 days and the four most common were used.',
      'So are how long you’re away from home, how much was booked besides what repeats, and how many songs you played.',
      'A day Bloom can’t tell about is left out, not counted as zero.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Insights looks at what gets moved, the weather, and time with Claude and ChatGPT',
    changes: [
      'Tasks you skip, move, take off a day or delete are looked at beside your mood, energy and the rest, both ways round, and so is 3 days or more of that in a row. Duplicates and tests you cleared away don’t count, and an empty circle never does.',
      'Patterns are looked for with sun, warmth, and rain or snow, beside your mood, energy, body, phone time and what you get done. It starts from about the last 3 months and keeps each day from here on. Those first days are the weather around where you are now, even if you were somewhere else.',
      'Time with Claude and ChatGPT on your phone is looked at too, for how the day after goes.',
      'They follow the same rule as everything else there: only said when it’s more than luck. Turn Weather off in Settings, under Morning & night, and it’s left out.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Insights reads how you spend your time',
    changes: [
      'Mind says what took the most of your time in the last 7 days, what it was in the 4 weeks before, and what it was each month. It’s from the things you checked off that have a length, and time you logged.',
      'Your moods are set beside the tasks before them: things toward each goal, things with someone, and exercise you checked off. Before, only apps, music and exercise logged by hand counted. One shows up when it’s more than luck.',
      'Moods you kept on a task’s note or a journal entry count everywhere in Insights now. Most were being left out.',
      'Something rescheduled or skipped was counted as something you did. It isn’t any more.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Log things that just happen, and the blob checks on what’s still going',
    changes: [
      'Conditions have a Status switch. On, it keeps going until you end it, like before. Off, it’s logged once, at that time: a bowel movement, a nosebleed. It’s one mark on the timeline with no tail, and you can log it as often as it happens. The 1 to 10, note and photos are there either way.',
      'It remembers how you left the switch for each one, and a new one’s name can turn it off for you. You can also change it on the mark, for something from today.',
      'While a physical condition is still going, the blob thinks of its icon. Tap it, slide the 1 to 10 and save. Slide it to gone and it ends, with Undo. That works anywhere you see that slider for one that’s going.',
      'It asks two hours after at the soonest. It waits longer if that one usually lasts longer for you, if it’s staying the same, or if you close it with ×. It holds off during things with a fixed time, and asks about overnight ones after you’re up. Going for days, it’s once a day. Settings → Check-ins → Body checks turns it off.',
      'Food, outfits and other photos from the blob have a place for a note.',
      'Icons that sat too high in their circles are in the middle now, like the sparkle on a new condition.',
    ],
  },
  {
    date: '2026-12-27',
    summary: '“Got to”, not “finished”',
    changes: ['Checking off a deck doesn’t mean you finished the deck. Goals in Insights, and the end of the day, say you “got to” it now.'],
  },
  {
    date: '2026-12-27',
    summary: 'Insights uses your months of data',
    changes: [
      'Tap a goal in Insights and it also says how many days each month had something toward it, for up to the last 6 months, beside how many days you logged anything at all. The goal your work hours count toward leaves this out, as finished tasks alone would make it look much smaller than it is.',
      'Patterns are looked for across the last year now, not the last 4 months.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Start after last, End before next',
    changes: [
      'Two new links under a task’s Start and End. “Start after last” starts it when the thing before it ends, and keeps its length. “End before next” ends it when the next thing starts. If you just picked a length, that stays and the start moves instead, like End now.',
      'They work for any day, on any page. When there’s nothing before or after, the link isn’t there.',
      'A start time could show as 13:33:00. It shows as 1:33 PM now.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Good is green and Great is pink',
    changes: ['The two moods swapped colors everywhere: the clouds, the slider, the calendar, the charts, Insights and the campfire. Days you already logged show the new colors too. Their faces and shapes are the same.'],
  },
  {
    date: '2026-12-27',
    summary: 'Insights says less, and what it says holds up',
    changes: [
      'Patterns: Bloom compares hundreds of things, and a few always look linked by luck. It used to show those. Now it only shows ones that stand out from luck, and calls one checked only when new days back it up. Weaker ones are under More.',
      'Lately and long term are separate. “Usual” is the 4 weeks before, and it says how many days that’s from. Tap your mood, energy or body to see this month beside earlier months.',
      'Being on your phone at 3 AM no longer counts as waking up at 3 AM.',
      '“Often occur together” and “more often lately” need enough days to mean something. Feelings are counted by days, not by check-ins.',
      'Words like “time”, “feel” and “because” aren’t treated as things you write about, and “Rescheduled” isn’t a person.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'The blob asks about you',
    changes: ['When there’s nothing else to ask, the “?” can be something Bloom can’t work out, like who someone is to you or what you want out of a goal. One a day at most, not after a low mood, and × means it never asks that one again. Your answers are in Insights, under What Bloom knows about you.'],
  },
  {
    date: '2026-12-27',
    summary: 'Insights: a week means the last 7 days',
    changes: [
      'Goals put “This week” over goals you last worked on weeks ago. Now it only shows what you did in the last 7 days. The older ones are under More, with how long ago each was.',
      'Insights says “the last 7 days” instead of “this week”, because that’s what it counts.',
      'A task you check off late counts on the day it was for, not the day you tapped it. A task you deleted no longer counts as something you did.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'The ground under the coin jar is really ground',
    changes: ['The gray strip under the jar looked like water. Now it’s grass and earth, and it changes with the season and the weather: green in spring and summer, golden in fall, straw in winter, frosted when it’s freezing, darker in the rain, warmer in the sun, and leaning in the wind.'],
  },
  {
    date: '2026-12-27',
    summary: 'The weather gets in the coin jar',
    changes: [
      'The jar is open now. Rain, snow, leaves and petals that come down over it go in, and land on the coins.',
      'Water in the jar sloshes when you tilt the phone, scroll or tap it, and splashes when a coin drops in. It stays after the puddle outside has gone. When it’s deep enough outside, the jar floats and bobs.',
      'Snow heaps up in the jar and holds the coins. It slides when you tilt, melts to water when it’s warm, and settles on the rim. Outside, it drifts against the jar.',
      'Rain that hits the glass splashes and runs down it.',
      'Leaves build up from September to November, and petals from March to May, on the ground and in the jar. They float on water, blow about in the wind, and scatter when you tap.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'The popped-out box is in front of everything',
    changes: ['When you tap the box behind the jar and it pops out, nothing on the page is drawn over it any more: not the dashed line, the snow, the blob’s thought or the sidebar’s tab.'],
  },
  {
    date: '2026-12-27',
    summary: 'Finished Anytime tasks go behind the jar',
    changes: [
      'When you check off a task with no set time, it leaves the Anytime list at the top of Today and goes in a box behind the coin jar at the very bottom. The list at the top is only what’s left. The jar stands higher up now, in front of the box.',
      'Tap the box and it pops out above the jar. Then tap one to open it, or its circle to put it back at the top. Tap anywhere else and it goes back behind.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Today: the scroll button goes by where now is',
    changes: [
      'Scroll toward now, from above or below, and the small button takes you to now. Scroll away from it and the button takes you to that end of the day: the top when you’re above now, the bottom when you’re below it.',
      'Other days have no now, so there it’s just the top and the bottom.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Thoughts: the tape tilts less',
    changes: [
      'The tape on each notecard still leans left or right, but only a little, and some sit flat.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Thoughts: tap the tape to delete a note',
    changes: [
      'Tap a card’s tape to delete it. The tape peels off, the card fades, and the others move up. Undo puts it back. Notes have no × now; folders still do, when you hold one.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Thoughts: left, center and right',
    changes: [
      'There’s one more button at the end of the formatting row. It shows how the line sits, and each tap goes left, center, right. Select a few lines to move them together.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'No clouds in the sidebar’s night, and no hard edge',
    changes: [
      'The clouds are out of the night sky in the layers sidebar. It’s stars, the moon and the dawn.',
      'The top of the night fades in from see-through instead of starting at a straight line, and the dawn melts away slowly after you wake.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Thoughts: bullets, numbers, bold and the rest',
    changes: [
      'Tap the box on Thoughts, or open a note, and there’s a row of buttons: bullets, numbers, bold, italic, underline and strikethrough. Select words first, or tap one and keep typing.',
      'Lists are real bullets and numbers now, while you write and on the notecards. Typing “- ” or “1. ” still starts one. Enter carries it on, and Enter on an empty one ends it.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'The rest of the day is see-through in the sidebar too',
    changes: [
      'In the layers sidebar, the hours after now were still a solid strip. With nothing logged in them they’re see-through now, like empty hours in the past, and you can tap your day through them.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'A task’s pop-up fits the screen properly',
    changes: [
      'It stops below the clock now, so ⋯ and × aren’t blurred at the top.',
      'A long task name shows in full, on as many lines as it needs.',
      'Save stays at the bottom of the pop-up while you scroll, so it isn’t cut in half.',
      'The odd box around “Add subtask” is gone.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Thoughts: every notecard hangs its own way, and the tape peels',
    changes: [
      'Each card has its own lean, left or right, and its tape, in the middle, is at its own angle. A card always keeps the same one. When they’re sorted there’s cork between them, so tape is never stuck to another card.',
      'Hold a card and the end of every tape lifts up.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Thoughts: the notecards sort',
    changes: [
      'Newest, Oldest and My layout are right above the corkboard. They replace Board and Grid, where sorting only showed up once you were in Grid.',
      'It opens on Newest: straight columns with no notes on top of each other. It remembers what you pick, in folders too.',
      'My layout is the notes where you put them, untouched. That’s where you can drag them around.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Thoughts: the box you write in stays above the keyboard',
    changes: [
      'Tap “What’s on your mind?” and it moves up under the title bar, with Photo, the folder and Pin it all in sight. It was ending up behind the keyboard. Search does the same.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Hold to delete: a small ×, and the list stays put',
    changes: [
      'Holding a task in your Inbox puts a small × on the corner of its icon, in your theme’s colors, instead of the big pink box.',
      'The list doesn’t jump or squash the names when the ×s show. Done is in the same place as before, laid over the line above the list.',
      'It’s the same in every list where you hold to delete.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Inbox tasks open all the way, and clouds stay at the top',
    changes: [
      'A task opened from Inbox tasks on Thoughts was stuck inside the Inbox card, with its top cut off. It opens over the whole screen now, like it does everywhere else.',
      'Scrolling back up in any pop-up doesn’t close it any more. Swiping down still does, once you’re at the top and have stopped scrolling.',
      'The clouds stay just under the header, not down over the page.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Thoughts: deleting, folders and the corkboard',
    changes: [
      'Hold a note or a folder, on the Board or the Grid, and a × shows on each one. Tap × and it’s gone, with Undo. No more “Delete the folder?” box. A photo note comes back with its photos.',
      'Deleting a folder puts its notes on the board, and Undo puts them back in it.',
      '“‹ Board” stays at the top of the screen while you’re in a folder, however far you’ve scrolled.',
      'Search finds folders by name, with the notes in them. When you pick a folder for a note, you can type to find it, or name a new one right there.',
      'The corkboard is cork again, not blue.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Feelings are bubbles in folders, like your conditions',
    changes: [
      '“What kind?” under a mood works like the conditions below it now. Each feeling is its own cloud, bigger the more days you tagged it in the last 28.',
      'Hold a feeling and move it onto another to make a folder, or tap + and pick Folder. Bloom ticks what may fit, and nothing moves until Done.',
      'Tap a folder to open it, and tap outside it to go back. Edit list is there too.',
      'It’s the same everywhere you log a mood. You start with no folders, and what you already logged hasn’t changed.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Thoughts looks like the rest of Bloom, and works more like Keep',
    changes: [
      'Tap a notecard to open it. Its words, photos, Save, Mark done, Schedule, Folder and Delete are in there, so the cards have no buttons on them. A long card shows its start until you open it.',
      'The corkboard keeps its weave and depth, and the notecards are still taped up. The board, cards and folders are in your theme’s colors now and change with it.',
      'The board gets taller the more notes you have, so they don’t bury each other. They keep the arrangement you gave them, and you can still drag them.',
      'The writing box is one line until you tap it. Then photo, folder and Pin it show up.',
      'List is now Grid: two straight columns on the same corkboard.',
      'The paragraph of instructions at the top is gone.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Adding a condition or folder gets the whole pop-up',
    changes: [
      'The box for a new condition or folder opened underneath all the bubbles, where the keyboard cut it off. Now the bubbles step aside: you see the new one, its name, its color and Save, all above the keyboard. ‹ takes you back.',
      'Tap the bubble to change its icon. A new folder shows what Bloom thinks goes in it while you type its name.',
      'Adding a condition while choosing what goes in a folder used to throw the folder away. Now you come back to it, with the new one ticked.',
      'With the keyboard up, pop-ups from the blob leave more room at the top, so they stay clear of the clock.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Lists in Thoughts: Enter makes a new line',
    changes: [
      'Enter in the Thoughts box starts a new line now. Only “Pin it” pins the note.',
      'Start a line with “- ” or “1. ” and the next one starts by itself. Enter on an empty one ends the list. It works when you edit a pinned note too.',
      'The box grows with what you write, and a long list on the board isn’t cut off at the bottom.',
      'Scheduling a note with several lines names the task by its first line and puts the whole note in the task’s notes.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'The night lines up with your sleep, and empty parts of the sidebar are see-through',
    changes: [
      'In the layers sidebar, the night sky and your Sleep block are the same hours now. They go by the bedtime and wake-up you logged, or else by when your phone was put down and picked up.',
      'The whole time you’re asleep is night, with no blue in it.',
      'Past time with nothing recorded fades to see-through even when it’s short. Before, only long stretches did.',
      'The Sleep block says when your phone was down instead of “no sleep times logged”.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'No more gray block behind “Do this now”',
    changes: [
      'With the layers sidebar open, its background ran up behind “Do this now” as a solid block. The sidebar starts where your day starts now, with a rounded corner on the night sky, so nothing shows behind the cards above it.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Components on every task, and the task sheet matches the rest of Bloom',
    changes: [
      'Every task has Components now, new ones too, next to Subtasks, or under them once there are some. They replace “Show another task inside this one”.',
      'Add a component and the task becomes a time block by itself, with the components inside it. Take them all out and it’s a plain task again.',
      'On a new task, or from Calendar, Thoughts or your Inbox, Bloom saves the task first and then opens Today so you can tap what goes in it. It needs a name and a time.',
      'Anything you had set to show inside another task still does. It’s listed under Components, where × takes it off.',
      'The task sheet has the see-through boxes, soft buttons and theme colors of the other pop-ups. The top is still the task’s color, and × is at the top right.',
      '“How did it go?” uses your mood clouds.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Breakfast shows what you had, and better label guesses',
    changes: [
      'What you log as food shows on that meal’s task on Today, with its photo. It doesn’t matter which you logged first, or that the photo came before the task. Tap it to open it in the food log.',
      'Bloom guessed Meeting for Breakfast because of the September conference (“Check-In, Breakfast, and T-Shirt Pickup”). Now it goes by what you labeled that same title, and by your other meals, so Breakfast gets Health.',
      'When your past labels don’t agree, it leaves the label empty instead of guessing.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Medals keep their colors',
    changes: [
      'A medal is its day’s own color again. What you earned, copper up to stardust, is the rim around it.',
      'The deep, glowing look of the 13th and the 25th is for days when everything planned got done, or when you did well over your usual (moonstone and up).',
      'Platinum is icy and cut like a gem, so it doesn’t look like silver. Stardust runs from violet through rose to gold, with stars in it. Medals with an earned rim have no stripes.',
      'Medals from before the jar look the same as they did, and how you earn them hasn’t changed.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Today’s tasks first in Saved tasks',
    changes: [
      'In +, Saved tasks starts with what’s on today with no time yet, above everything saved. When you search, today’s matches come first too.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Drag steps inside a step',
    changes: [
      'In a task’s sheet, hold a step that’s inside another step (Floss, under Dental hygiene) and drag it up or down to change the order. Save keeps it, and Today and Focus follow the same order.',
      'On a repeating task, Save asks which days like it does for any change, so the new order can be just that day or every day.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Goodnight ends at the campfire',
    changes: [
      'The page with your day in floating pictures is gone. Goodnight starts with tomorrow and your clothes, and its last button is “Campfire” with an arrow.',
      'At the fire you get your medal first, then your day a line at a time, then “Sleep tight”. The medal goes to its stick by the fire. It moves along by itself, or tap to go on.',
      'Tap the medal while it’s up to change its symbol.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Tap the clothes to change them',
    changes: [
      'On tomorrow’s page at goodnight, tap any piece of the outfit and that category opens right under it. Tap something there to swap it in, or tap it again to take it off. The rest of the outfit stays. If you don’t touch it, you get what suits the weather, like before.',
      'Save tells you what the day will be like and what you’re wearing.',
      'Clothes are in categories: Tops, Bottoms, Dresses, Coats, Shoes and Extras. You can sort them by the weather, what you wore last, or color. Tap the pencil on one of your own pieces to say it’s something else, and it moves to that category.',
      'It works the same in the morning and on the day’s weather. Settings → Wardrobe has the categories and sorting too.',
      'The separate outfit page is gone, and so is the question about adding it. For more about the weather, tap the temperature.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'The blob’s thoughts are in front',
    changes: [
      '“Zzz”, “?” and anything else the blob is thinking now show in front of everything on Today. A photo or condition it was holding used to cover them.',
      'The thought stays right by the blob’s head, in front of whatever it’s holding.',
    ],
  },
  {
    date: '2026-12-27',
    summary: '“Not yet” gets a gentle reminder',
    changes: [
      'It says “Hey, you wanted to shower right now, right?”, with your nickname, the way you first wrote it, and nothing about how tired you are or which apps you’ve been in. If a show is on, it says the show can come with you.',
      'You can start it, take 10 more minutes as often as you like, or say Didn’t get to it. Late at night it just says “Bed instead?”, with Goodnight right there.',
      'Putting off a shower no longer mixes up with Later on Bloom’s other questions.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Swipe any pop-up down to close it, and tap to get it back',
    changes: [
      'Swiping down closes any pop-up, the task sheet too, and good morning and goodnight. A slow swipe works as well as a fast one.',
      'What you closed shrinks to a small picture in the lower left for about 8 seconds, the way a screenshot does. Tap it and it’s back as it was, with what you’d typed. Flick it left to be rid of it.',
      'It’s there when you close with × or by tapping outside, too. Checking off a task leaves it there. Tapping anything else lets it go.',
      'Swiping down on one of the blob’s questions leaves it for later. × still means don’t ask that one again.',
      'The task sheet no longer asks “Close without adding this task?”, since you can get it back.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Conditions are bubbles, and you can put them in folders',
    changes: [
      'In the mood sheet, conditions are bubbles like the ones on Insights. The bigger one is, the more of the last 28 days you logged it on.',
      'Tap + and pick Folder to make one and name it. Bloom ticks the ones it thinks belong, from their names and the colors you gave them. Change any of them. Nothing moves until you tap Done.',
      'Tap a folder to open it. Tap outside its blob, or ‹, to go back. What you picked stays picked, and its folder gets a ring.',
      'Tap and hold a condition to pick it up and move it, like an app on your phone. Drop it on another to make a folder, on a folder to add it, or off an open folder’s blob to take it out. While they wiggle you can rename the open folder, and ✕ on a folder lets out what’s in it. Tap an empty spot to finish.',
      'A new condition you add from inside a folder goes in that folder, in its color. Everything you already logged is the same.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Repeating tasks tell you when they’re ending',
    changes: [
      'Your default alerts include one at the end, but only one-time tasks ever sent it. Now repeating tasks do too: “Wind down finishing now”. Ones you’ve checked off stay quiet.',
      'When you change the order inside a block, its reminders move to the new times right away.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Pop-ups look like the rest of Bloom',
    changes: [
      'The titles are in Bloom’s own soft lettering. They were set in a font Bloom never loaded, so your phone was using a heavy one instead.',
      'The big dark bars are gone. Save and Edit are soft pills in your theme’s colors, answers are rounded to match, and the plain white boxes are see-through.',
      '“Got dressed” shows your photo bigger, with your clothes drawn beside it instead of listed in words.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Finish your day and the Zzz is there',
    changes: [
      'Once your night routine is done, or the last task of the day is, the blob thinks “Zzz” right away. It stays until you say goodnight or it’s time to wake up.',
      'If you finish very early, it waits until two hours before it would usually come (8:30 PM for a 7:00 morning).',
      'Something marked “Didn’t get to it” doesn’t hold it back. If your meds still need an answer, the blob asks about those first.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The Zzz comes on time',
    changes: [
      'The blob thinks “Zzz” 8½ hours before you wake, so 10:30 PM for a 7:00 morning. It had been waiting for your Sleep block, which starts at 12:10 AM.',
      'Your Sleep block and the bedtime reminders haven’t moved. If your bedtime is the earlier of the two, the Zzz comes then.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Condition sliders read right for every condition',
    changes: [
      'The slider is headed by the condition’s name, like “In pain · 7/10 · Really bad”. It used to ask things like “How strong is the in pain?”.',
      'New condition and Edit condition in Wellness have Negative and Positive now, like the one from the blob. Bloom picks from the name, and what you tap wins.',
      'Bloom gets names like “Pain free”, “Hydrated” and “Not rested” the right way round.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Bloom stopped asking what it already knows',
    changes: [
      '“How was last night?” is gone, and so is asking about being late. Bloom already had both. Late nights still count in your sleep and your patterns.',
      'A late night, a long video, coming back from the gym or being up past bedtime no longer get you a “How are you feeling?”, in Bloom or as a notification.',
      'It still asks how you are after a low mood, on a day with more than one rough thing in it, or when it hasn’t heard for three days.',
      'It doesn’t ask what a video or scrolling app was for, or an app you’ve given mostly the same answer for. For the rest, it asks twice a day at most.',
      'The time a night counts as late from is now in Insights → How you’re running → Settings → Sleep & evenings.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Every pop-up has the same buttons: Edit, Save and ×',
    changes: [
      '× at the top right leaves. The big button at the bottom is Save, or Edit where something is only being shown. Delete is small, under it.',
      'After a photo, the “Got dressed” and food cards have Edit and ×. Change, Undo and “It’s something else” are gone: Edit has the time, the clothes, and what the photo is of, all in one place.',
      'Close and Cancel buttons are gone from pop-ups. A question still has its answers, now drawn the same way in all of them.',
      'This covers photos, food, moods, songs, phone use, icons, alerts, moving tasks, routines, blocks, conditions, trackers, notes, papers, your wardrobe, the Assistant and the Thought journal.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'A task’s sheet and Today show the same ticks',
    changes: [
      'Open a repeating task and its steps are ticked the way they are on Today. Before, its main steps always looked empty there, and ticking one in the sheet didn’t count.',
      'Tick or untick a step in either place and it changes in both, right away. It’s the same from the Calendar.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Condition sliders don’t say “than usual” anymore',
    changes: [
      'Something good, like Calm, now reads Barely there, A little, Pretty good, Really good or Best it gets. Something like nausea reads the same, with bad for good: Pretty bad, Really bad, Worst it gets. “Average” under the middle is gone too.',
      'The slider and the saved card use the same words now. What you already rated keeps its number.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Bloom asks when you’re on your phone and it’s time to shower',
    changes: [
      'When the next thing is away from your phone, like Shower, Wash face or Laundry, and you’re still going between apps about 8 minutes later, you get one notification: “Are you showering right now?”, with your nickname.',
      'Tap it to answer. Yes leaves you to it, and Already did checks it off.',
      'Not yet gets a gentle reminder.',
      'Late at night it doesn’t point out that you’re tired or offer a quick version. It asks “Bed instead?”, with Goodnight right there.',
      'If a show has just been playing by itself, Bloom takes it that you’re showering with it on, and only asks after about half an hour.',
      'It asks once for each step and at most every half hour. Near bedtime, the bedtime reminder does this instead.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'A task you finish in Focus shines',
    changes: [
      'When Focus closes on a finished task, its whole box lights up in the task’s own color. Light crosses it and sparkles on the upper right corner, then a small star in the circle fades into your done icon.',
      'If the task is off the screen, Today scrolls to it first. If it’s in a folded block or routine, that row shines.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Un-ticking a task un-ticks its steps too',
    changes: [
      'Ticking a task ticks all its steps, but un-ticking it left every step ticked, so Wind down said 5/5 when you hadn’t done any of it. Now they open again with it, and so does anything inside them.',
      'A step you ticked yourself stays ticked. Undo puts it all back.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Tapping a condition opens its slider',
    changes: [
      'Tap a condition that’s going on, like Nauseous, and its slider opens right under it. What you slide to is saved on it. Before, a tap anywhere on it ended it. Now only “✕ end” does.',
      'Tapping its tile further down opens the same slider. To log a separate, finished stretch of something that’s still going, set the end time first.',
      'Wellness works the same way, in “Active right now” and on the Conditions tab.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Fewer bubbles off the blob',
    changes: [
      'There are never more than three now. Food and photo share one bubble. Tap it and the two come out of it.',
      'Sleep isn’t a button anymore. Near bedtime the blob thinks “Zzz”, and tapping that starts goodnight. To start it sooner, it’s in Settings → Morning & night.',
      'The cloud is the same. The campfire is still there at night only.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Questions come from the blob, and every sheet wears your theme',
    changes: [
      'What an app was for, being late, tasks left unchecked, a break, an easier day, meals, how you’re feeling and last night are all the “?” by the blob now, one at a time. They were lines on Today that each opened their own pop-up.',
      'They all open in the blob’s sheet. Tap outside to leave one for later, or × so it doesn’t ask that one again.',
      '“Want to wrap up your day?” is gone from Today, since the blob’s Zzz already does that.',
      'Every sheet has your theme’s colors, with the theme over the page behind it. They were plain cream, white or grey.',
      'Got dressed shows your photo bigger, with the clothes beside it.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Bloom knows a meds task by its name',
    changes: [
      'Name a task “Take meds”, “Morning pills” or “Take ibuprofen” and its Medication switch comes on by itself. An errand like “Refill meds” doesn’t count. Tasks you already have are included, and Bloom says so once, with Undo.',
      'The switch is still in More options. Whatever you set it to stays.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'The add line knows what the list is',
    changes: [
      'A list that’s all meds says “Add a med”, groceries say “Add an item”, and things to bring say “Add something to pack”. A mixed one says “Add subtask”. It’s the same in the task sheet, inside a step and in Focus.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Weekly, a week after the last one',
    changes: [
      'Weekly doesn’t need a day anymore. With no day picked, a step or a task comes back a week after you last did it and stays on every day until you do. Then it’s gone for a week, and so on. The red “Pick at least one day” is gone.',
      'To use it, open how often on a step, tap its day off, save, and pick “Apply to all events”. If it’s late one week, the next one counts from when you really did it. However many days it waits, it counts once, so Bloom asks about it once and not for each day.',
      'For a medication, the task says when the next one is on days it isn’t due, and “I took it today” is there if you’re early.',
      'It works for a step inside a step too.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Steps inside a step have their own Repeat',
    changes: [
      'Tap how often on a step inside a step (each med in Take meds) and pick Daily, Weekly, every 2 days and so on, the same as any step. On days it isn’t due it’s not on Today or in Focus.',
      'Their boxes and ×s look like the ones on the steps above them now.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Focus Now moves the task to when you start',
    changes: [
      'Tap Focus Now and the task starts right then and moves to that time, with no second Start now. If it runs into what’s after it, that moves along. One Undo puts it all back.',
      'Meds move too, and so does a task inside a block. Before, both stayed at their planned time. Something with a fixed time, like a class, still stays put.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Your meds question comes from the blob',
    changes: [
      'The meds card at the top of every page is gone. When a dose is waiting, the blob on Today thinks “?”, and tapping it asks, with the same Taken, Missed, Start now and Reschedule.',
      'Un-ticking a med asks there too, and so does why, after Missed.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'A meal you logged opens as logged',
    changes: [
      'Tapping a meal on your timeline used to open Log food again, with the box and a Save button, as if it wasn’t in yet. Now it says Lunch, shows everything you wrote, and says it’s logged and for when.',
      'Any meal can still be changed, however long ago it was. Tap the words, or the pencil next to them, and type right there. Tap the time to change that. Save changes only shows up once you’ve changed something.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Meds drop a coin in the jar',
    changes: [
      'Checking off your meds never made a coin, and neither did a task that waits until you get somewhere. Both do now, including the ones you already checked today.',
    ],
  },
  {
    date: '2026-12-27',
    summary: 'Steps: how often, steps inside meds, and checking them off',
    changes: [
      'The row of weekdays that opened under a step is gone. Tap how often on a step and you get the same Repeat choices a task has: Daily, Weekly, Monthly, Yearly, every 2 days and so on.',
      'It opens on the step you tapped, right under its name, not below the line like it belonged to the next one.',
      'Checking a step checks everything inside it: Take meds checks each med in it, on the day, in Focus and when you check the whole task. One you double-tapped keeps its dash, and Undo opens only the ones it checked. A step kept as its own dose, like a weekly one, is still checked by itself.',
      'A task’s steps fold up when it’s done. Tap the 2/2 on it to see them again.',
      'Medication tasks have “Add step inside” now, like every other task. So does the task sheet in Calendar and in Settings → Recurring.',
      'Until you change it, a step comes whenever its task does, and says so in the task’s own words. Steps you already kept to certain days are still on them.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The corner buttons are centered',
    changes: [
      'The small scroll button, ⋯ and + in the bottom right are centered over each other now. They were lined up by their right edges.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Pick the icon for what you ate',
    changes: [
      'Log food has the icon at the top, next to the title. Tap it to pick another, with the food ones first. The next time you log the same thing, it starts with the one you picked.',
      'You can pick one for a meal with a photo too. It shows on Today in place of the photo, and “Use the photo” puts the photo back.',
      'Bloom goes by the first food you wrote now. A soup or noodle word anywhere in the line used to win, so deviled eggs with a few spoonfuls of something else got a noodle bowl. The noodle bowl is only for noodles and pasta now.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'A photo button on the blob',
    changes: [
      'Tap the blob, then Photo, and pick one or a few. Bloom works out if it’s what you’re wearing, food or something else, and logs it at the time the photo was taken. If the photo doesn’t say when that was, it uses now, and you can change it.',
      'Clothes are logged as “Got dressed”, with the pieces it found added to your wardrobe. Several photos of the same outfit count once, and changing later in the day is kept separately.',
      'Food goes to your food log like before. Anything else is kept in your thought journal.',
      'They’re all on the timeline as small round photos. Tap one to see it, change its time or remove it. The card that comes up has Undo, and “It’s something else” if Bloom got it wrong.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Bloom opens at now',
    changes: [
      'Opening Bloom puts Today at the current time, in the middle of the screen, instead of at the top of the page. The top is still there when you scroll up.',
      'It does the same when you come back after five minutes or more, even if you had left it on another day. After a quick look at another app, or with something open that you were filling in, it stays where you were.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'A block you didn’t get to doesn’t say done',
    changes: [
      'Morning said “done” with a check because its time was over, even after you marked what was in it as “Didn’t get to it”. A folded block goes by your answers now.',
      'If you didn’t get to anything in it, it has the dash and “didn’t get to it”. If you did some of it, or something in it is still open, it only shows its time. It says done when everything in it is done.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Dinner isn’t an exam',
    changes: [
      'The blob asked what score you got on “Dinner + MCAT dinner quiz” because it took any name with “quiz” or “MCAT” in it for a real exam. Meals, walks, tutor sessions and anything that repeats aren’t asked about that way anymore.',
      'It asks about the MCAT itself only when it’s on your calendar as the MCAT and it’s over, or once you’ve written that you took it.',
      'The date on that question was when you wrote the line under it, not when the quiz was. The day of the quiz or exam comes first now, and only words from the week before it are shown.',
      'A real quiz is asked about for two days at most, and an exam has to come up within a week, while you still remember it.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Good morning ends with your first task',
    changes: [
      'After the campfire and the morning pages, the last page is the first thing on your day, with “Start now?” Tap Start and it begins, and Focus opens on it. What comes after it moves along, with no question.',
      'To skip it, swipe down or tap the X. If nothing is due in the next hour and a half, that page isn’t there.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Morning at the campfire',
    changes: [
      'Good morning opens where the campfire was. The fire is down to ashes with a little smoke, the clouds are gone, and your medal board is still there. If you picked today’s outfit last night, it’s folded on the log.',
      'The sun is the real one. Before sunrise the sky is brightest where it’s going to come up, and after that it’s as high as it really is.',
      'After a night at the campfire, good morning still opens if you sleep past noon (up to 3 PM).',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'A late start moves the day, and nothing disappears',
    changes: [
      'When you open Bloom late, everything after Rise and Shine moves later by the same amount, not just the morning. Things with a fixed time stay, and so does bedtime (9 PM on), so Wind down doesn’t land on Sleep.',
      'It uses where you are. If you aren’t at work yet, Work moves too, and once you get there it goes by when you arrived. If you’re already there, nothing moves.',
      'If something lands on a fixed time, like a meeting, it goes right after it. Bloom used to take a walk or breakfast off the day for that.',
      'When Work runs late and your evening tasks wait until you’re home, you can see them on Today as faded pills, and so are ones that don’t fit before bed. Tap one to put it back. Repeating ones clear when the day ends; one-offs stay in Saved tasks.',
      'Rise and Shine is back on Dec 20 to 23, and Walk Prince on Dec 21 to 23.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Any task can go in any block',
    changes: [
      'Every task on your day can be picked as a component: Clock In, long ones, ones with a person or a place, ones with no time, ones whose time went by, even one that’s in another block.',
      'Any block can hold them, Work and a block you already started included.',
      'A fixed-time task goes in at its own time and the others go around it. Something you already did stays when it happened.',
      'Bloom doesn’t say there’s not enough room anymore. The block gets longer if it has to.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The blob gets curious about what you love',
    changes: [
      'When the blob has a question it’s a small ? next to it. Tap it and your normal menu opens.',
      'It asks what it is about something that made you happy, like snow, someone you were with, your cat or a song you gave 5 stars. That comes from your journal, sticky notes, mood check-ins, task notes and photos, and your words or picture are right there.',
      'What keeps coming up is asked about first. Once you’ve answered about something, it doesn’t ask about that again, and a place you close twice without answering is left alone.',
      'It asks at most every other day, and less often if you leave it alone. It skips to-dos, anything with a hard word or a low mood in it, and photos that look like a page or a screenshot.',
      'Bloom can’t see what’s in a photo. It only tells a colorful picture from a page, and that happens on your phone.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Being somewhere else doesn’t take tasks off your day',
    changes: [
      'Bloom used to take a task off your day and put it in Inbox tasks if your phone was somewhere other than the task’s place. It doesn’t do that anymore, for anything.',
      'If you weren’t there, its circle just stays empty, and Bloom doesn’t ask about it.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Repeating tasks can go in a block',
    changes: [
      'When you add an existing task to a block, your repeating tasks can be picked too, like Rise and Shine. It’s the same task, with its steps, not a copy.',
      'Tasks with a place on them can be picked too, like Shower with Home, and so can meds. The reminder moves with it.',
      'Only the icon of a task you can pick pulses, in that task’s own color. The bar at the bottom is one slim line in your theme’s colors.',
      'You can arrange a block that slid because your morning started late. If its components repeat with it, they start when your morning does.',
      'The minutes button on a step uses your theme’s colors instead of white.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The real sky over the campfire',
    changes: [
      'The stars over the campfire are the ones really above you: every star is in its true place for the minute and where you are, and they move through the night. The Milky Way is where it really runs.',
      'The moon is as high as it really is, among the right stars, with its lit side facing the sun. Mercury, Venus, Mars, Jupiter and Saturn are there when they’re up.',
      'Touch the screen and the constellation lines come up, with the zodiac and the planets named. They fade away again by themselves.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Focus circles stay empty until you finish a step',
    changes: [
      'On the Focus page, a step’s circle is empty until you tap it. Before, every circle already had a check mark, and the one you were on was filled in, so it looked done when it wasn’t.',
      'When you tap it, it fills in with your done icon and the step is crossed off.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Two taps work everywhere',
    changes: [
      'Two taps mean “Didn’t get to it” on every circle and box that belongs to a day: in Focus, on days that haven’t come yet, on time blocks and Work, and in a task’s own page opened from anywhere.',
      'In Focus, a step you mark that way gets the minus and the clock moves on to the next one. Two taps on Mark done there say it about the whole task.',
      'Do this now skips those steps too.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Bloom only asks how something went when it was a real event',
    changes: [
      'Things you do regularly, like Bloom dev, are never asked about. Bloom can tell because they repeat, show up on other days, or come up in your writing all the time.',
      'Exams, interviews and presentations are still asked about. Anything smaller has to be a one-off you said you were nervous or excited about, and only that day or the next.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Waking up and going to bed are the same wherever you are',
    changes: [
      'Rise and Shine had Home on it, carried over from your old 6:20 one when the 7:00 one replaced it. That’s off now.',
      'Bloom can still suggest a place for things you repeat, but not for what you do when you wake up or go to bed.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Undo when you change a task to what its steps take',
    changes: [
      'Tapping “Use 22 min” under “Your steps usually take 22 min” now shows Undo, which puts the old length back. If the task repeats, the message says the change is for every time.',
      'Undo after End now, or after finishing Work late, puts the length back too. Before, it only took the check mark off.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Two taps work on steps, and the minus carries down',
    changes: [
      'Two taps on a step, or a step inside a step, mark it “Didn’t get to it”, the same as on a task. It works on Today, the Calendar and in the task’s own page.',
      'When you mark something that way, everything under it that has no answer gets the minus too: its steps, the steps inside those, and tasks held inside it or its block. What you ticked stays ticked.',
      'Clear it on the task and it clears from those as well. One tap on any of them still marks it done.',
      'A medication under it is left alone, so Bloom never says you missed a dose unless you did.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Good morning opens by itself',
    changes: [
      'The first time you open Bloom in the morning, Good morning is what you see. The card with Open and Dismiss is gone.',
      'In a rush, swipe down from anywhere on it and you’re on your day. That works on Goodnight and the weather too. Either way it doesn’t come back until tomorrow.',
      'It opens once a day, on whichever device you pick up first, and never while you’re in the middle of something.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Components work after a block has started',
    changes: [
      'You can add a component to a block that’s already going. Tap Add a component, then Existing task, and the tasks on your day pulse for you to pick. Before, a block locked as soon as it started.',
      'What’s done or started stays at its time. A new one goes in the next open spot from now.',
      'Each component is its task’s icon in a little circle. Drag the circle up or down to change the order.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Your medal waits for goodnight',
    changes: [
      'During the day, tapping the jar only says how much you’ve saved up. It doesn’t show or name your medal anymore.',
      'At goodnight your coins buy the most expensive medal they can, by themselves. The symbol still comes from your day, and Change symbol still changes it, but only the symbol.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The campfire turns into good morning',
    changes: [
      'After a night at the campfire, opening Bloom past your wake time goes straight to good morning. The fire fades into it if it’s still on the screen.',
      'If you open Bloom before then, the fire asks “Good morning?” Yes starts the morning. No leaves you by the fire, and it asks again the next time you open Bloom. It doesn’t ask before midnight.',
      'Going to the fire from the blob works the same way.',
      'Yes and No are words with a soft light in your theme’s color, not buttons, and so is the way out. A tap anywhere else counts as No.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Coins that act like coins',
    changes: [
      'The coins in your jar are thin and heavy now, not little balls. They tumble in, clatter, lie flat, lean on the glass and stack up. Tilt your phone and they slide. In rainwater they sink.',
      'The medal that sat next to the jar is gone, so nothing looks like a coin that missed. ',
      'The jar sits in the middle and higher on the snow, so snow doesn’t bury the coins.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The blob asks how things went',
    changes: [
      '“How did it go?” comes from the blob now, not a card at the top of Today. Tap the small ? next to it and you get the same clouds as when you log your mood.',
      '“What got in the way?” and “Want to vent?” come from the blob the same way.',
      'Tap outside to leave a question for later. Tap × and Bloom won’t ask that one again. After you close “How did it go?”, it won’t ask about anything else that day either.',
      'The blob’s thoughts, and the cards above your timeline, use your theme’s colors instead of plain white.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Your morning routine stays, and starts when you open Bloom',
    changes: [
      'Rise and Shine was set to Home, so on mornings you woke up somewhere else, like Mom’s, Bloom took it off the day and put it in Inbox tasks. It doesn’t do that any more, for anything you repeat at home. Today’s goes back on the day by itself.',
      'Your morning starts from when you first open Bloom, even if you were on your phone before that. Rise and Shine, what follows it and the Morning routine around it move together. If you open Bloom early, they keep their planned time, and so does a morning where something else, like Work, had already started.',
      'Rise and Shine is never cut from a day that’s running late.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'A coin jar that buys your medal',
    changes: [
      'At the very bottom of Today there’s a jar. Everything you finish drops in as a coin, and the bigger it is to you, the better the coin: meds, your goals (your first one most), set times and long tasks count more.',
      'Tap a coin to see what it was, and pick a bigger or smaller circle if Bloom got it wrong. It remembers for that task.',
      'The coins buy tonight’s medal: copper, silver, gold, rose gold, platinum, opal, moonstone, meteorite, aurora or stardust. It’s priced by your own usual day. Tap the medal by the jar to see what’s next.',
      'At goodnight the medal comes in the best one you can buy, and Change symbol lets you pick another you can afford. Its symbol, the day’s color and the finished-day glow are as before.',
      'Weather gets to the jar: it floats and rocks when it’s rained, sits in the snow, stands in the spring flowers, rattles in wind, and hops with thunder. Tilting your phone slides the coins.',
      'When nothing in the jar is moving it rests completely, so it doesn’t use up your battery.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Bloom works out why you didn’t get to something',
    changes: [
      'When you mark something “Didn’t get to it”, Bloom looks at your day first. If you left for somewhere else about when it ended, or it was planned right between two other things, it notes “Ran short on time?” in that task’s details, with what it saw. Tap “That’s not it” if it’s wrong.',
      'It can also tell when you logged feeling sick around then, or when it was a morning plan and your phone wasn’t used until after. It never guesses about a medication.',
      'When it can’t tell, it only asks at a good moment: on the bus or train, or when you’re free and it keeps happening or you just wrote or checked in. Never while you’re driving, biking, in a work or study app, or in the middle of a plan.',
      'If you logged a low mood in the last few hours and you’re free, it may offer “Want to vent?” in place of “How are you feeling?”. That goes in your Thought journal.',
      'It’s one line on Today, once a day at most, and the same thing is never asked twice. To turn it off: the check-in setting “After a plan left empty”.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'A real fire’s crackle, and real logs',
    changes: [
      'The campfire’s sound is a recording of a real fire now, by dobroide on Freesound. Its pieces are played in a changing order, so it doesn’t loop the same few seconds. They’re named in Settings → Morning & night.',
      'The logs by the fire are thick and a bit crooked, with bark, a knot, a branch stub and rings on the sawn end. They get moss in spring and summer.',
      'The medal board is further back, up the hill, so the clouds aren’t boxed in.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Your Focus page is back',
    changes: [
      'Focus on a task with steps looks like your morning one again: the ring split into the steps with the time inside it, the title under it, your font, the dots, each step’s minutes, and Mark done, End now, Pause and Exit at the bottom.',
      'The ring comes alive: finish something inside a step and its little piece lifts up and fuses into the big one, which stretches or shrinks to the time it really took. Untick it and it drops back. When everything’s done, the ring spins and closes into one.',
      'Start now is under the title. Nothing moves or counts until you tap it.',
      'To remove or move a step, use the ⋯ beside it on Today.',
      'A step still only shows minutes if you set them or it’s been timed at least twice.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The campfire is higher up the screen',
    changes: [
      'In sleep mode, the fire and everything around it sit about a third of the way up, with taller trees and less empty sky. The clouds have more ground to wander on, and “Open Bloom” no longer covers them.',
      'The strip behind the clock should be night-colored there now, not grey.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'An inventory for your routines, and timers that follow you',
    changes: [
      'On a routine’s Focus page, a small tab on the left opens its inventory. Tap one to add it to that day’s steps only. Type under New to keep something there, and Edit takes one out.',
      'Something that’s already on that day doesn’t show in the inventory. Medications are never in it.',
      'Something every other day can count from the last time you did it, also when you add it from the inventory.',
      'A weekly medication can count a week from the day you really took it. Early or late, the next one moves. If you tick it without a time, Bloom uses the day you ticked it, and you can correct it in its details.',
      'On days it isn’t due, Take meds’ details say when the next one is, with “I took it today”.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Unchecking a medication asks why too',
    changes: [
      'If you uncheck a dose and say you missed it, you get the same questions as on the medication card: Skipped or Couldn’t take it, and why, if you want to say. Before, it closed without asking.',
      'It takes the place of “Add a note” there.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'One circle: tap for done, tap twice for “Didn’t get to it”',
    changes: [
      'One tap on a task’s circle is done, and it fills in with a check mark. Two taps is “Didn’t get to it”: a light circle with a small dash. Empty means nothing was said. The same tap again clears it, and so does Undo.',
      'It works the same on Today, in Anytime, inside blocks, on the Calendar and for meds. Days that haven’t come yet only have the one tap.',
      'Missed, canceled, skipped and “didn’t happen” are all one thing now, called “Didn’t get to it”. The ones you marked before read that way too. “Missed” on the medication card counts as the same thing. “Couldn’t take it” is separate, because that dose stays open.',
      'An empty circle is no longer counted as missed anywhere. Only what you marked is.',
      'Pick your done icon in Settings → Look → Done icon. Each theme keeps its own.',
      'Wellness no longer repeats what Insights shows: its mood chart, patterns and time by condition are gone, with one link to Insights. Its Journal tab is now “Past days”, so only the Thought journal is called a journal. Task records lost the number tiles that repeated other pages.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The campfire has a sound, and is in the blob at night',
    changes: [
      'In sleep mode, tap the speaker beside “Open Bloom” to hear the fire crackle softly. It’s off until you turn it on, and it stays how you left it on that device. When rain keeps the fire low, the sound is lower too.',
      'It stops when you leave sleep mode. Your phone may also stop it when the screen locks.',
      'You can go and sit by the fire from the blob’s menu, any time between your bedtime and when you wake, even after leaving it. During the day it isn’t there.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Start now and Reschedule for a medication',
    changes: [
      'The medication card has four buttons now: Taken, Missed, Start now and Reschedule. They take the place of Not yet, Skipped and Can’t take it.',
      'Start now works on last night’s too, after midnight, but not once the next one is due. The card stays until you say Taken or Missed.',
      'Reschedule takes a day and time, up to the next one of the same medication. The card goes away and comes back then, with a reminder if yours are on. It still counts for the day it was planned.',
      'What said “skipped” about a medication says “missed” now, and the ones you marked before are kept.',
      'After Missed you can say Skipped or Couldn’t take it, and why, in your own words. Not with me is still there under Couldn’t take it. You can leave all of it blank.',
      'If something you wrote lately sounds like the reason, such as a refill, the pharmacy or a hard time with a doctor, the card shows your words and the date. Tap That’s why if it is.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Today, around the campfire',
    changes: [
      'In sleep mode, the clothes you logged today are folded on a log by the fire. Today’s medal hangs on a stick beside them and moves with the weather: a slow sway, a twist in the snow, flying in the wind.',
      'Your earlier medals are on a board to the left, on a small calendar of the month. Tap it to see it larger. They’re all still on the Calendar page too.',
      'The moods and feelings you logged today are clouds around the fire, and each acts like what it is. Excitement bounces about, anxiety trembles, anger stamps, loneliness sits apart, gratitude goes and leans on whoever is down, pride stands by the medal. Tomorrow has its own.',
      'When it’s cold they pile up by the fire. When it’s warm they play, squash together and lie flat on the grass. As the night goes on, more of them sleep.',
      'Only what you logged is there.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Sleep mode',
    changes: [
      'After “Sleep tight” and the day’s coin, Done leaves you with only the night sky, as it really is outside, over a campfire that crackles slowly. It dims after a few seconds. There’s no sound.',
      'What grows around the fire goes with the season: bare branches, blossom and new grass, full green with fireflies on warm nights, or turning leaves. Rain and snow fall on it when they’re falling where you are, what’s already fallen stays on the ground, and rain keeps the fire low.',
      'It’s there if you open Bloom during the night too, and it goes when it’s time to wake up. Tap the sky and “Open Bloom” to leave sooner. Closing goodnight with the × skips it.',
      'To turn it off: Settings → Morning & night → Sleep mode.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The meds card looks like Bloom',
    changes: [
      'The meds card on Today is in your theme’s colors, with no outline. Taken is the main button, Not yet is beside it, and Skipped and Can’t take it are quieter below.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Settings is one list',
    changes: [
      'Everything in Settings is in one list with four groups: You, Planner, App and Looking back. The row of tabs along the bottom and the long “More” page are gone.',
      'Your name and pronouns are at the very top.',
      'The gear always opens the list. “‹ Settings” at the bottom takes you back to it.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Focus is filled with the task’s color again',
    changes: ['The page is the color of your task with white on it, like your morning used to be, instead of cream. Wind down is blue. A pale task no longer comes out grey.'],
  },
  {
    date: '2026-12-26',
    summary: 'A nudge before bed, your meds, and the blob asks your name',
    changes: [
      'Half an hour before the bedtime on your schedule, Bloom tells you it’s coming. If your meds aren’t checked off, it asks you to take them.',
      'If you’re in an app Bloom can see, it names it: “Time to exit LinkedIn.” It can say so at bedtime, and once more if you’re still in one after. It can only see the apps you set up in Shortcuts, and it can’t close them for you.',
      'If your meds aren’t checked off when you open Bloom, it says “Please take your meds” with your name, and moves them to now on Today. “Put it back” undoes the move.',
      'Meds set to remind you when you get home are now asked about the same night. Before, Bloom waited until the next day.',
      'The blob asks what to call you and your pronouns. Tap “Your name?” next to it.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Focus Now is at the top of a task',
    changes: [
      'On Today, Focus Now and Start now sit right under the task’s name, above its steps, so you don’t have to scroll past a long checklist to reach them.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The menu under a step is no longer oversized',
    changes: [
      'Set time, Move out, Remove and the rest of what a step’s ⋯ opens are now about the same size as the steps around them, on Today and in Focus. The rows are as easy to tap as before.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Tapping a mood or a condition opens the same card',
    changes: [
      'A mood you logged and a condition you logged open one matching card, in your theme’s colors: what it was, when, then its feelings or how strong it was, then your note.',
      'You can add or edit the note on a mood right there now, like on a condition.',
      'The feelings have their own Edit, which opens the full sheet. It replaces “Add or change details”.',
      'Only a condition that’s still going has “End this now”.',
      'A condition’s name can be up to 60 characters now. It used to stop at 24.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Tap an insight and see what your usual is',
    changes: [
      'Tap one in Insights and it shows this week next to your usual, and each day of the week. Exercise names what you did and when.',
      '“You’ve been starting earlier” now says you’ve been beginning your morning routine earlier, with the times.',
      'A symptom says what its days often had in common, and lists the last times it came, with your mood, energy and what you wrote. If all Bloom knows is when you last logged it, it stays under More.',
      '“See all of it” is gone. The Health, mood and food page is short now: one chart and your symptoms, with medications and food folded away.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Settings, cleaned out',
    changes: [
      'Labels is gone from Settings. When you add or edit a task, open the label row and tap Edit labels to rename, recolor, change the icon or delete one. Hold a label to move it, as before.',
      'A swipe in Settings should now move Settings, not the page behind it. Each section opens at its top, and the bar at the bottom fits without sliding.',
      'The theme and background tiles in Look are no longer cut off at the edges.',
      'Also gone: the Simplified layout, which had stopped doing anything, the note saying Bloom is installed, and the old Notes page if nothing is written on it. The steps for finding a calendar link show only while you add one.',
      'Remember where I spend time moved from Reminders to Connections, under Location & phone signals. It’s now called Only while Bloom is open. If it was on, it’s still on, and what it remembered is still there.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Routes on the map follow real roads',
    changes: [
      'In Insights, Places, a route now follows the roads between its two ends, instead of straight lines between check-ins. It’s the likely way, picked to match your check-ins, so it can differ from the exact streets you took.',
      'The map keeps its real roads, water, parks and buildings, with your theme’s colors washed over them. Zoom in to see buildings.',
      'Bloom gets the roads from OpenStreetMap’s route finder. It sends the two ends of the route, and sometimes a few points between, and nothing else about you. That service keeps a log of requests. The answer is kept on your device, so each route is asked for once.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Something to find at the very bottom of Today',
    changes: [
      'The weather stays at the top of the page now, so you can scroll away from it.',
      'At the very bottom of Today is what really fell where you are: snow that piles up and melts, or rain that makes a puddle and drains.',
      'It splashes when you scroll into it, and sloshes or slides when you tilt your phone. On an iPhone, tap it once first so it can ask to feel the tilt.',
      'In spring, flowers come up there in the hours after a shower.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The mood clouds and feelings are glass too',
    changes: [
      'On the mood sheet, the clouds and the feelings are glass in your theme’s colors, like the conditions. Each cloud’s tile is the color of its cloud, and changes color and size with it.',
      'The health slider is in your theme’s colors. Energy goes from blue for drained to pink for buzzing, blended with your theme. The Energy, Why and Edit list buttons match.',
      'Every fifth feeling and condition looked picked when it wasn’t. Now only the ones you pick stand out.',
      'The check-in version of the sheet has your theme’s background too. It was plain cream.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Your own wardrobe, from photos',
    changes: [
      'In Tomorrow’s outfit at goodnight, tap the camera and take a photo of what you’ll wear. Bloom finds each piece, draws it in its own color and pattern, and lays it out for tomorrow.',
      'Each new piece stays in your wardrobe, so it fills up as you go and you can pick outfits from it. The same piece photographed again isn’t meant to be added twice.',
      'When the weather calls for a sweater or a coat, Bloom shows yours.',
      'If a piece came out wrong, tap its pencil. All of them are in Settings, More, Wardrobe, where you can change, remove or add pieces by hand.',
      'Bloom asks once before it reads a photo, says where the photo goes, and doesn’t keep it.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The weather drifts over Bloom, and you can stack the animations',
    changes: [
      'The weather outside is one of Bloom’s animations now, and it’s on unless you turned motion off. Clouds, sunlight, rain, snow, fog or stars drift lightly over the page.',
      'In Settings, Look, Motion, pick as many as you like: weather, bubbles, petals, leaves, fall leaves and snowflakes. The last one you tap is in front, and each shows its number.',
      'Changing your theme still changes its own animation, in the same place in the stack.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The button that shows while you scroll is back to its first version',
    changes: [
      'On Today it sits right above ⋯ and stays in that one spot. It no longer moves around looking for a free place, or disappears while you’re tapping it.',
      'Its right edge lines up with ⋯, the ⋯ menu and +, down the side your thumb is on.',
      'Scroll up and it takes you to the top. Scroll down and it takes you to now. The down arrow is gone.',
      'With ⋯ open, it moves up above the menu and stays there until you close it. If the layers sidebar is open too, it goes above the sidebar’s buttons.',
      'It’s on every page, Settings too, in the same spot. On pages other than Today it only goes to the top. Every page still opens where you left it.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The colors in the layers sidebar melt into each other',
    changes: [
      'Your moods fade in, blend from one into the next, and fade out. Two logged close together no longer meet at a hard line.',
      'The night sky fades in as you fall asleep and out where you woke, instead of stopping at an edge.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'A bigger, easier map in Insights, with directions',
    changes: [
      'The map in Insights, Places fills more of the screen. Move it with one finger, pinch to zoom, or tap twice to go in and tap with two fingers to go out. You can also tap twice, hold, and slide down or up. It no longer goes blank while it zooms.',
      'Places opens on the map, zoomed in on the trips you make most. The globe is still there: tap Globe in the corner. The routes in the list are bold on the map and the rest are faint. Tap a line or its row to go to it. The third button by + and − brings the view back.',
      'The map, its lines and the list are in your theme’s colors and change with it. The rest of Insights had one fixed teal in places; that follows your theme now too.',
      'The heavy bars are gone. The list is numbered, with a search box and an order: most or least traveled (visited, for places), most or least recent, furthest or shortest.',
      'The arrow on a row opens directions in Apple Maps on an iPhone, iPad or Mac, and in Google Maps on anything else. On a route it goes to the other end from where you are. If you’re at neither end, it asks which one.',
      'The blue arrow emoji between two places is a Bloom icon now. Bloom also checks its own screens for characters a phone would turn into emojis, before a change goes live.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'A new good morning and goodnight with the weather and what to wear, and Bloom can call you by name',
    changes: [
      'Good morning is a few full-screen pages that fade one into the next, each with one picture and very few words: Good morning, a quote, the weather with what to wear, and your day. It waits as one line on Today until noon. Tap Open, then tap the arrow or swipe.',
      'The sky behind them is painted live, so the clouds, rain, snow and stars are never the same twice. It follows the real one: the sun is there only if it’s up, and after dark it’s stars, with the moon in its real shape if the moon is up.',
      'Clothes are laid out together, one over the other, with a line like “Dress warm. Layer up.” Tap them for the forecast and what each piece is.',
      'Your day is a path with a picture for each thing at its time. The big ones, like an exam or an appointment, are larger. Tap one to read it.',
      'Goodnight is the same the other way round: your day in pictures, tomorrow’s clothes and first thing, a quote, “Sleep tight” under tonight’s sky, and your coin.',
      'You can tell Bloom what to call you, and your pronouns, in Settings, More, Your name. Change or empty them any time. Bloom says it once in the morning, at Good morning, and once at night, at Sleep tight. Both are sent with what you ask the Assistant.',
      'Settings, More, Morning & night is where you add or remove parts, turn either one off, and pick °F or °C. The small sliders at the top of the pages go there too. If you usually feel cold or warm, say so there and the clothes change with it.',
      'Tomorrow’s outfit is a part you can add to goodnight. Tap pictures or type it, and it’s there in the morning. Bloom offers to add it once, if a few things about tomorrow say it could help, like an early start and rain. If it goes unused for five goodnights, Bloom offers once to take it out.',
      'The temperature is beside the date on Today. Tap it for the day’s weather and clothes. The night in the layers sidebar has clouds if it was cloudy.',
      'The old morning line, its drone music and the nightly report are gone, because these cover them.',
      'The forecast comes from Open-Meteo, a free weather service. Bloom sends it a location rounded to about 7 miles, and nothing else about you. You can turn the weather off in Morning & night.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'The layers sidebar fades where nothing was recorded, and apps, sites and songs show their pictures',
    changes: [
      'In the layers sidebar, a past stretch with nothing recorded fades to clear, so your day shows through and you can tap it. The night you slept, and what’s still to come, stay as they were.',
      'Apps show their real icon instead of a letter: in the sidebar, on your tasks and time blocks, and in phone time. Bloom looks them up by name in Apple’s App Store. One it can’t find keeps its letters. It’s better now at matching ones listed under a longer name, like Google Chrome.',
      'If an app or site has the wrong icon or none, tap the icon in the list and pick the right one. Your choice is kept on all your devices.',
      'Websites show their icons too. Bloom’s server gets them, so it doesn’t count as a visit in your log and no icon service sees your list.',
      'Songs show their album cover in the day’s song list and on the tasks they played during. If a cover stops loading, Bloom looks for another.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Location and app use are quicker to set up',
    changes: [
      'In Settings, Connections, Location & phone signals, one button on your phone sets up OwnTracks. It also adds your saved places, so you don’t add them there one by one. Tap it again after you save a new place.',
      'Recording an app takes one Shortcuts automation now, not two. Tick both Is Opened and Is Closed and paste one link. Automations you already made still work.',
      'The top shows when your location and your apps last came in, and which apps are reporting.',
      'The older ways to set these up are gone from the page, because these cover them. So are the copies of these steps in Reminders and in the task editor.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Logging how you are is back to the full sheet, with as many conditions as you like',
    changes: [
      'Tapping a face or a condition no longer saves and closes. The whole sheet is there again: pick what fits, add what you like, then tap the button at the bottom to save.',
      'You can pick more than one condition. Each one gets its own strength, note and photo.',
      'There’s an × at the top to close it without saving.',
      'The sheet wears your theme now: its soft colors are behind everything, and the conditions are glass tiles, each in a slightly different shade of it.',
      'After you save, Undo takes back everything you saved together.',
      'Bloom’s own check-ins and the Wellness page are back to this too.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'Connecting your websites takes one key and one button per device',
    changes: [
      'In Settings, Connections, Websites, you paste one NextDNS key and Bloom finds the rest. If your account has no configuration yet, Bloom makes one.',
      'To add a device, open Bloom on it and tap Set up this iPhone, iPad or Mac. The file it downloads already has everything filled in, so you only install it. On Windows, it’s one address to copy into Chrome or Edge.',
      'Each device shows when it was last seen. If one hasn’t reported for four days, Websites says so, even while another is still working. It used to just say Connected.',
    ],
  },
  {
    date: '2026-12-26',
    summary: 'A shorter side menu you can swipe, food fills itself in, and a private AI for the Assistant and receipts',
    changes: [
      'The side menu is shorter: Today, Calendar, Thoughts, Wellness and Insights, then Papers and MCAT, then Settings. The dots, the drag handles and the help box are gone.',
      'Swipe right anywhere on a page to bring the menu in, and swipe left to put it away. A swipe that starts on your dates, or on a list or chart that moves sideways, moves that instead.',
      'Recurring, Events and Records are in Settings, under More. Everything in them is as it was, and search still opens them. Saved tasks is in + on Today.',
      'Hold and drag a page in the menu to your bottom bar.',
      'The button for the top or for now shows as soon as you start scrolling, and stays while you scroll. It used to wait until you stopped. Scrolling only ever shows up or now; the down arrow, back to where you were, is there for a few seconds after you go to the top.',
      'The night you slept, in the layers sidebar, is a proper night sky again: scattered stars, a few that sparkle, a faint milky way and a crescent moon, turning to dawn colors where you woke up.',
      'The moon in that sky is the real one for the night, in the shape it had. It turns copper red for a total lunar eclipse you could have seen from where you were, is bigger for a supermoon and glows blue for a blue moon. On nights with a meteor shower there are shooting stars. Tap the night to read what was up there.',
      'What the night says when you tap it stays on the screen, in front of the blob and the mood clouds.',
      'Log food is one box now. Take a photo or type a word, then Save. Bloom fills in the calories, protein, fiber and the rest for a usual portion of that food, and caffeine or alcohol if there’s any. If you type an amount, like “half a bagel”, it uses that. The numbers are estimates.',
      'The package label form and everything else that was under More are gone. To fix the meal or time, tap it. Earlier opens foods you’ve already logged.',
      'A small card shows what was filled in, with Change and Undo. When you log the same food again, Bloom uses the numbers it already has.',
      'Meals are on your timeline now, as a round bubble at the time you ate. With a photo, Bloom zooms in on the food and uses that. Without one, you get an icon for the food, like a bowl for soup. Tap it to open the meal.',
      'A task with a photo uses it as its icon, unless you picked an icon yourself. The photo under “How did it go?” is that day’s icon.',
      'If a round photo isn’t showing the right part, tap Move photo. Drag it, or pinch to zoom. For a meal, tap its photo while the meal is open. That works while the full photo is on your phone, up to seven days.',
      'Gemma, a free open AI model run by Cloudflare, does the estimating. Bloom asks you once before it sends anything, and only the photo or the food you typed goes. You can turn it off in Settings, More, Food.',
      'The Assistant and the receipt scanner use Gemma on Cloudflare now, not Google Gemini. Cloudflare says it doesn’t train AI on what’s sent. The paper reader still uses Google Gemini.',
      'A scanned PDF works in the Assistant like any other. Bloom turns the pages into pictures on your phone and reads those.',
      'Long PDFs work too: up to 100 scanned pages, or a few hundred pages of text. Bloom reads one a few pages at a time and makes one plan from all of it. Keep Bloom open while it counts the parts. If you close it, it picks up where it stopped.',
      'When you type a day in words, like Friday, tomorrow or next Thursday, Bloom works out the date itself. It doesn’t leave that to the AI, which gets some wrong.',
    ],
  },
  {
    date: '2026-12-26',
    summary: '"Now" and the blob sit at the right time when only time blocks are left in the day',
    changes: [
      'On Mind and Body in Insights, tap a mood, a feeling, a symptom, your energy or how your body felt to see what tends to come with it, that day or the previous day. Bigger means a stronger association, and a faded one is less certain. Tap one to read it and how many days it’s from, or to say it’s wrong. Tap the middle to go back.',
      'When something with a score is over, like an exam, Bloom can ask two things on the one line on Today: what score you got, and when you found out, if you know. From that, Insights looks at the week before it, the wait to hear and the week after you found out, next to everything else you recorded. For an interview, a talk or anything you wrote about beforehand, it asks how it went.',
      'The rows of circles under Mind and Body are gone. Tap a day instead, and it tells you who you were with, what you did, how much you were on your phone if it was unusual, and what you wrote.',
      'A day you didn’t log is filled in when Bloom has enough to go on: what you wrote about it, that day or in the next few, or days that looked like it together with the days around it. It’s faded with a dashed edge, tapping it shows why, and one tap sets it right. Your answer counts as logged. Bloom’s own guess isn’t used to find patterns.',
      'A task that didn’t get done has the same two words everywhere: Missed task, or Cancel task. They’re in the task’s ⋯ menu, when Bloom asks if you did something, and on the day, where it says Missed or Canceled. A canceled one doesn’t count as a miss.',
      'There’s no schedule for those questions. Bloom asks when there’s an opening, like when you’ve just checked in or written something, you bring it up again, or you’re free, and not in the middle of something or just after a rough mood. If you already wrote the answer somewhere, it won’t ask.',
      'Some copies are gone. What goes together is only under Synthesize, how the predictions went is only on the front of Insights, and a link that’s part of a joined-up one isn’t shown a second time under it.',
      'What you do counts as much as how you feel: Insights also looks at what comes before the tasks you do often, like doing less climbing the day after a lower mood.',
      'On Insights, Mind, Body and Goals are living shapes now, each growing around what’s in it, with no titles. Your moods run from rough to great with your feelings in their own patch, and your symptoms are in theirs under your energy and body.',
      'Synthesize compares the things that matter: your own tasks by name, what you wrote about, who came up, the places you were, and progress on each of your goals. It also looks at what goes with 3 days or more without progress on one. “Journal” and “more done” are gone, because they never said what about.',
      'Everything you write counts: your journal, your thoughts board, notes with a mood or a symptom, notes on tasks and medications, notes under one-time tasks, notes on songs, “What do you want to remember?” and text in Records. Bloom finds the subjects on your device, with no AI. One has to come up on at least five days first.',
      'Synthesize starts with links that join up, one thing leading into the next, like something you wrote about, a lower mood the next day, and less energy after that. Bloom checks each step and that the two ends go together too.',
      'A link counts for more when it keeps coming back. Open one to see the past year a month at a time, and the days around it, from the day before to three days after. Weaker links are kept too, under More.',
      'Every shape is filled with the colors of what’s inside it, running into each other. Synthesize is one of them too, made of the colors of the three it joins, in place of the dark circle.',
      'The strongest links are biggest, and ones about the same area sit side by side. Open one for your own words from those days, and What else was going on: something else that was often there on the same days, or that it was already that way beforehand. It’s a possible reason, never proof.',
      'A goal with nothing this week says when you last logged progress on it.',
      'The line with Noticed, Checking new days and Held up is gone.',
      'Insights is pictures now. The mood you logged most this week is the biggest cloud on the page, with your other moods and feelings around it, bigger the more you logged them. Your energy is a battery and how your body felt is a heart, each filled to its level, with a small mark where yours usually is. Symptoms and goals use their own icons, bigger with more days or more time.',
      'Under them is what Bloom expects tomorrow, drawn: the days you recorded, the range it leads to, and a dot for each earlier prediction, filled if the day was within its range. Tap one to read it.',
      'Mind and Body show the last two weeks, a cloud or a battery for each day. Under that is a row for each other thing Bloom has from you: symptoms, quiet nights, exercise, meals, phone, video, songs, people and your journal, with bigger dots for more. Goals has learning, creative things, helping and work under More. Tap a row to open all of it; your journal opens right there. Under Synthesize each pattern is drawn with the days with it beside the days without, and how far along it is: noticed, being checked on new days, or held up.',
      'Your mood and energy are never a number out of 5 in what Bloom tells you, and a symptom isn’t “4 of 28 days”. It’s said in words, next to your own usual.',
      'When everything still to come is a time block (Shower, After work, Wind down), "now" and the blob sat at the very bottom of the day, below the last block. They now sit at the current time, above the blocks still to come',
      'Right when something inside a block ends, "now" sits under it, at the top of the block\'s empty rest, instead of below it',
      'A block split by "now" shows its ⋯ once instead of twice',
    ]
  },
  {
    date: '2026-12-26',
    summary: 'Small fixes across the day',
    changes: [
      'Bloom opens faster when the connection or the server is slow. It shows what’s already on your phone after about two seconds, then updates by itself. It used to wait up to five seconds, twice in a row.',
      'Bloom keeps the check-ins and web visits it has already read, and asks only for new ones. It used to download weeks of them again every time you came back, which was most of the server’s work.',
      'The layers sidebar on the right has no mood line or button now. Your moods color its background instead, wider when you had more energy, in the color of how you felt. The night you slept is a starry sky there too; tap it for the times. Symptoms are only on the line down the left of your day.',
      'Insights has a little turning globe at the top right, under the title. Tap it for Places, which used to be under Goals. The big globe there glows where you’ve been, bigger for more time. Turn it with your finger, and tap a glow, or Map in the corner, to open a real map with roads, with a circle for each place and a line for each route. Under it, tap a place for how much time you spent there, your mood, energy and body while you were there, what you did, and symptoms that began there. Tap Routes for the trips you make most.',
      'You can ask Insights about places: which routes you drive most, where you spend the most time, where your mood is best, or where a symptom or an activity comes up most.',
      'Tap a place in the sidebar and a small map opens to its left, with the name, the times and how long you were there. A trip shows where it started and ended. Tap outside the map, or tap the line again, to close it. The map pictures come from OpenStreetMap.',
      'A long listen is split up on the timeline: an icon for every five songs, or every ten where fives would crowd each other. Tap one for just those songs. An app icon lists its apps, with the order you opened them folded under In order.',
      'The layers sidebar is a soft tint of your theme’s color now, not white, and changes when your theme does.',
      'Apps and songs without a cover are in shades of your theme’s colors, here and in the Phone view. They change when your theme does.',
      'The bubble with your sleep times opens beside your finger now, not at the top of the night, where you might not see it.',
      'The little number on a sidebar icon, and the bubble you get when you tap one, are in your theme’s colors now, not black.',
      'The small arrow that opens the layers sidebar is lower on the right edge now, where your thumb is. Its buttons open above it, and the arrow stays where it is. The three sit together in one box in line with ⋯ and +, and nothing in the sidebar runs under them. The lines are further apart and further from the buttons, with bigger icons that are easier to tap.',
      'The streak flame is gone. The week at the top of Today always shows its colored dots, and the setting that switched them to flames is out of Look.',
      'The button for the top or for now is back on Today while the layers sidebar is open, in front of it. It had been switched off there.',
      'Ticked tasks that overlap now fade like every other ticked task, so your background shows through them. Where two of them cross, their colors mix.',
      'A task with another task inside it, like a drive with laundry in it, is just a block now. It used to be drawn as a block and a pill at once.',
    ],
  },
  {
    date: '2026-12-25',
    summary: 'Your profile works out how you’d like to see it',
    changes: [
      'Tapping the line down the left of your day opens mood and health on its coloured parts too. Before, a coloured part did nothing, or ended that condition if it was still going. To end one, tap its icon, then “End this now”.',
      'On Insights, Goals always names the goal. A long name is cut short instead of just saying “Progress recorded”.',
      'When some records haven’t loaded yet, Ask says so in its answer.',
      'The mood blob stays level with the now dot while your tasks move. It used to lag behind for a moment.',
      'Long histories load all the way. Your place check-ins, sites, ticks and log are read to the very end however many there are, and if some records haven’t loaded yet, Insights says so and waits before looking for patterns.',
      'When Bloom offers more room in your day, your medications stay on today whatever they’re called, and so do plans with a fixed time, a person or a place. If you move some plans to the inbox, one Undo puts them all back at their times.',
      'The mood button is your cloud again, with the face of the last mood you logged that day. Tapping it works the same.',
      'Search and Ask now find the steps inside a step, on the days you ticked them.',
      'Insights has Mind, Body and Goals. Tap one for the main things recorded there, and More for the rest. Goals names a goal you saved, or something set you finished, with what was recorded this week. With neither, it says there was no progress logged. Something you repeat, like laundry, isn’t a goal just because of the time it took. Tap Synthesize, in the middle, for what goes together. A pattern Bloom is still checking is only there. This replaces the map.',
      'The personality letters are gone from your profile, with the question that went with them. What you answered before is still saved.',
      'Every long page and list now has the same small jump button on the right edge, where your thumb is. Stop after scrolling up and it takes you to the top, then back to where you were. On Today, scroll down and it takes you to now. It moves over when a button is already there. Each page also stays where you left it.',
      'The layers sidebar has its white background back, in front of your day. Cards no longer stick out over it.',
      'The blob is just buttons now: mood, sleep and food, all in your theme’s color. The speech bubble, quote, streak and clocks are gone. To log for another time, hold beside the timeline at that time, or open the day and tap the blob there.',
      'Logging a mood or a symptom is one tap now. Tap a face and it’s saved, with Undo. “Add details” opens the rest, for the same entry.',
      'The food screen’s buttons follow your theme’s colours now.',
      'On a short day, you can scroll past the layers handle to reach a task tick. The sidebar itself stays exactly as it was.',
      'Insights and Ask report your medications only from what was recorded. A dose you recorded still counts after you change its day. A weekly dose that was ticked along with its medication says “ticked but not confirmed”. A dose with no answer is never called missed, and “scheduled doses” is only said when the schedule back then is known.',
      'Tap the line down the left of your day to log how you felt or a symptom at that time. Where nothing is recorded, the line is dashed.',
      'Overlapping tasks keep their own colours. Only checked tasks have a paler pill; the shape and scheduled times stay the same.',
      'Flick the new task sheet down, fast, to close it like ✕ does. A slow drag or a scroll won’t. If you’ve filled anything in, Bloom asks before closing.',
      'The layers sidebar on the right is back exactly how it was.',
      'A dose you can’t take has its own answer now. The medication card has “Can’t take it” beside Taken, Not yet and Skipped, and you can say why if you want: “Not with me” or “Other”. It isn’t counted as taken or skipped, it stays on its day, and Bloom stops asking about it.',
      'If you take it later, even days later, open that day’s dose and tap “I took it”, then add when. It stays that day’s dose, and the days after it don’t move. “Clear answer” takes the answer off, and Undo works on all of it.',
      'When a step of a medication has its own days, Bloom asks about it by itself. Ticking the medication no longer ticks that step for you.',
      'A dose with no answer now says “No answer yet” on past days, not “Didn’t get to it”. Your health pages show a step with its own days on its own line, and call a dose skipped only if you said so.',
      'Bloom no longer moves a medication to the Inbox because your phone was somewhere else.',
      'Hold to delete works in more lists: Recurring, Events and time off, Thoughts in List view (folders too), your thought journal, Look back notes, Papers, Records, time you logged, saved places and subscribed calendars. If deleting asks first, holding asks the same thing. If not, a × shows on each row, and Undo puts it back. The delete buttons you had are still there.',
      'A routine’s own steps can be removed right there now: tap ⋯ beside one, then Remove, just for today or for later days too, with Undo. Add a step inside is there too, in place of the +. A step shows minutes only if you set them or it’s been timed at least twice, so no more 2-minute shower. Only the step you’re on is marked as now, not the one around it. And another task at about the same time stays out of a routine that has steps, unless you put it there.',
      'Insights says so when a pattern hasn’t been true lately, and counts every day your phone checked in from a place.',
      'Log food is one short sheet. Type what you had, or tap the camera for a photo, then Save. Bloom fills in the meal and time; tap them to change them. Everything else is under More.',
      'Tap the empty space above Log food to close it. Nothing is saved until you tap Save, and what you’d started is there next time. Save has Undo.',
      'Focus Now only opens the task now: nothing moves and no time counts until you tap Start now. If starting runs into what’s after it, Bloom asks what to move first.',
      'Above today’s timeline there is one line at a time now, the most pressing first, and the rest wait under “Things to check”. A dose that’s due keeps its own card. If your check-ins show when you left work, Bloom doesn’t ask; it offers your evening from then.',
      'Review evening shows the plan and its times first. Nothing moves until you tap Use these times, and Undo puts it back. Not now is for the rest of the day.',
      'Your goals are saved to your own account now, not written into the app. If they can’t be loaded, Bloom says so and won’t let an edit go over them. The “Back to Bloom’s starting list” button is gone.',
      'The blob no longer sits on top of Look back, or on Bloom’s line, early in the day or on an empty one.',
      'The small ··· beside each task is gone. Tap the task, then ⋯ at the top, for everything you can do to it.',
      'If you tap Later on “Did it happen?”, it comes back once. A second Later and it isn’t asked again.',
      'The Task Menu page is gone, because it was a second copy of Saved tasks. Its button in the menu now says Saved tasks and opens that one list on Today. Everything you saved is still there.',
      'One Undo now takes back the whole thing. Delete a task and Undo brings it back with its notes and steps, and everything that moved up goes back too. Tick a task and Undo un-ticks it, along with only the steps that tick had ticked.',
      'Focus Now inside a task opens the same focus screen as the one on Today, with your steps. If you’d changed something in the task, it’s saved first. It’s only there when you open the task from Today.',
      'The Undo message sits beside the + and ⋯ buttons now, not over them.',
      'When something is still unchecked, Bloom asks one thing: “Did it happen?” “It didn’t happen” records that and closes. The day says “Didn’t happen”, not “Didn’t get to it”, and it isn’t counted as a miss. “It happened” ticks it off, then you can say how it felt or skip.',
      'Log food is in the blob’s menu now, and gone from ⋯. Tap the blob on Today, then food.',
      'End now keeps the length you picked. Tap 30m, then End now, and the start fills in as 30 minutes ago. It used to drop the length and leave the start alone. If you didn’t pick a length, End now still ends the task early, as before.',
      'Saved tasks and Inbox tasks are in the + sheet and nowhere else on Today: one row with a search button and the two lists. The strip of saved ones, “Show all” and the hints under it are gone. The ⋯ menu is just Assistant and Thought journal.',
      'Tap a saved task and it fills in the new one, so only the time is left. Notes, steps and labels you’d already added stay. To change a saved task, tap ⋯ beside it, then Edit.',
      'Search looks through both lists and every folder at once, and shows where each match is. Capitals and accents don’t matter, and some everyday words find each other, like “workout” and Gym. Looking never changes a task.',
      'Insights is one page now, with no row of tabs.',
      'The blobs in Insights are drawn from the last 28 days. Each speck in a blob is a day you recorded something there, and a blob is joined to Synthesize only when something in it tended to go together with something in another.',
      'What Bloom notices is said in one short line, like “Your energy tends to be lower after late nights on your phone.” The numbers are right under it. “See the days” shows when it was first noticed and what happened on later days separately, with the days that didn’t fit.',
      'All the old Insights views are still there, behind More in the blob they belong to. Body has “Health, mood and food” and sleep and waking. Mind has your last 28 days, How you’re running, Phone, Music and What Bloom knows about you. Goals has Goals, Time, Skills, Places and your records. The search button finds any of them, and answers questions too.',
      'Bloom fills in which meal from when you woke, when you usually eat and what’s already logged, and the place if your phone had checked in there. If it can’t tell, it leaves that part out.',
      'A photo never counts as a meal until you say you ate it. If you’d already logged a meal around then without saying what it was, it asks if it’s the same one. Saved as eaten, it goes on the day the photo was taken.',
      'Naming the food from the photo isn’t available yet, so for now you type the name. Your photos aren’t sent anywhere.',
      'Focus Now is calmer: Bloom’s own cream background, the step you’re on in big letters with its time under it, and one plain list. No ring, praise, estimates or extra text.',
      'The step you’re on has a white circle and says Now. Tap it and a ✓ appears in it. Only finished steps have a ✓, so ticking Make bed no longer makes Take shower look done, and a quick second tap doesn’t untick it. Ticking never moves the list.',
      'Tap ⋯ beside a step that sits inside another for Move out or Remove, and on Today for Set time too. They’re matching rows now. On a repeating task, Move out asks if it’s just for today or for later days too. Undo works, and earlier days keep what you ticked.',
      '“+ Add step” in Focus Now asks if it goes after or inside the step you’re on, then its name. A new step doesn’t start by itself, and closing Focus Now no longer asks which steps to keep.',
      'A step counts down only from minutes you set, or once it’s been timed at least twice. Otherwise its clock counts up.',
      'In Focus Now, ⋯ at the top has End session, which stops the clock and ticks nothing, and Finish routine, which ticks the routine and leaves the steps you didn’t tick open. It says how many you ticked.',
      'A step that lists three or more things, like “Floss and mouthwash and tongue scrape”, can become separate steps. Bloom asks first, once, on Today.',
      'When it’s been days since your last check-in, one quiet line on Today asks if you want to log how you’ve been. Later brings it back once, Dismiss ends it. Just not opening Bloom doesn’t count.',
      'No more pop-ups. Nothing opens over your day by itself now: not check-ins, missed things, meals, “What was that for?”, breaks, the night report or goodnight. Bloom shows one quiet line on Today, and anything else waits under “Things to check”. A full screen opens only when you tap it, and “Dismiss” means it won’t ask that again.',
      'Meds stay easy to see without blocking anything: a card at the top with Taken, Not yet and Skipped. Un-ticking a dose no longer opens a check-in.',
      'After you tap Taken, you can add when: Just now, or an earlier day and time. It’s optional. Bloom shows a time only if you gave one, and otherwise says “Taken · time not recorded”. You can add or change it later in the dose’s details.',
      'When Bloom asks about meals you didn’t log, you pick the days you had them. The others stay unknown.',
      'The button that puts a question away for good now says Dismiss. “Not yet” and “Ask later” are the ones that come back.',
      'New notes on the Thoughts board go in a clear spot, so one doesn’t land on top of another and cover its buttons.',
      'Undo now checks what’s at the old time first. If something is there, it asks: “Dentist is still at 10:00 AM. Put Stretch back at 10:00 AM?” Nothing else gets moved to make it fit.',
      'After you tap Okay on a move, it stays under “Changes Bloom made” with Undo, until the old time has gone by or you’ve started the task.',
      'That list also keeps a move whose new time came before you tapped Okay, and one whose task is gone. It names what Bloom made room for only when it knows.',
      'Undo on an earlier time for tomorrow goes back to the time you had moved it to. If you’ve moved it again since, it says so and leaves it.',
      'Undo on something Bloom moved now undoes only what’s on screen, not earlier moves you’d already okayed. “Tomorrow instead” checks that time is free tomorrow, or leaves it without a time.',
      'These cards now sit above the blob, so it can’t cover a button.',
      'Insights → You can show your profile as quick facts, charts or short summaries. Bloom starts with a guess and tries another if you don’t use it. “Why I’ve shown it this way” says why. Choose one yourself at the top, or “Let Bloom adapt”.',
      'The parts you open and ask about move up.',
      'Fixed from ChatGPT’s review: walking with a friend no longer makes them a pet, and nights of the same length are no longer called short.',
      'Days off: hours you add with Log time now count as work, a little logged work on a holiday gets a question instead of a day off, and “Not sure” lets later signs settle the day.',
      'When an appointment lands on something flexible, or you get somewhere late and it runs into the next thing, Bloom moves the flexible one to the first free time after it and says so in one line, with Undo. It never moves meds, trips, plans with people, one-time plans of 30 minutes or more, or anything you’ve started, and if there’s no room it asks instead.',
      'Log low energy, and if the next thing is long and flexible Bloom offers to make it 25 minutes for today. You can undo it, and the task keeps its own length.',
      'In the evening, if something on tomorrow’s plan has clearly been ticked off more often when you planned it earlier, Bloom shows the counts and offers the earlier time. It keeps track of whether the try worked, and “Not a pattern” ends it.',
      'On a holiday like today, when Bloom can’t tell whether you worked from home, it says you might be off instead of claiming you were. Work steps aside, its hours stay reserved, and one tap settles it. A day you marked off stays off even if your phone was near work.',
      '“Not me” is now two buttons: “This is wrong” and “Hide this”.',
      'Bloom says things like a person now. ChatGPT rewrote the You page: what was noticed is the headline (“Your mood tends to be better on days you log exercise.”), and the days behind it are under “See the days”. No more “A pattern being checked”.',
      'Its guesses about tomorrow read like guesses, and look back at how they held up. One used to say it was based on weekdays when it had mixed in weekends; that’s fixed.',
      'For this, Bloom notes which parts of your profile you open and how long it’s on screen. That stays in your account with the rest of your records.',
    ],
  },
  {
    date: '2026-12-24',
    summary: 'Who you are so far: Bloom’s profile of you',
    changes: [
      'Insights → You now opens with a profile Bloom works out by itself from the last 60 days: your MBTI letters, how much a day holds, your habits, your body, and what you go for. It updates as you record more.',
      'Tap a letter to see every clue behind it, or to correct it. It’s a guess from your records, not the official test. A letter the clues can’t settle stays open.',
      'For an open letter, Bloom asks one question right there in the profile. It never pops up, and it remembers your answer.',
      'After a night shorter than your usual, it says today may hold less, and whether shorter nights have gone with lower energy before.',
      'Tap a line to see what it’s based on. “Not me” hides it, and you can put it back.',
      'Fixed: if you left the energy slider alone, Bloom saved a 3 as if you had chosen it, and used it in your averages and patterns. Now nothing is saved unless you move it, and old 3s are no longer counted.',
      'The good-morning card now shows only the line you saved, word for word. The stock lines are gone. You can edit or hide it on the card, and with no line saved there’s no card.',
      'Days off: an hour and a half of logged work now counts as working on a holiday too, and time logged twice counts once. The wording is clearer, the question has “Not sure” and “Different days”, and after “Day off” you can say what it was for.',
    ],
  },
  {
    date: '2026-12-24',
    summary: 'Bloom tells a day at work, a remote day and a day off apart',
    changes: [
      'When your phone isn’t at work during Work, Bloom looks at the rest: holidays, your calendar, how far away you are, the work you logged, and how much you used work apps like Outlook compared with your usual day at work.',
      'Working remotely: Work stays and the commute comes off. Off: Work, the commute and After Work come off. It says what it saw, and one tap corrects it. It covers the last two weeks too.',
      'A holiday alone never takes Work off. If you get to work later, everything comes back.',
      'It only asks when the clues don’t settle it, and puts all such days in one question.',
      'An After Work block with your own tasks arranged inside it stays, and so do your meds. “I was at work” undoes any day.',
      'Time off (in Events) said it paused your repeating tasks but did nothing. It now takes Work off those days.',
      'The good-morning card goes away at noon.',
    ],
  },
  {
    date: '2026-12-24',
    summary: 'Food log, music genres, and more things compared',
    changes: [
      'Log food from the ⋯ menu on Today, or from “Have you eaten?”. You can take a photo in Bloom, and it keeps the photo’s time apart from when you ate. A photo is never counted as a meal until you say so. It stays on this device for up to seven days.',
      'Bloom can read calories off a package label for you to check. With a portion, it estimates the calories. Without both, it says unknown. What you log is listed in Insights → Mind & body.',
      '“I ate” is now kept for good. It used to be forgotten after 14 days. Tap Log food afterwards to add what it was to the same entry.',
      'Bloom now looks up the genres of songs in your ListenBrainz history. It sends ListenBrainz the song ids and nothing else. Your last 28 days show genres that kept turning up, with the mood you logged on those days.',
      'Patterns now also compare genres, breakfast and lunch, how long your phone was quiet overnight, and how much you logged or ticked off. They also look at what tends to follow a higher or lower mood. The same checks on later days apply.',
      'Moods are often whole numbers, and Bloom’s way of splitting higher from lower could miss a clear pattern. It now splits them more evenly.',
    ],
  },
  {
    date: '2026-12-24',
    summary: 'A calmer You page, and fairer counting behind it',
    changes: [
      'Insights → You opens with one thing to read and one question box. The box also answers questions about where your time went. Everything else is folded underneath.',
      'New: your last 28 days, drawn from what you logged. Waves are mood and energy, and the line breaks on days with no reading. Clouds are days you logged a physical symptom. Days with nothing logged are marked as unknown.',
      'Every pattern has an Evidence button with the days it was written from, the separate days it was checked on, the exceptions, and what else could explain it. Those days are now saved with it. Older patterns say so when their days weren’t saved.',
      'Bloom no longer reads a missing record as “didn’t happen”. Time at work counts as none only when your location records cover that day somewhere else, and a day with no symptom logged isn’t counted as a day without one. Patterns written under the old counting are kept but no longer shown.',
      'Low moods close together now count as one low spell, so one better mood is never counted several times. Bloom says how many had music recorded, and no longer compares them with the ones that didn’t, because a missing song may just not have been recorded.',
      'Tap “Not me” and it goes to Hidden by you, where you can put it back. Your marks don’t change the counts.',
      'The tabs are now at the top of Insights. The date picker, task records and time totals are at the bottom of You, under “Dates, tasks and time”.',
    ],
  },
  {
    date: '2026-12-24',
    summary: 'The study of you now forms theories and tests them',
    changes: [
      'Insights → You now opens with the one thing that stands out most, then a portrait of you built from what you’ve recorded.',
      'Bloom compares what your days held (phone, work, people, exercise, writing, skipped doses) with your mood, energy, feelings and body. When something goes together often enough, it writes a theory down.',
      'Each theory is checked only on days after it was written. It holds up or it’s dropped, and you can see the ones it got wrong.',
      'The portrait also shows what you write about next to what you do, things you’ve said about yourself, what came between a low mood and a better one, and what’s different this week.',
      'Your own words stay folded until you tap them. Anything can be marked “Not me”.',
      'All of this is worked out on your device. No AI is used, and nothing is sent anywhere new.',
    ],
  },
  {
    date: '2026-12-23',
    summary: 'Say a task didn’t happen, and fewer repeat questions',
    changes: [
      'When Bloom asks about a task that wasn’t ticked off, you can now answer “It didn’t happen”. The task stays on its day marked “Didn’t get to it”. Nothing goes to your inbox, and Bloom doesn’t ask about it again. Undo takes it back.',
      '“Did you do Walk Prince?” has the same answer: “No, it didn’t happen”. “No, put it in my inbox” is still there for things you want to do later.',
      'When Bloom asks what an app was for, the one-tap answers are now only short names you’ve used more than once. Sentences you wrote about one time no longer come back. Hold an answer and tap × to take it off.',
      'Bloom no longer stops you to say a task wasn’t ticked off on several days. Those dates are in Insights, under Task records. Meals can still be asked about, and Later holds that question for two hours.',
      'If you already logged your mood and body together, Bloom doesn’t ask about that same entry again.',
    ],
  },
  { date: '2026-12-19', summary: 'Open Inbox and new saved tasks in the task editor', changes: ['Tap an Inbox task to see its details before scheduling. Tasks Bloom took off the day can still go back where they were, be marked done, or be given a new time. New saved tasks use the same editor without a schedule.'] },
  {
    date: '2026-12-19',
    summary: 'Read offered times from a screenshot and recover interrupted routine copies',
    changes: [
      'Ask can read a screenshot on your device and show possible meeting times for you to review before comparing your schedule.',
      'If a repeating block is interrupted while copying its components, Bloom tries again when the connection returns without adding the same task twice.',
      'When a late ride arrives, After Work can put waiting tasks back without changing the recorded ride.'
    ],
  },
  {
    date: '2026-12-19',
    summary: 'Read an email photo into a Thought',
    changes: [
      'Tap Read photo text to review a draft subject and details read on your device. Edit the draft before pinning. Completing the Thought keeps the original and carries the approved text and photo into the dated task.',
    ],
  },
  {
    date: '2026-12-19',
    summary: 'Ask Bloom without making a plan',
    changes: [
      'Open Assistant and tap Ask to look up something you recorded. Bloom answers from your records on this device. It doesn’t send the question to the planning service, make a plan, or change your day.',
      'Tap a saved task to open the normal task editor. Use Schedule a copy only if you want to put it on your day.',
      'When you complete a photo thought, the original stays in Thoughts and the completed task keeps its photos and any text you wrote.'
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Tasks put back after a late day no longer land on each other',
    changes: [
      'When you get home after Work ran late, the tasks that waited come back on the day. Sometimes Piano came back at the same time as your reading. Now each one gets its own time.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Components come back each day on a repeating block',
    changes: [
      'On a block that repeats, like Morning routine, the components you add stay for every day it repeats. Each morning Bloom puts them back in the same order, with their checklists unticked.',
      'Adding, moving or removing one changes that day and the days after. A day you already arranged or cleared keeps what you did.',
      'On a block that happens once, components are still for that day only.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Routine steps set how long the task is',
    changes: [
      'An open task on Today can follow how long its steps usually take. Past and recorded tasks keep their original span. Brush teeth with its list is 17 minutes today, not a guess.',
      'As you go, the task stretches if a step runs long and ends sooner if you finish early, and the rest of the day moves with it.',
      'Steps inside steps (like floss under Brush teeth) show on the task and can be ticked there.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Hold to delete in Saved tasks and Inbox tasks',
    changes: [
      'Hold any saved task, preset, Inbox task or part for a moment and × marks show on all of them. Tap × to delete without opening it. Tap Done when you finish.',
      'Removing an automatically saved preset asks first. Today and After work tasks still open for scheduling; the picker does not delete those tasks.',
      'Saved tasks show their category color instead of grey.',
      'Repeating tasks you keep ticking over several days show up in Saved tasks, without sleep or duplicates.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Count unchecked tasks after their time ends',
    changes: [
      'Insights counts an unchecked scheduled task as missed after its time ends. It still shows which tasks you marked yourself and which the clock checked off.',
      'The mood comparison uses explicit task outcomes. Bloom does not create completion or missed-task notes for unchecked tasks.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'See subtasks inside their Focus step',
    changes: [
      'Focus groups subtasks under their parent and names that parent above the active timer.',
      'The thin inner ring shows subtasks inside their parent’s time, not as extra time.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'See timed steps next to the planned routine',
    changes: [
      'The day and Focus Now show how much time you actually recorded on checked steps. A step’s timed parts count inside it, not a second time.',
      'Focus labels the scheduled window and open-step estimates separately.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Compare logged mood on task days',
    changes: [
      'Insights can compare mood check-ins on days a repeating task was marked done or missed, when enough past days have both records.',
      'It shows how many days were compared. This doesn’t say which happened first or whether one caused the other.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Look back on a busy day',
    changes: [
      'Timeline has a quiet Look back button for saving a quick note, mood, or physical-health rating without picking a time.',
      'Memory cues show what Bloom already has for that day. Estimated times are labeled, and a blank time stays unknown.',
      'These notes are separate from timed check-ins and don’t add or change timeline activities.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Keep recorded times where they belong',
    changes: [
      'The earlier composition method was paused to keep fixed appointments and recorded tasks intact. Its saved layouts were left untouched.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Remove a task without opening it',
    changes: [
      'Hold a Saved or Inbox task in the picker to show ×, then confirm its removal. You can also use ⋯ instead of holding.',
      'Removing a saved task does not change anything already scheduled. Clearing a task that needs a new time today keeps its repeating schedule.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Color and suggestions in Saved tasks',
    changes: [
      'Saved tasks show the color of their main label unless you chose a different task color.',
      'After three days of checking off the same repeating task in the past 30 days, Bloom saves a reusable copy without changing the repeating task. If you remove the saved copy, Bloom won’t make it again.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Good morning is one line now',
    changes: [
      'The ten-minute morning session is gone. When you get up, Bloom shows Good morning with one affirmation in a small card that never blocks Today.',
      'Seeing or dismissing the card does not record a completed session. Your own mantra is one of the lines it shows. You can change it in Insights settings under Good morning.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Put tasks inside a block',
    changes: [
      'Open a future time block’s menu and choose Add a component. Pick a flexible task on that day or make one copy from Saved tasks.',
      'Move parts up or down and the block fits around them. Appointments and time you already recorded stay where they are.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'See repeated misses in Insights',
    changes: [
      'Insights shows when you marked the same repeating task “Didn’t get to it” on three or more days. Open a result to see its dates and how many outcomes were actually recorded.',
      'Blank tasks and automatic ticks no longer count as proof of how a plan went in Insights.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Keep the saved copy of a repeating task',
    changes: [
      'If one day of a repeating task already has a saved copy, Bloom shows that copy instead of asking you to edit the original day again.',
      'If another device saves the same occurrence while you are editing, Bloom keeps your draft open and does not overwrite the saved copy.',
    ],
  },
  {
    date: '2026-12-17',
    summary: 'Sleep ends at your next task',
    changes: [
      'When something in the morning starts before Sleep was planned to end, like the morning routine moved to 5:30, Sleep now ends when it starts.',
      'When the first thing is a little later than planned, up to three hours, Sleep runs on until it starts. A wake-up time you logged still decides.',
    ],
  },
  {
    date: '2026-12-16',
    summary: 'No second “How are you?” right after you answer',
    changes: [
      'When you’ve answered how you are in the last half hour, starting bedtime goes straight to your day without asking again.',
      'The late-night question about sleep, and Mind & Body, also wait until half an hour after your last answer.',
    ],
  },
  {
    date: '2026-12-15',
    summary: 'What didn’t fit is in Inbox tasks too',
    changes: [
      'A repeating task that needs a new time after a late start, like Walk Prince before a meeting, also shows at the top of Inbox tasks for the rest of that day, marked “Needs a new time today”. You don’t have to move it there first.',
      'Put back keeps it on today. Giving it a day or a time makes a one-off copy there. ✓ ticks it off, and ✕ clears it from Inbox tasks.',
    ],
  },
  {
    date: '2026-12-15',
    summary: 'Find what didn’t fit in the morning',
    changes: [
      'When the morning starts late, the routine moves with its first task. Fixed plans stay put.',
      'A task that no longer fits stays visible. Use Keep to make room later, or Move to Inbox to find it under Saved tasks.',
      'Mind & Body asks once even if two things trigger it. Later gives you two hours, even if you reopen Bloom.',
      'Marking a task missed no longer edits activity history. Undo or Take off removes the mark without changing a checkmark.',
    ],
  },
  {
    date: '2026-12-15',
    summary: '“I didn’t get to it”',
    changes: [
      'A task’s ··· menu, and the ⋯ menu on its sheet, now have “I didn’t get to it”. Bloom records that it was planned for that day and didn’t happen, and the task says “Didn’t get to it”.',
      'Unticked tasks on past days say “Didn’t get to it” too, and so does a task you un-tick after its time.',
      'Ticking the task after all takes the words off. The same menu can also take them off.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Registration and joining are separate',
    changes: [
      'Bloom puts rooms from event notes under the title, including “In person” rooms and lists of locations. A registration form says Register, not Join online, and doesn’t clear the missing room or join warning.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Where a meeting is, at the top',
    changes: [
      'When a task’s notes give a room or a place, it shows right under the task’s name as “Where: …”, with a Join online link when there’s a video link.',
      'Notes now open to their full length, so no line is hidden in a small box.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Songs show up again right away',
    changes: [
      'The songs you heard show on your Timeline as soon as Bloom opens, from what this phone already has, even before ListenBrainz answers.',
      'Listening settings now say when the last song was heard. If that time is days old, Spotify has stopped sending songs to ListenBrainz.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Show missing meeting locations before saving',
    changes: [
      'When Bloom imports a meeting, it keeps the room and joining details from the invitation in Notes. If neither is in the suggestion, Bloom flags that before you save and lets you edit the notes.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Keep drafts when a save fails',
    changes: [
      'New labels get their own ID so a name already used on another device can’t block the save. If a save fails, your draft stays in the editor.',
      'Bloom keeps the task editor open if it cannot save. When a Timeline edit saves to another date, the Timeline follows the task there.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Schedule changes use free time first',
    changes: [
      'Moving the first task in a flexible block can move the block with it. Shift all only moves tasks the change reaches after using the free time between them.',
      'A time you save for After Work wins over the start Bloom estimated from your departure.',
      'Music refresh checks the current ListenBrainz account and says when history couldn’t finish syncing.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Moving a block brings what’s in it, and overlapping pills keep their color',
    changes: [
      'When you change a time, the shift choices now include tasks whose planned start has come but that you haven’t ticked or started. Moving a block like Morning routine also offers the unticked tasks that were inside it.',
      'When two tasks overlap, the earlier pill keeps its full color down to where the next one starts. Only the part behind the next pill or block is see-through, and the next pill is drawn on top, so the overlap shows. A pale pill now only means it’s ticked.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Sleep follows what you recorded, and repeating tasks wait while Work runs late',
    changes: [
      'The Sleep block starts at the bedtime you logged, or when you saved Goodnight, and ends at the wake-up you logged. With nothing recorded it stays where you planned it, marked Plan.',
      'When Work runs late and you’re not home, repeating tasks planned after Work come off the day too, and come back when you get home if they fit before bed. They come back on their own, with no tap. Meds, Wind down and Sleep stay where they are.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'A Now or Top button while you scroll, and step minutes you can change',
    changes: [
      'While you scroll the timeline, one small button shows above ⋯: Now when you scroll down, Top when you scroll up. It goes away when you stop. Now also brings you back to today from another day.',
      'Tap the minutes beside a checklist step to change how long that step should take.',
      'Tap the time on a task that sits inside another one to change its time straight away.',
      'The task sheet shows steps inside steps, and you can add them there too.',
      'The presets at the top of a new task wrap onto more lines instead of scrolling sideways. Three show at first, and Show all presets shows the rest.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Today: fixed events stay in view, and a Tomorrow button for loose tasks',
    changes: [
      'An event with a fixed time, like a meeting, now stays in view when the block it sits inside is folded, so you can see it coming.',
      'A one-off task with no time today has a Tomorrow button. Tap it to move the task to tomorrow. Undo puts it back.',
      'When Bloom can’t move a task because something after it keeps its time, the note now says that, instead of saying both have fixed times.',
      'Editing any block keeps the color and icon it showed, not just Sleep.',
      'When tasks move up to fill a gap, two of them no longer land on the same minute. Each one starts after the one before it ends.',
      'Medication “last 7 days” counts seven calendar days, also in the week the clocks change.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Subscribed calendars show the right day and the right time',
    changes: [
      'A meeting that repeats on a set weekday of the month, like the 2nd Tuesday or the last Friday, now lands on that day each month.',
      'An event set in another time zone, like 9 AM New York, shows at your own time (8 AM in Rochester), including across daylight-saving changes. Outlook calendars that name zones like "Eastern Standard Time" are read the same way.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Claude and ChatGPT time no longer counts stray website lookups',
    changes: [
      'A tab left open or the phone refreshing in the background looks up claude.ai or chatgpt.com now and then. Those scattered lookups no longer join into one long sitting, like the 423-minute one that showed before.',
      'A sitting now comes from the app being open, or from lookups back to back for 15 minutes or more. A few lookups right next to a sitting still count toward it, but they never join two sittings into one.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Saved tasks: folder chips show whole, search finds After work, and a saved task’s length can be fixed',
    changes: [
      'The folder chips under the search box show at full height on iPhone. When there are more than fit, the row scrolls sideways.',
      'Searching Saved tasks also finds what waits under After work and today’s tasks with no time. Each one has a small tag saying where it is.',
      'Tap a saved task, then Edit saved task, to change its name, length or anything else. Use it to set Drive Home back to its real length.',
      'Save to Saved tasks keeps the length the task sheet shows at that moment. A task you ran with no end time is saved with no length, since that one run’s time is not how long it usually takes.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'The finished-day coin only counts what you ticked',
    changes: [
      'The gold coin and “Everything you planned is done” now need every task you planned that day ticked by you. A tick Bloom made by the clock, like a routine step or a task inside a block, does not count toward it.',
      'A task still running or planned for later that evening, and a block you are still in, count as not done yet. Tonight’s sleep, and anything that starts at goodnight or after, are left out.',
      'If you untick something after the gold coin was given, the coin keeps its gold look, but “Everything you planned is done” no longer shows when you open it again, and the calendar no longer says so when you hover over that day.',
    ],
  },
  {
    date: '2026-12-14',
    summary: 'Overlapping tasks layer cleanly, and a task with no end time counts as what you are doing',
    changes: [
      'Where two tasks overlap, no connecting line is drawn over the faded earlier pill, and the later pill stays solid on top of it, finished or not.',
      'A task that runs into a time block, like Drive Home into After Work, stays a task. Its faded pill sits behind the block instead of turning into an empty block of its own.',
      'While a task with no end time is running, Do this now shows it, and the free time after it only counts down to the next task instead of offering to start it. Past an hour the timer reads 1:23:02.',
    ],
  },
  {
    date: '2026-12-13',
    summary: 'Overlaps layer the original timeline pills',
    changes: ['An earlier pill stays its full length in the same lane, translucent behind the next pill or container. No extra overlap labels or side rails, and no changes to saved times.'],
  },
  {
    date: '2026-12-13',
    summary: 'Bedtime has a Close button, and a blank end time runs on the timeline',
    changes: [
      'Tap the × to leave any step of the bedtime flow. Closing does not save a check-in, skip bedtime, or launch a Shortcut.',
      'For a flexible one-off task, leave End blank. The timer runs on its own Timeline row after the start. Set an end time or tap End now to draw the finished span as a pill.',
    ],
  },
  {
    date: '2026-12-13',
    summary: 'Overlaps show as translucent pills',
    changes: ['The part of a task that overlaps another row or time container stays visible as a translucent pill. This also works when the earlier task itself becomes a container. Your saved times do not move.'],
  },
  {
    date: '2026-12-13',
    summary: 'Overlapping tasks still look simultaneous after they end',
    changes: ['Finished timeline rows show which tasks overlap and for how long. Bloom keeps your recorded times and saves no schedule changes.'],
  },
  {
    date: '2026-12-12',
    summary: 'Timers, past events, and what is playing now',
    changes: [
      'Give a one-off task a start time and choose Run until I tap End now. Today keeps counting until you end it without shifting the rest of your day.',
      'Moving an event into time that has already ended checks it off. An overdue task you have not rescheduled stays open.',
      'Now Playing shows live playback only. Finished listens stay in Songs, and opening a rating still lets you finish it after the song ends.',
      'With named iPhone Shortcuts, Bloom can ask what a session in ChatGPT, Claude, or WhatsApp was for when you return. It measures app use, not call or browser activity.',
    ],
  },
  {
    date: '2026-12-11',
    summary: 'One way to schedule tasks and one way to check in',
    changes: [
      'Use the same date and time sheet from the timeline, Saved tasks, Commitments and Inbox. Moving a one-off task keeps its notes, reminders and checklist.',
      'Saved task folders have room to display, and the search stays above the phone keyboard.',
      'Check-ins use the same clouds, feelings and body options. When Bloom asks about a specific time, you can log how you felt then, how you feel now, or both.',
      'From Academia to Industry and its Q&A lunch are fixed on Friday at 11 AM and noon if their start times were missing.',
    ],
  },
  {
    date: '2026-12-11',
    summary: 'After a late night, Bloom opens the usual check-in',
    changes: [
      'Use the mood clouds and log how you feel in your body or mind. You can log either one on its own or both together.',
    ],
  },
  {
    date: '2026-12-11',
    summary: 'Friday, Dec 11 is back the way it was planned, and the moves that broke it are fixed',
    changes: [
      'At 1:24 AM the Q&A lunch was saved at midnight, and moving it to noon moved the whole day 12 hours later. Rise and Shine went to 7 PM, Work went to the evening, and lunch, the walk to the pub and the way home went to Saturday',
      'Now a move of more than 3 hours, or a move from midnight, only moves the tasks it lands on. The rest of the day stays where it was',
      'Moving Sleep later now keeps its 7:00 end. Your wake-up, the drive and Work stay put',
      'When a task has no time yet, the time wheel opens on 9:00 AM between midnight and 6 AM. Picking 12 on it means noon unless you pick AM',
      'Reschedule opens on today, not on a day that is already over',
      'Friday is put back once, the next time Bloom opens: the morning from 7:00, the drive at 8:15, Work at 8:50, the afternoon and the way home. Check email is at 1:30 so it no longer sits on Lunch. Your own changes stay: Bus to work at 30 minutes, the seminar at 11:00 and the Q&A lunch at noon',
    ],
  },
  {
    date: '2026-12-11',
    summary: 'Your phone and computer no longer undo each other\'s task notes, saved tasks or check-in answers',
    changes: [
      'Task notes, subtasks and times, your saved tasks, and the mind check-ins (meals, song pictures, sleep notes) were each saved as one whole copy, so a save from one device could put back what the other had just changed',
      'Now each save only changes what you changed on that device. An edit made on the other device stays, and a delete stays deleted',
      'If one tab breaks, only that tab shows "This screen stopped working" with a Try again button. The other tabs keep working, and the error is saved so it can be fixed',
      'These two problems, and the other edits that came back undone on Dec 10, are now checked before every update to Bloom goes out',
    ],
  },
  {
    date: '2026-12-11',
    summary: 'Getting home counts as leaving work, and "Have you eaten?" no longer adds to your day',
    changes: [
      'When your check-ins log a car or bus ride home, Bloom takes it that you left work, even if Work was never marked done. Work ends when your planned way home began',
      'So the bus home no longer shows up again after 9 PM, and walking Prince no longer counts as still being at work. Your evening stays on the day',
      'A walk your check-ins log is named the way you name your walks: "Walk Prince", not "Walk". Tonight\'s 8:10 walk was renamed',
      'Your answer to "Have you eaten?" is kept as a note and puts nothing on your day. It still counts as a meal you had',
      'Typing "no" or "not yet" in its box counts as Not yet, and Enter no longer answers for you',
    ],
  },
  {
    date: '2026-12-11',
    summary: 'Edits stick when your phone and computer both have Bloom open',
    changes: [
      'If another device changed something and you set it back to how you had it, Bloom now saves that. Before, it could skip the save because it looked like nothing had changed',
      'An edit you make while Bloom is still fetching the latest from the cloud is kept. Before, the fetch could land a moment later and put the old version back',
      'After an update goes live, opening Bloom checks for the new version instead of reusing an old copy of the page, which could show a blank screen for a few minutes',
      'Focus step times and sub-steps from your phone and computer are kept together. Before, whichever saved last could undo the other\'s',
      'Rows that start with Walked, Drove or Biked get the matching travel icon',
      'A scanned receipt uses today\'s date where you are, not the date in London, so an evening scan no longer lands on tomorrow',
    ],
  },
  {
    date: '2026-12-11',
    summary: 'On the bus home, Bloom asks once whether to start your evening',
    changes: [
      'When your phone shows you on the move after Work\'s planned end, Today shows "On your way home?" once that day',
      'It plans tonight from when you\'ll be home: your flexible things in order, around work, plans with people and sleep, which stay where they are',
      'It works back from the first thing tomorrow morning, so you can be asleep in time for it. It uses the sleep your fine days have followed in the last 4 weeks of your records, or your sleep setting until there are enough nights',
      'If your check-ins have been lower after your busiest days, it keeps 30 minutes free before bed and says so',
      'Anything that doesn\'t fit starts unticked. Tick or untick anything, then tap Start my evening. Nothing moves until you tap it, and Undo puts it all back',
      'Not now puts the question away for the rest of the day. While it\'s up, the Left work? card stays out of the way',
    ],
  },
  {
    date: '2026-12-11',
    summary: 'The mood blob stays on the now dot, and the way home is shown after Work',
    changes: [
      'The mood blob on the left now sits level with the now dot whenever the dot is on the timeline. Before, any task drawn out of time order, like Work running late or a done task left in place, could pull it up or down to the wrong row',
      'While Work runs past its end and you haven\'t ticked it, the bus and the drive home are shown starting when Work now ends, one after the other. Their saved times stay as they were, so opening Bloom again can\'t push them later',
      'Walk Prince is no longer treated as part of the way home. Only a bus, a drive, a ride or a walk to somewhere counts',
      'The Off work card now asks "Left work?". It lists your evening with the time each thing would start, and fixed plans like IMM 5100 prep show as staying, with no box to untick',
      'Yes, I\'ve left lines up your evening from then. Not yet puts the question away for half an hour. Unticked one-off tasks wait in Saved tasks',
      'Things Bloom took off the evening while Work ran over now show on the Left work? card too, so Yes, I\'ve left brings them all back',
      'While Work runs over, work, social and sleep items stay on the day, like the card already shows. Only flexible things wait in Saved tasks',
      'Bloom now knows you\'re home from where your phone spends the night, even without a saved place called Home, so the evening comes back once you get in',
      'Reschedule and Start now leave anything you ticked yourself where it is, ticked',
      'The song card on Today stays for 45 minutes after a song starts, so it no longer disappears between songs. Before, it went away 12 minutes after a song started',
      'Bloom now runs a set of checks on a copy of the app before every update goes live, at set clock times on a day like Dec 10, and the update waits if any of them fail',
    ],
  },
  {
    date: '2026-12-11',
    summary: 'Give a song your own picture, and add your own words for how it felt',
    changes: [
      'In the song sheet, tap the cover (the square with the small camera) to pick a picture. It becomes that song\'s picture from then on, on the card on Today and in the listening sheet. "Use the song\'s own cover" puts the old one back',
      'Under What it did, tap ＋ Your own, write what it did, and say whether it was good for you, hard on you, or neither',
      'Keep it adds it to your chips for every song after this. Just this time puts it on this answer only, with a dashed edge',
      'Hold one of your kept ones to take it off your list. Songs you already rated with it still show it',
      'Your own ones count in the mood links the same way the built-in ones do, by the good or hard you picked',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'Hold the line beside your timeline to log how you were at an earlier time',
    changes: [
      'Press and hold the time column or the line on Today at a past time. The same mood and body sheet opens, set to that time',
      'Keep holding and slide up or down to cover a stretch, like 1:00 to 2:30. The times show beside your finger while you hold',
      'A press on a task still moves that task, and a press below now on Today does nothing',
      'In the streak calendar, the Started and Ended time boxes now fit inside their cards on the phone',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'If you are still at work after Work should end, the rest of your evening waits in Saved tasks',
    changes: [
      'Work no longer ticks itself off when its planned end passes. While you are still there, it stays open, and its end moves to the next five minutes, or to the end of something you planned inside it, like the 4:15 stain',
      'Everything after Work that isn\'t pinned leaves the timeline and goes to an After work group in Saved tasks. Pinned things, like IMM 5100 prep, stay where they are. Nothing in that group sends a start alert',
      'The bus and the drive home stay on the timeline at their own times. Bloom no longer moves them by itself while you are at work: on Dec 10 it kept pushing them later, to 9:35 PM',
      'While the evening waits in Saved tasks, the After Work band is left off the day, so there is no empty box. Anything still timed in that stretch, like IMM 5100 prep, shows as usual',
      'When your location shows you home, Bloom puts the After work tasks back on your day, in their usual order, as many as fit before your bedtime for tomorrow\'s first pinned thing. The rest stay in Saved tasks, where you can give any of them a time',
      'Tap Work done, or Start now on the bus, and Work ends then',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'Moving a task earlier only offers the tasks it can actually pull up',
    changes: [
      'The Reschedule the rest list now shows only the tasks between the one you moved and the next pinned thing, all ticked. Before, it listed pinned things like the stain handoff and the walk to the pub, and ticked everything after class, Baustin and happy hour, which those fixed events hold in place',
      'A walk, drive or bus that gets you to a pinned event stays timed to that event',
      'Nothing is moved to before now, or onto something pinned',
      'A task that moves up can no longer land inside a hands-on lab step like blocking or the stain. It goes to just after the step, or stays where it was',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'Saved calendars no longer go missing, and a removed one can be put back',
    changes: [
      'On Dec 8 the list in Settings → Calendars was saved over with an older copy that had only the Family Calendar, so your Mayo calendar stopped showing. A Bloom window that had been open since before you added a calendar saved its own older list whenever you switched a calendar on or off, renamed it or added one',
      'Each of those changes now touches only the calendar it is about, and is saved onto the list as it stands at that moment, so a window that is out of date can no longer drop a calendar',
      'Coming back to Bloom reads the list again, so a calendar you add on your phone shows up on your laptop without restarting',
      'Settings → Calendars has a Removed calendars section. A calendar you remove stays there for two months with its link, and Put back subscribes to it again. Calendars that dropped out of the list in the last week on this device show there too',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'Starting a task early or late moves it to when you started it',
    changes: [
      'When you open Focus on a task, or tap Start now, before or after its card time, the task now starts when you started it and keeps its own length. Starting the 9:10 walk at 9:05 makes it 9:05 to 9:10, and the timer counts 5 minutes',
      'Started early, the tasks after it move up to match, as far as the next pinned thing. Coffee with Ann stays at its time',
      'Started late, the tasks after it move later by the same amount, as before. Undo puts it all back',
      'The Focus timer counted to the card\'s end time, so opening it early showed extra minutes. Before a task\'s start it now shows the task\'s length',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'The song you are listening to shows on Today, so you can rate it and say how it felt',
    changes: [
      'While a song plays on Spotify, a small card in the bottom left corner of Today shows it with its cover. After it ends, it stays for about 12 minutes as "Just played". Bloom asks ListenBrainz about every 30 seconds while Bloom is open',
      'Tap the card to give the song 1 to 5 stars, pick what it did (Soothed me, Lifted my mood, Energized me, Helped me focus, Moved me, Nostalgic, Brought me down, Agitated me, Made me anxious, No effect) and add a note. What you saved then shows on the card. The × hides the card until the next song',
      'Every song in the listening sheet on the songs lane can be rated the same way, so you can rate one later. What you saved shows under it',
      'Ratings are saved with the rest of your settings and reach your other devices',
      'The mood study now also sets your moods beside songs you said were good for you (soothed, lifted, energized, focused) and songs you said were hard on you (brought you down, agitated, anxious). It speaks once there are enough moods on both sides, the same as the other links',
      'Insights → How you\'re running → Listening shows how the songs you rated over the last 30 days added up',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'Three times as many icons, and Bloom\'s own icons where phone emojis used to be',
    changes: [
      'The icon picker has 744 icons now, up from about 240, in the same filled style. Two new groups, Animals and People & Social, and many more for the lab, study, food, travel and home',
      'More names pick a specific picture on their own: thaw shows a freezer, stain a dye drop, flow a dot plot, Aurora a laser, MCAT a question, climbing a carabiner, laundry a washing machine, and so on, so the same few pictures repeat less',
      'The pin next to Fixed time, the arrow next to Happens during this and the palette on the icon badge are Bloom icons now, not phone emojis. The same goes for Inbox, folders, the camera, play and skip buttons, download and upload, the places and travel marks, and the menus on Today',
      'The little flowers that pop when you finish a task are drawn as Bloom icons in each season\'s colours',
      'If an emoji is saved on a label or task from before, Bloom shows its matching icon in its place',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'A walk shows a walking person, not a car',
    changes: [
      'Walk to Bravo Espresso showed a car because it started out as a drive and kept the drive\'s picture when it was renamed. When a row\'s name starts with how you get there (walk, drive, bus, bike, train) and its picture shows a different way, the name wins now',
      'A row with no picture of its own now shows what its name is about before its label\'s picture, so "Coffee with Ann" shows a cup even though it sits under Personal',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'A good condition rated high now shows green, not orange',
    changes: [
      'A strong Healthy, Calm or other good condition reads green, with words like "More than usual" or "Really good". Before, Healthy at 6/10 showed an orange dot and "Moderate", the colour and word used for something like a migraine',
      'Conditions you would rather not have, like a migraine, keep the Mild, Moderate, Severe wording and the cool to hot colours',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'When you run late, the rest of your day moves with you, Work included; when a flexible task comes off, what follows moves up',
    changes: [
      'Tapping Start now on a task whose time has passed starts it now and moves everything after it later by the same amount. Before, it only nudged the tasks it ran into and left Work where it was',
      'Moving a task later, making it longer, moving a block like Work later, or shifting the whole day all do the same: everything after it moves by the same amount, Work and other blocks included',
      'Pinned things stay where they are: anything with Fixed time on, a class or meeting, and an event with someone like coffee with Ann. A task you have ticked off stays too',
      'If a task would land on a pinned event, it goes to just after it. A walk or trip that gets you to that event stays right before it, so the clash flag shows you would be late rather than moving the walk to after the coffee',
      'Deleting a flexible task, taking it off today, or making it shorter lets what comes right after it move up into the time it leaves. This morning, deleting Clock In would have moved the walk to Bravo from 9:15 to 9:10. The moving up stops at the next pinned event or after a free half hour, and nothing moves to earlier than now',
      'Undo puts the moved times back. After a delete, the first Undo puts the times back and the second brings the task back',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'Coming back to Bloom now shows tasks moved on another device or by Claude',
    changes: [
      'Each time you switch back to Bloom it reads your tasks, ticks and task details again. Before, only a full close and reopen did that, so this morning your phone still showed the bus at 8:25 and work at 8:30 after both had been moved later',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'A study session the MCAT tutor has started but not closed no longer shows as done on your day',
    changes: [
      'Bloom used to mark an MCAT walk as done, with a made-up length, as soon as the tutor wrote down its start time. This morning\'s walk showed as done for 23 minutes from 8:12 before the tutor had saved how it ended',
      'Now the block appears once the tutor saves an end time or closes the session, with the real length. A block already on your day keeps showing until then',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'To-dos you jot down while doing something else are saved as tasks once you finish that step',
    changes: [
      'Write something like "I need to…", "need to…", "remember to…", "don\'t forget to…", "gotta…" or "To do:" in a sub-step you add inside a step, in a task\'s checklist or notes, or on the Notes page in Settings, and Bloom picks it out',
      'It is saved once that step or task is ticked (or the next day if it never is). On the Notes page it waits until you have stopped typing for two minutes',
      'If a saved task, or a step inside one, already covers it, nothing new is added. "I need to order sunscreen" counts as covered by Sunscreen on your Shopping list',
      'Something to buy (buy, order, pick up, get…) goes on your Shopping list as a step when that list is open. Anything else becomes a new task in the Inbox, with a note saying where you wrote it',
      'A sub-step that was a to-do comes out of the routine step afterwards, so it does not show up again tomorrow',
      'Bloom shows what it did, such as "Saved as a task: Call the pharmacy", with an Undo that takes the task back out and puts the sub-step back',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'A walk to a place no longer gets folded into your dog walk',
    changes: [
      'Walking somewhere, like "Walk to Bravo Espresso" or "Walk back to work", is now treated as getting there, not as the same outing as a walk with Prince. Before, Bloom put the 8:55 walk to Bravo inside the 8:10 walk with Prince, so Do this now showed it as step 1 of that walk',
    ],
  },
  {
    date: '2026-12-10',
    summary: 'Do this now: the one step to do, and Focus Now, the checklist on the day and the card all keep one record of what is done',
    changes: [
      'A Do this now card sits at the top of Today. It shows the one step to do right now (for Rise and Shine: Drink water, then Brush teeth, and so on), which task it belongs to and which step of how many. Tap it to open Focus Now on that task',
      'Tasks are taken in the order they start. When two overlap, the one that starts first comes first and the other follows it. A task at a fixed time, like a meeting, comes first once it has started. When nothing is on yet, the card shows what is next and when',
      'Focus Now, the checklist on the day and the Do this now card now read one record of what is ticked today. Moving past a step in Focus Now ticks its box on the day; ticking or unticking a box on the day does the same in Focus Now. Before, the card had its own separate screen and timer and could show a different step',
      'Sub-steps you add inside a step in Focus Now now show on the day under that step, and can be ticked there too',
      'Opening Bloom with ?now=1 at the end of the address opens Focus Now on the task Do this now points to, for a Shortcut or a home-screen link',
      'Checklists on the day are now white rows like the ones inside a task, open from the start, each with its minutes. The step you are on in Focus Now is marked "now"',
      'Step minutes now fit the time the task has. Before it starts, the steps share its whole length. Once it has started, the steps still open share only the time left to its end. Before, Rise and Shine opened at 7:53 with 17 minutes left still showed 30 minutes of steps. Focus Now\'s ring and the checklist on the day work this out the same way, so their minutes match',
      'Focus Now has white text on every task. Before, a light task colour (Rise and Shine, the Morning routine) gave dark text. The colour is now deepened just enough for white to read',
      'The next task gets a Focus Now button too when it has a checklist, so you can start it a little early',
      'A task with no checklist of its own now takes what sits inside it as its steps. Focus Now on Walk Prince splits the ring into MCAT morning walk and Rise and Shine, with Rise and Shine\'s own boxes inside its part',
      'In Focus Now, ticking a sub-step (one you added inside Drink water, say) ticks only that sub-step. The step it sits under stays open until you tick it yourself',
      'A ticked step in Focus Now can be opened again: tap its name or its tick. Its sub-steps still show, its clock carries on from the time it had, and the box on the day is unticked',
      'When you time the MCAT walk in Focus Now, Bloom keeps when you actually did it (start, end, minutes), whatever time the tutor\'s log comes in at, so the tracker can go by your real time',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Insights → Goals now counts your hours at work toward MBL/CLL',
    changes: [
      'Your hours at work are read from the iPhone check-ins at the place your Work block happens (the Harborview Building): from when you arrived to when the phone was next seen somewhere else. No clock-out button is needed. On Tuesday that was 9:44 AM to 4:39 PM, 6h 55m',
      'Those hours count toward MBL/CLL, so it is no longer left out of the ranking. Lab steps you ticked are part of those hours, not added on top, and Claude or ChatGPT time during work is not counted a second time',
      'The MBL/CLL row shows how much of it was time at work. The advice that compares your goals still looks at time outside work, so it starts from MCAT as before',
      'Things labelled career (Clock In, Check email) now go with MBL/CLL instead of with your applications',
      'A day the phone sent no check-ins from work counts only the lab steps you ticked that day',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Insights → You now sets each mood beside what came before it, and a link it finds can bring one more Look after me check-in: "A break?"',
    changes: [
      'A new group on the You page, What goes with your mood, compares the moods you logged after a Claude or ChatGPT sitting of an hour or more, after climbing or a workout, near music, and while a tiring state (such as Sleepy) was on, against your moods at other times. Journal entries with a mood count too',
      'Each comparison only shows once there are at least 3 moods on each side, from 2 days or more, and it only counts moods from when Bloom could see that thing. It says how sure it is (first guess, early pattern, likely), and you can mark it True or Not me like the rest',
      'Today one shows: moods logged while a tiring state was on. Claude and ChatGPT sittings only go back to Dec 7, and almost every mood since was logged within 3 hours of one, so that one has nothing to compare against yet',
      'A break?: when a Claude or ChatGPT sitting has run 90 minutes with no 12-minute break, and that link has been found (early pattern or surer, and not marked Not me), Look after me can ask "A break?" with what was recorded. It keeps the same limits: at most two a day, 8 AM to 10 PM, never after goodnight, "Not today" stops it for the day, and the Look after me switch turns it off',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Bloom now flags two things in different places that overlap, or that leave too little time to get from one to the other',
    changes: [
      'Bloom works out where a task happens from its name and notes: lab steps like Thaw, Blocking, Stain, Comps and Refill LN2 are at the lab; "Coffee at Bravo" is at Bravo; coffee, lunch, dinner, drinks and happy hours are out; a "Location:" line in the notes, or a place set on the task, names the place. Anything else, like Breakfast or a Zoom chat, has no known place and is never flagged for this',
      'When two things in different places overlap, the later one says so in a box, for example "Coffee with Rosa Hale and Thaw overlap", with a button that moves the lab step to after the coffee, leaving time to get back. Lab steps after it move along. An outing with someone keeps its time; lab steps are the ones that move',
      'When two things in different places leave less than 15 minutes between them, the box says how many minutes there are, for example "5 min to get from Stain to Coffee with Rosa Hale". If both have a place set, Bloom uses the distance between them instead of 15 minutes',
      'Coffee no longer holds a lab step inside it on the timeline. The two show as separate rows, so the overlap is visible',
      'Lab steps you start and leave running (Thaw, anything starting with "Start", Incubate, Spin down) only count at their first and last 10 minutes. Going out in between is fine, as long as there is time to get there and back',
      'Nothing moves until you tap the button, Undo puts it back, and "Keep as is" hides the box for those times',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Insights → Goals: your Claude and ChatGPT time is recorded by itself, ranked against your goals, with one thing to try for what stands out',
    changes: [
      'Time with Claude and ChatGPT is now recorded without you naming it. Bloom reads the phone\'s opened and closed signals for both apps and the website log from your laptop, and joins stretches under 12 minutes apart into one sitting',
      'Each sitting takes the name you gave it, if you named that time ("Duet Development") and the name says what the work was. Otherwise it takes the DUET project most of that hour\'s messages were about, like "DUET · DCs across MBL to CLL"',
      'Goals shows where your recorded time went against a ranked list of your goals. MBL/CLL is first, because you said on Dec 9 it is the highest priority. Bloom does not count your work day by the hour, so MBL/CLL is listed but left out of the comparisons; they start from MCAT. Building Bloom and DUET is its own row',
      'What to try: when something stands out, it says what was recorded and one change to try. For example, sittings past midnight on 3 of the last 7 nights, or app building taking more time than your first goal',
      'Your goals are listed at the bottom. Tap Change to rename, reorder, add or remove them, or to change the words that count toward each one',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Bloom can hand your wake time to an iPhone Shortcut that sets your alarm',
    changes: [
      'A web app can’t set the iPhone alarm, so Bloom gives the time to a Shortcut that can. The steps to make it are in ALARM.md',
      'The wake time is a wake-up on your schedule (anything called wake up, get up, alarm, or Rise and Shine). With none, it is the morning’s first timed thing less your minutes to get ready (60 to start), or your up-by time if that is earlier',
      'In How you’re running → settings → Sleep & evenings: type the Shortcut’s name under Alarm Shortcut, and set the minutes to get ready. The next wake time is shown there, with a Set alarm now button',
      'When an alarm Shortcut is named, Done at goodnight opens it with the wake time instead of the sleep Shortcut. The alarm Shortcut can run the sleep one at its end',
      'Goodnight now comes eight and a half hours before that same wake time, so on a morning that starts with a 9 AM plan and no wake-up, it comes an hour earlier than before',
      'There is also a link that answers with the wake time, for a Shortcut that runs while Bloom is closed (Settings → Connections → Location & phone signals, under Wake-up alarm). It needs a connection that reaches Bloom',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'When a later night pushes your morning into something with a set time, Bloom now moves your wake-up earlier so the morning fits',
    changes: [
      'Your morning here is your wake-up task (Rise and Shine) and the tasks right after it, like the walk and breakfast',
      'When you push something later and the rest of the day slides with it, things you put on that one day, like coffee with Ann at 9, now stay where they are, the same as a class or anything marked fixed',
      'If that slide would make your morning run into one of them, Bloom moves your wake-up and the rest of the morning earlier for that day, so the morning ends when the event starts. The note at the bottom of the screen says the new wake-up time. Undo puts it back',
      'If the morning runs into an event some other way, for example you moved Rise and Shine yourself, Rise and Shine says so in a box, for example "Your morning runs into Coffee with Rosa Hale at 9:00 AM", with "Wake at 7:55 AM". Nothing moves until you tap it. "Keep as is" hides the box for those times',
      'The box only shows before the wake-up time, and not when there is no room earlier in the morning (before 4 AM, or into something else with a set time)',
      'Fixing two tasks that overlap no longer pushes one onto an event like that. The earlier task moves earlier instead',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Every day\'s coin now has its own color and pattern, and a day where you finish everything gets a special coin',
    changes: [
      'Each day\'s coin is its own color, with one of five patterns round the rim (beads, ridges, rays, rings or petals), turned to its own angle. Days next to each other are always far apart in color. Coins you already have take their day\'s color too',
      'When everything you planned that day is done, the coin is the finished-day coin: a gold rim, a deeper color, a rainbow sheen that moves as you tilt the phone, a soft glow and three small twinkles. Goodnight says "Everything you planned is done." under it, and on the calendar it keeps a gold ring',
      'Things still ahead when goodnight comes, like Sleep or Wind down, no longer stop the day counting as finished. Only what was already over had to be ticked. An untimed item still open does count, and at least one thing has to be done',
      'If you open goodnight again for a day after finishing the rest, its coin becomes the finished-day coin',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Bloom now uses what you log to look after you: "Have you eaten?", an easier day after a rough stretch, and This week',
    changes: [
      'When you log Hungry and no meal is recorded after it, Bloom asks "Have you eaten?" within the next 3 hours. "I ate" puts the meal on your day (you can say what it was), and ends Hungry if it is still on',
      'If no breakfast or lunch is recorded by 1:30 PM, or no dinner by 7:30 PM, it asks the same. With Bloom closed, a reminder comes at 1:30 PM and 7:45 PM instead. A meal counts if you ticked it, or a note or check-in says you had it. Only on days you used Bloom',
      'After a rough stretch (two hard days out of the last three, or one and a short night), the first time you open Bloom in the morning it shows what was recorded, what stays on today (people, places, meals, sleep), and the plans that could go to your inbox for later. Nothing moves unless you tap "Move to the inbox", and you can untick any of them. They wait in the inbox with "Do today"',
      'A hard day here means a low mood logged, or feeling sleepy, sick, in pain or under the weather. Bloom only goes by what you logged',
      'A "This week" card at the top of How you’re running lists the last seven days as recorded: moods, the night before, meals, what you logged, and plans ticked',
      'At most two of these a day, only between 8 AM and 10 PM, never after goodnight, and not in your first hour on Bloom. "Not yet" asks once more an hour later; "Not today" stops them for the day',
      'You can turn all of it off in How you’re running: open it, tap Settings, then Check-ins, "Look after me"',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Tasks that overlap are now called out, with a fix, instead of thin bars down the side',
    changes: [
      'When a task starts before the one above it ends, it now says so in a box under its name, for example "Starts before Rise and Shine ends at 7:30 AM". The thin colored bars that used to show this are gone',
      '"Move to 7:30 AM" moves it to when the earlier task ends. If that makes it run into the next task, that one moves along after it too, and the box says so before you tap. Anything with a fixed time stays where it is',
      'For a repeating task, Bloom asks whether to move it just today or every day it repeats',
      '"Keep both" is for two things that really do happen at once. Then they are drawn side by side, and the later one says "alongside" and the other task\'s name. Tap that to bring the box back',
      'When you add or edit a task and its time overlaps another task that day, the editor says which one, above Save. You can still save it',
      'Undo puts the times back',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'The assistant keeps "tomorrow" from last night\'s messages when you send them after midnight',
    changes: [
      'Screenshots sent just after midnight lost their date. A "coffee at 9 tomorrow" written on Wednesday evening came back with no day, so the assistant asked you for it',
      'Now "tomorrow" in a message sent the day before counts as today, and between midnight and 5 AM it does too, because last evening\'s screenshots almost always were',
      'The assistant now reads when a message in a screenshot was sent (a "Today 8:37 PM" line, an email\'s date, the phone\'s clock) and counts "tomorrow" or a weekday from that day, not from now',
      'A reply that sets a time for its own meeting, like "when? we can chat about the project" answered with "3:30-4pm", becomes its own appointment instead of being folded into the event around it',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'An event can now end after midnight, like Wind down from 11:00 PM to 12:10 AM',
    changes: [
      'An end time earlier than the start now means the next day. 11:00 PM to 12:10 AM saves as 1 hour 10 minutes, and under the duration it says "ends 12:10 AM the next day"',
      'The duration buttons do the same: 11:00 PM plus 2h sets the end to 1:00 AM. Before, the end stopped at 11:59 PM',
      'The only end time Bloom still turns down is the same time as the start',
      'A daily event keeps the same overnight length every day. The Calendar and the time shown while you drag a block now read 12:10 AM, not 11:59 PM',
      'The time left on an overnight event keeps counting after midnight',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'The check-in after a low mood is now the same mood and body sheet as the cloud on Today',
    changes: [
      'After a low mood, Bloom used to ask "How is your body feeling?" with only a row of body tags. Now it opens the same sheet you get from the cloud on Today: the clouds for your mood, then "In your body or mind?" with your conditions',
      'Tap a cloud, tap a condition, and "Log both" saves them together. Either one alone is fine too. They are saved exactly as they are from the cloud on Today',
      'Not now and Not today work as before',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Songs that reach ListenBrainz late now still show up on your timeline',
    changes: [
      'Bloom used to read your listening only from just before the newest song it already had. A song that reached ListenBrainz after a later one had already come through, or a check that stopped partway, left a hole in the Songs lane that never filled in',
      'Now every check reads the last day again, and a check that stops partway is started over next time. Songs that came in late are added where they belong',
      'The first check after this update reads your whole last 30 days again, so earlier holes fill in too, as long as ListenBrainz has those songs',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Bloom asks about lunch even with no Lunch task; the health profile shows medicines you wrote about, mood by time of day, and conditions left on',
    changes: [
      'Bloom now looks for anything that says you ate: a meal you ticked off yourself, an "Eating out" stop your places logged, or a note, mood or journal entry saying you had it ("had lunch with Sam"). Writing that you skipped it doesn\'t count',
      'When no lunch was recorded on 3 or more of your last 5 days, including the latest, it asks, once a week: "No lunch recorded on 5 of your last 5 days." The same for breakfast. You don\'t need a Lunch task for this. Days count if you used Bloom that day and it was a weekday, or you planned the meal',
      'With no task to tick, the answer is "Yes, I didn\'t log it". With a task, "I had it" still ticks those days off',
      '"Don\'t ask about lunch" (or about any repeating task) now stays off. Before, it quietly came back after three weeks',
      'In the health profile, Meals shows breakfast and lunch the same way: recorded on how many of the days, and the days with nothing recorded',
      'Medications has a new part, "Written about, not on your med list". It lists a medicine you named in your journal or notes that Bloom doesn\'t have as a med, with the days and your words. It goes by how drug names are spelled, so it can miss some, like brand names',
      'Mood now shows your average for mornings, afternoons, evenings and nights, once two of them have 3 or more check-ins',
      'A condition that ran 16 hours or more says it was probably left on, and that time isn\'t added to how long it lasted',
      'Under a condition, "what came with it" now says "No lunch was recorded that day on 2 of the 3 times" instead of counting only unticked Lunch tasks',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'A new MCAT page shows where you are against your MCAT plan',
    changes: [
      'Open MCAT in the menu. The top card says today\'s mode from your plan: Push day, Slightly behind, On track or Flex day, with the reason in one line',
      'Below it: lessons done out of 129, a bar showing done against what the plan has by today, your buffer in days before the Feb 26 content deadline, and the April 2027 test target',
      'Next reading shows the next lesson you have not finished, its planned date and links to its reading',
      'Milestones lists each subject block with its due date, lessons done, status and mastery goal; Gates lists the dates that decide the test (first full-length, registration, go or no-go, test day)',
      'The page is filled in by your MCAT tracker every night and early morning. If the report is more than a day old, the page says so next to the time it was updated',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'A task you take off today now leaves your other devices too',
    changes: [
      'Unticking a task in the Off work card, or a shift pushing one past midnight, took it off today only on the device you did it on. Your other phone or computer kept showing it. That is why Take meds stayed at 5:41 PM. Now the day is saved to your account, so it is gone everywhere',
      'If you start After Work on one device, the "evening is waiting" card doesn\'t come back on the others',
      'A shift that pushes a repeating task past midnight no longer copies it onto tomorrow when tomorrow already has it. Take meds was copied onto Dec 10 twice, next to Dec 10\'s own Take meds. Now it is only taken off today, and the message says so',
      'Undoing a shift now removes the copy it put on tomorrow',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Bloom notices when something keeps not happening, like lunch, and asks; a health profile in Insights',
    changes: [
      'When a repeating task wasn\'t ticked off on 3 or more of its last 5 days, including the latest, Bloom asks about it once that week. It lists the days, for example "Lunch wasn\'t ticked off on 4 of its last 5 days"',
      'For a meal, only your own tick counts. Lunch inside Work used to be ticked by the clock whether or not you ate, so it never looked missed. The sheet says when the clock did the ticking',
      'If a condition was logged on two or more of those days, the sheet names it and the days, like "Hungry (Tue, Wed)"',
      '"I had it. Tick them off" ticks those days. "No, I\'ve been skipping it" asks how you are, if you want to say. "Don\'t ask about Lunch" stops it for good',
      'Ticking several things at once (this sheet, or "They all happened" on the missed-things question) now keeps every tick. Before, only the last one stuck until a reload',
      'Insights → Mind & body opens with your Health profile for the timeframe you picked. Body and Mind list each condition apart: how many times, how long, when in the day it usually comes, how strong, and the words you wrote about it',
      'Under a condition, "what came with it" counts the times it was logged on a day a meal wasn\'t ticked earlier, a dose was skipped that day or the day before, or your mood was low. It only shows when that happened at least twice and on at least half the times',
      'The profile also has your moods, your medications (taken, skipped), the journal entries and task notes that mention a medication by name or say things like "started", "dose" or "refill", and your meals as you ticked them',
      'At the bottom, "Download this as a file" saves what you logged in that timeframe (moods, conditions with your notes, journal, med notes, ticks) as a file on your phone. Places and photos are left out. Nothing is sent anywhere',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'The cloud logs your mood and anything in your body or mind, in one place',
    changes: [
      'Tap the blob, then the cloud. Under the clouds and the slider is "In your body or mind?" with your conditions (Migraine, Anxious, Calm and the rest). Pick a mood, a condition, or one of each',
      'With both picked, the button reads "Log both". The feeling and the condition are saved at the same time',
      'Tap a picked condition again to unpick it. Ending a running condition, adding your own, and Edit list work the same as before',
      'The separate lotus bubble is gone. Its conditions are in the cloud now',
      'Tap something already on the rail (a condition or a feeling) and its note has "Edit note". Change the words and Save. One with no note has "＋ Add a note"',
    ]
  },
  {
    date: '2026-12-10',
    summary: 'Make a new saved task right in the Saved tasks sheet',
    changes: [
      'The 📋 Saved tasks sheet on your day now has a "+ New saved task" button at the bottom. It opens the same form as the Task Menu page: name, length, labels, colour, icon, notes and steps, with no day or time. Tap "Add to Saved tasks" and it is in the list',
      'If one of your folders is open when you tap it, the button reads "+ New saved task in Lab" (with that folder\'s name) and the new task goes in that folder',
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
      'A task has a new row, "Happens during this". Open Walk Prince, type how the other thing\'s name starts ("MCAT morning walk") and add it. From then on anything that day with that name sits inside the walk, like "meanwhile · Felix" inside a class',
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
      'The You page has a question box. Ask in plain words about anything recorded: "How much time with Felix?", "When did I last have a migraine?", "How was my mood last week?", "What did I do yesterday?", "When do I usually wake up?". It answers from your records and lists what the answer rests on. Add "last week", "in November" or "the last 10 days" to narrow it',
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
      'Bloom now reads who a task was with: the "with" field, a name leading the title ("Felix: continue the stain"), or "with Felix Lane" in the title or description. A first name and a full name are treated as one person',
      'Informatics lists your people under the question box with the time logged with each. Tap one, or ask "Felix" or "Felix Lane CLL", and you get every finished session with them, the total, and what it went on',
      'This is people only so far. Places already have their own view; tagging things and actions the same way is not built yet',
    ]
  },
  {
    date: '2026-12-08',
    summary: 'The day shows its layers: mood on the tasks, media on the rail, same-time things nested',
    changes: [
      'Each task now carries the mood it sat in. Its pill is lighter where you were high and darker where you were low, sliding from one to the other between your check-ins. A high that felt unhealthy makes it spiky; a low that felt unhealthy makes it drip. Container blocks do the same across their whole wash',
      'What was on shows where it happened: small chips on a task or block for the apps open and songs played through it ("▶ Crunchyroll 40m", "♪ Speed Drive +2"), and a thin lane down the left rail with a bar for each stretch an app was open and a dot for each song. Tap a bar or dot to see what it was',
      'Something at the same time as another task now sits inside it ("meanwhile · Felix"), with its own tick, not as a second row underneath',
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
      'Two things at the same time (class and "Felix continues the stain", both 2:00 to 4:00) no longer draw as two full-length stretches one under the other. The second is compact and says "same time as" the first',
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
      'Left work late? The evening keeps waiting in the Off work card until you tap, instead of the walk you never got to reading as done. It starts from when you left Harborview (your check-in), a bus or commute task first if one is in there, and there\'s a "Starting at" time to change it',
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
            <span className="serif" style={{ fontSize:16, color:'var(--green-light)', fontWeight:600 }}>{withIcons(entry.summary)}</span>
            <span style={{ fontSize:11, color:'var(--green-mid)', letterSpacing:1 }}>{entry.date}</span>
          </div>
          <div style={{ padding:'10px 18px 14px' }}>
            {entry.changes.map((c, j) => (
              <div key={j} className="edit-change">
                <span style={{ color:'#52B788', flexShrink:0 }}>✓</span>
                <span>{withIcons(c)}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
