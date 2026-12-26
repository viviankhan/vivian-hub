// Every kind of record the evidence layer reads, and the ones it doesn't.
// tests/evidenceSources.test.mjs plants one of each and fails if any stops
// coming through, so a record can't be dropped without anyone noticing.
export const READ = {
  'task': 'title, day, time, planned length and extra slots',
  'task.tick': 'its own tick, wherever it’s saved',
  'task.note': 'its description: what it’s for and who with. A plan, so no amounts are read from it',
  'task.values': 'numbers typed into a label’s own fields',
  'task.arrived': 'when the phone arrived and left',
  'task.with': 'the With field', 'task.label': 'its labels', 'task.place': 'its place', 'task.goal': 'a goal the record names',
  'repeat': 'a repeating task on each of its days, less the days taken off',
  'repeat.copy': 'one day of a repeating task, changed for that day',
  'block': 'a time block, as a heading and never as something done',
  'block.part': 'which block a task was put in',
  'step.1': 'a step', 'step.2': 'a step inside a step', 'step.3': 'one inside that', 'step.6': 'and as deep as it goes',
  'step.days': 'only on the days a step is for', 'step.time': 'time run on a step', 'step.note': 'a note on a step',
  'daynote': 'a note on a task that day: amounts, minutes, symptoms, exercise', 'daynote.skipped': 'skipped or not done',
  'dose': 'a dose and what you said about it', 'dose.step': 'a dose inside a daily medicine with days of its own', 'dose.reason': 'why it couldn’t be taken', 'dose.late': 'how late it was taken, from the time you gave',
  'log': 'a tick whose task is gone', 'timelog': 'time you logged', 'studytime': 'a session timed in Focus Now',
  'checkin.mood': 'mood', 'checkin.energy': 'energy', 'checkin.health': 'physical health, 1 to 5', 'checkin.feelings': 'the feelings you picked', 'checkin.note': 'its note',
  'journal': 'what you wrote', 'journal.mood': 'the mood on it', 'journal.facts': 'amounts, symptoms and exercise in it',
  'symptom': 'a condition, with when it began and ended', 'symptom.intensity': '1 to 10', 'symptom.note': 'its note, with the place on the body if it says one',
  'night': 'a night, by the phone or by you', 'food': 'something eaten', 'food.amount': 'how much of it, when you said',
  'app': 'an app being open', 'play': 'a song played', 'play.genre': 'its genre, when known', 'play.length': 'how long it ran, when recorded', 'place': 'a stay somewhere', 'event': 'a calendar event, as planned only',
}
// Not read, and why. None of these is guessed at from anything else.
export const NOT_READ = {
  'what a symptom means': 'no record says it', 'caffeine or any drug’s effect': 'nothing records an amount in the body',
  'a doctor’s hold on a dose': 'there is no field for it', 'when an unanswered dose was taken': 'it stays unanswered',
  'a dose on a day nothing shows was scheduled': 'the schedule’s old days aren’t saved, so it’s left out and not called missed',
  'who ticked a weekly dose, when the log has no line for it and no time was given': 'it may have been ticked along with its medicine, so it isn’t counted as taken',
  'where a symptom is, as a field': 'conditions have a name and an intensity only. A place is read from the note when it’s written there',
  'how strong a feeling was': 'feelings are picked without a strength', 'focus or attention': 'an app being open is all the phone says',
  'how long a song was listened to': 'plays come without a length', 'days a step had before it was changed': 'only its days as they are now are saved',
  'photos and files': 'their contents aren’t read', 'Thoughts': 'ideas and plans, not records of what happened', 'papers, classes and flashcards': 'not yet',
  'money and hours in trackers': 'not yet. Their people are', 'sites visited': 'not yet, beyond the apps they were turned into', 'tasks that happen during another': 'not yet: both keep their own times, laid over each other when they have clock times',
}
