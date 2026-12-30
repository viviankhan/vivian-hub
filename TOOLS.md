# What Bloom already has

Read this before building anything. Vivian (2026-12-27): "you need to be aware of what tools are already built so you don't go reinventing the wheel",
and "you seem to think you need to rebuild things that already exist within bloom when all I'm asking is for already developed features to be added to
different contexts or applied for bloom's advantage".

**How to use it**
1. She says "add X to Y", or "Bloom should do X when Y". Find X below. X is almost always here.
2. Open that same X from Y, looking and working as it does now. If it's missing something, add it to X itself, so every place that uses X gets it.
3. Tell her in one line what's being reused before writing code: "Using the blob's mood sheet for this."
4. If nothing here does it, say so and ask before making a new screen, sheet, card, menu or picker.
5. If something was added, moved or removed, change its line here in the same commit. `tests/tools.test.mjs` fails when a file isn't listed, or a name here is gone.

Several of these look alike and are separate on purpose. This list says what to reuse; it isn't a list of things to merge.
Where each page and setting is: `appMap.js` (what search reads). Names below are files in `src/components` or `src/lib`, or functions in them.

## Doing something with a task

| To… | Use | How to reach it from somewhere else |
|---|---|---|
| Open, make or edit any task, block, saved task, Inbox task or component | The task sheet, `AddItemModal.jsx` | On Today: `openTask(task)`, `openContainer(id)`. Elsewhere render `AddItemModal` with `existing`, `existingRecurring` or `savedTemplate`; with none of those it's a new task (`presetText`, `presetDate`, `presetTime`…). An Inbox task: `InboxTaskEditor` |
| Pick how often something repeats | `RepeatFields.jsx` | A task, a step, a step inside a step. The rule is `repeatRule.js`, with `fromLast.js` for "a week after the last time" (Weekly with no day picked) |
| Do, or say "Didn't get to it" | The circle: `TaskCheck`, `StepBox` or `useTaps`, all in `TaskCheck.jsx` | The words are in `notDone.js`, a step's marks in `stepMarks.js` |
| Run a timer on a task | Focus: `FocusMode.jsx` | On Today, `openFocus(task)`. With steps it draws `FocusSteps.jsx` (its steps are named, moved, added and removed there as in the task sheet: drag, the ⋯ on each, and the + line under the list, `onAddStep`), `FocusRing.jsx`, and `FocusShelf.jsx` (its inventory: things not on that day, one tap to add; each goes back where you last dragged it, `guestSpots` in `stepList.js`). ↺ under its clock restarts the step you're on from 0:00, with Undo (`restart` in `stepTimer.js`); "Not yet" to a check-in does the same and waits (`notStarted`, `startOn`) |
| Pick from what's saved, or from the Inbox | `SavedTasks.jsx` in the + sheet | `InboxTasksPanel.jsx` is the Inbox on Thoughts; `InboxTaskRow` (`InboxTasksSheet.jsx`) is one row |
| Put tasks inside any task and order them (it becomes a time block while it has some) | `RoutineComponents.jsx` in the task sheet of every task | Picking makes the tasks on Today pulse (`componentMode`). From a sheet anywhere else, `openComponents({ id, date, kind })` (`openComponents.js`) opens it on Today. Rules: `containerParts.js`. The older list of a block's parts is `BlockPartsSheet.jsx` |
| Move the rest of the day after a change | `ShiftChooser.jsx` (all, some, none) | Without asking: `slidePlan` in `slideDay.js`, `fitDay.js`, `stepAround` in `fixed.js`; `FitNote.jsx` says what moved. A long flexible task that runs into something fixed is split around it, with room to get there (`splitAround` and `roomBetween` in `fixed.js`, kept as the day's `part:` moves by `noteSplit` in `fitDay.js`, drawn by `withDayParts` in `Today.jsx`, and worked out again by `refitSplits` when either one moves); a trip, a meal, a dose, a lab step or something with someone goes whole to after it. A task Focus is timing hasn't ended: what it runs into goes right after it, quietly (`runsIntoTargets` in `slideDay.js`, the `underWay` reading in `Today.jsx`) |
| Undo anything | `pushUndo(label, undo)` | Several changes, one Undo: `asOneUndo(run)`. Both come from `App.jsx` |
| Add, move or time steps | `NestedStepControls.jsx`, `StepMinutes.jsx`, `SubtaskReorder.jsx`. What can be done with one step is its ⋯, `NestedStepMenu` there (Rename, Set time, Move out, a step inside it, Remove), on Today's checklist and on every step in Focus | Rules: `stepList.js`, `nestedSteps.js`, `stepTimer.js`. The words on the add line: `addWords.js`, from what the list is of (`listKind.js`) |
| Keep words or photos about how one task went | `DayNote.jsx`, in the task sheet once there's something in it; asking how it went is the blob's | Save to it from anywhere with `setDayNote` (`lifelog.js`) |
| Delete anything | Hold it to show the ×s: `HoldRow`, or `usePickerRemove`, in `PickerRemove.jsx`, then `pushUndo`. Never the phone's own box (`tests/noPhoneDialogs.test.mjs` fails on `confirm` or `prompt`) | A note on the corkboard is different: tapping its tape deletes it. Something that can't be put back (a paper, a new link, restoring a version) takes a second tap on its own button, "Tap again to…", the `armed` link in `DayRail.jsx` |
| Rename in place | `useRename` in `useRename.jsx`: the name becomes a box to type in | Enter or tapping away keeps it, Escape leaves it. A step's words, and those of a step inside it, are a box in their own row of the task sheet (`GrowField.jsx`); the inside one is kept by Save, through `renameNested` (`nestedSteps.js`). On Today's checklist and in Focus, Rename in a step's ⋯ shows its name as `StepNameBox` (`NestedStepControls.jsx`), saved at once on the task and its series by `nameStep` (`stepList.js`), or inside a step by `renameNested` |
| Drag to reorder | `reorder.js` | Steps, held and dragged: `NestedStepRows` (`NestedStepControls.jsx`), for the ones inside a step in the task sheet and for all of them in Focus. Saved by `orderSteps` (`stepList.js`) and `orderNested` (`nestedSteps.js`), for good or for one day; for good, the order also reaches any other step that holds the same things (`alikeSteps` there), and the Undo line names the task. From Focus, `orderOf` (`Today.jsx`). On the timeline, `holdDrag.js` |

## Bloom asking or telling her something

| To… | Use | How to reach it from somewhere else |
|---|---|---|
| Ask her a question | **The blob**, `DayRail.jsx`. It thinks "?", and a tap opens the sheet that's already there | Hand Today a `blobAsk`: `clouds` gives the mood sheet, `open` opens a sheet of its own, anything else gives words. `FollowUp.jsx` and `MissWhy.jsx` are two that do this. A question about who she is (who someone is to her, what she wants out of a goal) is a line in `gaps` in `whoAsk.js`; the answer goes with the things she's told Bloom. In `Mind.jsx`, `ask({ key, kind, text, sheet })`; `App.jsx` picks which one is next |
| Give a question answers of its own | `PromptSheet` (`PromptCheckIn.jsx`), which is the blob's sheet, `AskFrame` in `DayRail.jsx` | Outside leaves it for later, × means don't ask that one again (`AskClose`) |
| Ask about a dose | The same blob, through `medAsk`, with `MedDue` (`MedCare.jsx`) in it | "Can't take it": `DoseCant.jsx`. "When did you take it?": `DoseTime.jsx` |
| Settle something about the day (it moved, are you off) | One line above the timeline, `QuietOffers.jsx` | Which one goes first: `oneLine.js`. The day-off lines: `WorkOff.jsx`. An easier version or time: `MomentNote.jsx` |
| Say something just happened | The Undo message, `pushUndo` | |
| Say something in the morning or at night | A page in `Daybreak.jsx` | What's in each: `daybreak.js`, and Settings → Morning & night (`DaybreakSettings.jsx`). What a day holds, today or tomorrow: `DayPath` there, from `aheadFor` and `dayBeads`. The day's synopsis at the fire: a tap on the medal in `CampLife.jsx`, its lines from Insights (`daySays.js`: what was news about that day), or `dayRecap` (`goodnight.js`) when there are none |
| Remind her when Bloom is closed | `notifications.js`, `push.js`, and the `send-reminders` function | When to leave for something with a set time, from how long her trips there really take: `leaveTimes.js` (`usualTrips`, from the check-ins; sent only if her phone is still at the place she'd leave). At night: `goodnight.js`. On your phone when it's time for a shower: `drift.js`, with `drifting` (`usage.js`); what it says to "Not yet" is `notYet` there. While Focus is timing a task, nothing is said about it or about what comes after it that day (`setUnderWay`, from Today) |

## Logging something

| To… | Use | How to reach it from somewhere else |
|---|---|---|
| Log mood, feelings, energy, health or conditions, for now or an earlier time | The mood sheet, `MomentSheet` in `DayRail.jsx` | It takes `title`, `begin`, `initialStart`, `retrospective` and `moodOnly`. Inside another sheet: `inSheet`. A condition that's going on, with its slider and ✕ end: `RunningCondition` there, also used in `BloomWellness.jsx`. Changing one already saved: `MomentDetails`. Its conditions and its feelings are bubbles in folders she fills, both from `BubbleFolders` in `ConditionBubbles.jsx`, rules in `fxFolders.js`; adding, removing and moving a feeling is `emotionEdits` (`wellness.js`). Naming a new one or a folder takes the whole sheet (`fx-new` there), so it fits above the keyboard |
| Log something that just happens (a bowel movement, a nosebleed) | A condition with Status off: `StatusRow` in `DayRail.jsx`, `once` on the condition | It starts and ends at the same time (`isOnce`), so it never runs. Not a new tracker |
| Rate something that's neither good nor bad (attractiveness) | A condition set to Neutral: `GoodOrBad` in `DayRail.jsx`, on a new one and on its pencil in Wellness | How its 1 to 10 reads: `goodOf` (`wellness.js`). Insights reads the number: `levelDays` (`dayInputs.js`) |
| Check on a condition that's still going | The blob, with the condition's icon: `ConditionCheck` in `DayRail.jsx` | When: `conditionCheck.js`. To change, rate or end one from anywhere: `changeFx`, `rateFx`, `endFx` (`App.jsx`), with Undo |
| Log food, or change a meal | `FoodLog.jsx` | From a photo: `FoodPhoto.jsx`, `foodGuess.js` |
| Put a photo or a meal on a task, a step, or a step inside one | Hold it on the line and drag it there: `DragMark` in `OnTask.jsx`, on every food and photo on the line (`putOnTask` from `Mind.jsx`; rules `putOn.js`) | It shows there as a row (`OnTask`), which can be dragged on to another, or off it. On the line it shows at that task's time (`lineMins`), beside its step while the steps are open (`seenAt`), and at its own when it's on none. What it's on says what it was for: nothing asks for a label. Clothes on a step about setting out tomorrow's are tomorrow's outfit (`putLook` in `looks.js`) |
| Log a photo of anything | The blob's Photo (in the bubble it shares with food), `PhotoLog.jsx` | It works out clothes, food or other. Clothes go to `Wardrobe.jsx` |
| Write a thought | The Thought journal, `Journal.jsx` | Sticky notes are `ThoughtsBoard.jsx` |
| Say what she did in time that's gone by (Log time so far, Log what happened) | The task sheet, set to that stretch and saved as done: `fillGap` in `Today.jsx` | Never the mood sheet; how she felt is the blob's |
| Rate a song | `FeelSheet` in `NowPlaying.jsx` | |
| Say what she did in an app | `AppAskSheet` in `Mind.jsx` | It becomes a finished task at that time |
| Say which days a stretch covered | `StretchCalendar.jsx` | Used by the blob's catch-up sheet |
| Log how a past day was | The mood sheet: on that day, tap the line at the side of the timeline (hold and drag for a stretch), or the blob | Look back was taken out: "Look at the redundant and much better features in place... the timeline tap" (2026-12-28). Don't bring it back |
| Record money, hours or miles | Records: `Insights.jsx`, `TrackerFolder.jsx` | Fields a label asks for on a task: `LabelFields.jsx` |

## Things Bloom already knows (look here before asking her)

- **Where she is and was:** `visits.js` (stays), `placeStamps.js` (arrivals), `places.js` (saved places), `homeSpot.js`, `travels.js`, `ride.js`, `placeKinds.js`, `placeLog.js`, `placeNames.js`, `dayPath.js`. How long she normally takes between two places: `usualTrips` (`leaveTimes.js`). Names looked up: `placeLookup.js`, `placeLookupPure.js`. Against the plan: `locationCheck.js`, `placeClash.js`, `geofence.js`. From the phone: `placeHooks.js`, `owntracks.js`.
- **What she's using or hearing:** `usage.js` (apps), `phoneSigns.js` (battery, charging; runs in `place-hook`), `web.js` and `webSync.js` (sites), `music.js`, `genres.js`, `songFeel.js`, `aiTime.js` and `duetActivity.js` (Claude and ChatGPT), pauses in Focus, how long was really worked and what was on around them `focusBreaks.js` (kept by `focusRuns.js`: `saveFocusRun`, `useFocusRuns`), `bloomUse.js`, `bloomUsePure.js`, `presence.js`, `absence.js`.
- **Work, or off:** `timeOff.js` (at work, remote, off), `workHours.js`, `offWork.js`, `afterWork.js`, `eveningPlan.js`.
- **Sleep and mornings:** `sleep.js`, `goodnight.js` (bedtime and waking), `morningFit.js` (and a later morning after a late goodnight, `laterMorning`), `firstUp.js`. How much sleep she needs: `learnedSleep` (`eveningPlan.js`).
- **What's on any day:** `occurrences.js` (the one schedule), `dayMoves.js` and `dayMovesPure.js` (moved for one day), `occurrenceEdit.js`, `clashes.js`, `doNow.js` (the one thing to do now), `fixed.js`, `dayLayers.js` (what was going on during a task).
- **Whether it got done, and why not:** `taskOutcomes.js`, `missWhy.js`, `patterns.js`, `doseRecords.js`, `doseWhy.js`, `medCheck.js`, `meals.js` (did she eat; what she ate on the meal's task, `foodOnTasks`).
- **How she is:** `wellness.js`, `phase.js`, `energy.js`, `filled.js` (days with nothing logged), `care.js`, `healthProfile.js`, `moodLinks.js`, `taskMoodPattern.js`.
- **Who, what and why:** `people.js`, `topics.js`, `skills.js`, `joy.js` (what makes her happy), `whoAsk.js` (what it doesn't know about her, for the blob to ask), `followUp.js` (what's worth asking after), `compass.js` (goals), `you.js`, `callYou.js`, `mind.js` (what it asked and what she said).
- **Predicting:** `predictLabel.js` (a label from the same title, other meals, or its words), `walkName.js` (a logged walk's name, and `plannedWalk`: the planned walk the phone's walk was, so no second task is made), `stepTimer.js` (how long steps really take), `medName.js` (is this a med, from its name).
- **Patterns between things:** `scientist.js` finds, tests and words them (run off the main thread by `studyWorker.js` and `study.worker.js`, with the same answer on it if the worker can't start); where her time went is `timeSpent.js`; what was skipped, moved, taken off or deleted, day by day, is `slipped.js`; a stretch with much less logged than usual, and moods rated late at night, are `quietSpell.js` (sleep is compared only with moods rated by day, `moodDay`); every other record Bloom keeps, as a column of the day (conditions, time away, what was booked, songs, the music she rated, days she named, steps over plan, Focus, food, spending, days off, time on the move, study, minutes on each goal, the moon) is `dayInputs.js`, one registry (`INPUTS`), and `records.js` lists every record Bloom saves with the column that reads it or why it's left out (`tests/records.test.mjs` fails when one is saved and not listed); every mood she kept, wherever it was, is `allMoods` (`moodLinks.js`); what Insights says is picked in `areaFacts.js`; this week beside the usual, and the months, is `ratingWords.js`. `src/lib/evidence/` is only used by its own tests. Also `scientist.js`, `why.js`, `threads.js`, `around.js`, `dayThings.js`.
- **Asking her records a question:** `ask.js` (who or what affects her: `affectAnswer`, from `around`), `recall.js`, `recallData.js`, `placeAnswer.js`. Finding one: `searchIndex.js` with `SearchOverlay.jsx`.
- **Weather and sky:** `weather.js`, `weatherStore.js` (now, and each day that's over: `pastWeather`), `realSky.js`, `nightSky.js`, `skyLook.js`, `ground.js`.

## Reading things in from outside

- **Typed words or a photo into tasks:** the Assistant, `AiAssistant.jsx` (`parseEvent.js`, `assistantQueue.js`, `assistantDetails.js`, `assistantSeries.js`, `assistantAvailability.js`, `availabilityFromPhoto.js`, `docText.js`, `sameEvent.js`).
- **"Hey Bloom" by voice:** `heyBloom.js`. **A to-do written in passing:** `todoCatch.js`, `useTodoCatcher.js`.
- **Words in a picture, read on the phone:** `imageText.js`, `emailPhotoDraft.js`. **Receipts:** `parseReceipt.js`. **When and where a photo was taken:** `photoFacts.js`.
- **Other calendars:** `ExternalCalendars.jsx`, `CalendarLegend.jsx`, `ImportedCalendarCard.jsx` (`calendars.js`, `calendarList.js`, `ical.js`, `importedTasks.js`, `busyNames.js`).
- **Everything connected:** `Connections.jsx`, `PlaceHookSetup.jsx`, `VisitMemory.jsx`, `StatusPill.jsx`.

## Small pieces to put on a screen

- **Time and date:** never `<input type="date">` or `"time"`. A time: `TimeField.jsx`. A day: `DateField.jsx`, which opens `MiniCalendar.jsx` on itself (`min` and `max` grey out days; `typed` is only for the task sheet's date). A day and time as one value: `DayTimeField` in `TaskSchedule.jsx`, which also has a task's start and end; a range of days `Timeframe.jsx` (`timeframe.js`). Lengths: `durations.js`. Clock math: `clockSpan.js`, `wheelStart.js`. When the thing before a task ends and the one after it starts, on any day: `besideTask` (`nextTo.js`), used by Start after last and End before next in the task sheet. A reminder time: `AlertPicker.jsx`.
- **Icon:** draw any with `Icon` or `InlineIcon` (`IconPicker.jsx`). Pick one, with its color: `ColorIconPicker.jsx`, everywhere (tasks, food, conditions; the done icon has no color, so it leaves out `onColor`). A food's look is `foodLook`, and its own color `foodColor` (`glyphs.jsx`). The done icon: `DoneIconPick.jsx`, `doneIcon.js`. An app's or site's own: `AppIcon.jsx`, `appIcons.js`. The sets: `iconset.js`, `glyphs.jsx`, `glyphsExtra.jsx`, `emojiGlyph.js`.
- **A text box with bullets, numbers, bold, italic, underline, strike, and left, center or right:** `RichField.jsx`, and `RichText` in it to show the words (`noteText.js`; the words stay plain). Plain, one line that grows: `GrowField.jsx`.
- **Color:** her saved ones `ColorSwatchRow.jsx`; for feelings and conditions `ColorPickRow.jsx`; a shade for a name `themeShade` (`usage.js`); Focus `focusColor.js`.
- **Photos:** `PhotoPicker`, `PhotoAttacher`, `PhotoStrip` and `PhotoLightbox`, all in `PhotoAttach.jsx` (`photos.js`). Round, and movable: `PhotoFace.jsx` (`photoFace.js`).
- **Mood clouds and sliders:** `MoodPick.jsx`; as words `ratingWords.js`. **Tabs in a page:** `Segmented.jsx`.
- **Charts:** `MoodChart.jsx`, `TrackerCharts.jsx`, `trackerUi.jsx`. **Maps:** `SpotMap.jsx` (`spotMap.js`) for one spot, `TravelMap.jsx` (`landDots.js`, `roads.js`) for many.
- **Sheets, how they look:** always `var(--sheet)` for the sheet, `var(--film)` over the page behind it, and `var(--glass)` for what's on it. The class `mind-sheet` in `mind-scrim` has all three. `tests/sheetLook.test.mjs` fails on any other color.
- **Buttons on a sheet, always these:** `SheetHead.jsx` (its name, and × to leave), one main button `.rail-log` (Save, or Edit; a soft pill in `--go`), a question's answers or a list to pick from in `.sheet-picks`, and anything lesser as a `.mind-link` in `.mind-links` under it. No Close, Cancel or Undo. A new kind of button row fails `tests/sheetLook.test.mjs`.
- **What was just logged from a photo:** `PhotoCard` in `FoodPhoto.jsx` (Edit and ×), for food and for `PhotoLog.jsx`.
- **Sheets:** swiping down to close, and the small picture that brings it back, are automatic for every one (`swipeSheets` in `swipeClose.js`, by class name; a sheet that a tap outside must not close has `data-stay`); staying above the keyboard `useVisibleViewport.js` (a box on a page, not in a sheet: `aboveKeys.js`); focus and Escape `useSheet` (`Daybreak.jsx`); a sheet with a title `PromptSheet` (`PromptCheckIn.jsx`).
- **Finishing something:** `bloom.js` (the flower, and `shineOnce` for a task finished in Focus), `InboxCheer.jsx` with `inboxWait.js`, `coinJar.js`, `sounds.js`.
- **Clothes:** by category and sorted, for picking or looking through: `Rack` in `Wardrobe.jsx`. Drawn: `Clothes.jsx`, `wardrobe.js` (its cut, like a turtleneck or jeans: `CUTS`), `looks.js`. **Weather beside the date:** `WeatherPics.jsx`.

## Pages, and what's on them

- **Today** `Today.jsx`: the timeline, the blob and its menu (`DayRail.jsx`), the layers at the side (`DayLayers.jsx`, `dayLanes.js`), where she was (`PlacesDay.jsx`, `LocationPanel.jsx`), phone use (`ScreenDay.jsx`), the ground and jar (`Ground.jsx`, `jarScene.js`, and the weather in the jar `jarWeather.js`; its leaves and petals, the same as the ones that drift over the page, `leafShapes.js`; finished tasks with no time are behind it, `useBehindJar`), `ScrollJump.jsx` (the button while you scroll: to now, the top or the bottom, by `jumpWay.js`).
- **Calendar** `Calendar.jsx`, `RecurringFilter.jsx` (`viewFilter.js`). **Thoughts** `ThoughtsBoard.jsx` (`boardSpot.js`; Newest, Oldest or My layout, one control). **Wellness** `BloomWellness.jsx` (`critters.jsx`, `space.js`, `spaceart.jsx`). **MCAT** `McatReport.jsx` (`mcatSnapshot.js`).
- **Papers** `Papers.jsx`, `PaperReader.jsx`, `PaperAdd.jsx` (`papers.js`, `paperImport.js`, `paperText.js`, `pdfFigures.js`, `quickVoice.js`, `notation.js`).
- **Insights** `Informatics.jsx` around `StudyView.jsx`: `InsightBlobs.jsx`, `InsightPictures.jsx`, `StudyPortrait.jsx`, `LivingInsights.jsx`, `YouCard.jsx`, `YouLandscape.jsx`, `HealthProfile.jsx`, `LifeCards.jsx`, `WellnessInsights.jsx`, `GoalsView.jsx`, `PlacesInsights.jsx`, `TaskPatterns.jsx` (`study.js`, `insights.js`, `organism.js`, `scene.js`, `areaFacts.js`, `goalProgress.js`, `taste.js`, `blob.js`, `placeInsights.js`, `travelList.js`, `useGoalTime.js`, `insightSchedule.js`).
- **Good morning, goodnight, sleep mode** `Daybreak.jsx`, `Campfire.jsx`, `CampLife.jsx`, `LiveSky.jsx`, `NightSky.jsx`, `RealSky.jsx`, `DayCoin.jsx` (`camp.js`, `pets.js`, `crackle.js`, `blobSays.js`).
- **Settings:** Look `Customization.jsx` (`appearance.js`, `motion.js`, moving things `AppWeather.jsx` and `SeasonalEffects.jsx`); Reminders `NotificationsSettings.jsx`; Recurring `RecurringTasksManager.jsx`; Events `EventsManager.jsx`; Your name `CallYou.jsx`; Task editor rows `TaskMenuSettings.jsx` (`taskMenuPrefs.js`); Undo history `History.jsx`; Versions `VersionHistory.jsx` (`versions.js`); Notes `Notes.jsx`; What changed `Edits.jsx`; Art studio `ArtStudio.jsx` (`art.js`).

## Underneath

- **Saving and syncing:** `storage.js`, `offline.js`, `merge3.js`, `paging.js`, `kept.js`, `coverage.js`, `useCoverage.js`, `prefs.js`, `lifelog.js`, `lifelogPure.js`, `migrate.js`, `SyncStatus.jsx`. Signing in: `Auth.jsx`, `auth.js`. Breaking safely: `ErrorBoundary.jsx`, `ScreenGuard.jsx`, `crashLog.js`.
- **Tasks:** `savedTasks.js`, `useSavedRepeats.js`, `inbox.js`, `inboxTasks.js`, `labels.js`, `labelOrder.js`, `trackers.js`, `openEndedTask.js`, `alreadyOver.js`, `autoBlocks.js`, `during.js`, `routineBlocks.js`, `useEditorNested.js`, `nestedRecords.js`, `doseTime.js`, `undoWords.js`, `fridayRepair.js`.
- **Blocks:** `containerRecipes.js`, `containerPartStorage.js`, `blockParts.js`, `blockPartsPure.js`.
- **Other rules:** `focusRing.js`, `foodDraft.js`, `foodIntake.js`, `foodPhoto.js`, `foodPhotoCache.js`, `quickLog.js`, `dayRecall.js`, `moments.js`, `coverLookup.js`, `swipeNav.js`, `PagePlace.jsx`.
- **On the server** (`supabase/functions/`): `parse-event`, `parse-meal`, `parse-receipt`, `hey-bloom`, `place-hook`, `send-reminders`, `wake-alarm`, `web-connect`, `web-sync`, `site-icon`, `ics-proxy`, `tutor-sync`, `narrate-now`, `paper-walkthrough`.
