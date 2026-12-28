// src/lib/bedtimeStory.js
// The clouds round the campfire tell each other a bedtime story, and that's the timer.
// Vivian (2026-12-28): "I should also only be able to tap things for 5 minutes after good
// night starts by the campfire", then "the clouds tell a bed time story to one another
// and when it's over nothing can be tapped anymore."
//
//   tapsOpen(since, now)     → can things at the fire still be tapped
//   talkNow(date, since, now) → { n, line, last } while one is being said, else null
//
// Which line it is comes from the clock, so opening Bloom again picks the story up where
// it had got to. One story a night, in turn. They're made up, and never about her day:
// what a cloud was logged for is only said when she taps it. Pure: tests/cloudSays.test.mjs.
export const STORY_MS = 5 * 60000
const FIRST = 24000, EACH = 22500, SAID = 12500   // the first line, how far apart, how long each stays
export const elapsed = (since, now) => (Number(since) > 0 ? Math.max(0, now - since) : Infinity)
export const tapsOpen = (since, now) => elapsed(since, now) < STORY_MS

// Twelve lines each, said by one cloud and then another, so many are a question and its answer.
export const STORIES = [
  ['Once there was a very small star.', 'How small?', 'It fit in a teacup.', 'Whose teacup?', 'An old bear’s. He used it as a lamp.', 'Was it bright enough?', 'For one page a night.', 'So he read very slowly.', 'Eleven years, one book.', 'What happened at the end?', 'He turned back to page one.', 'And the star was glad.'],
  ['The moon once lost a sock.', 'The moon has feet?', 'Just the one.', 'Where did it go?', 'Into a lake. A fish moved in.', 'Was it a good house?', 'Warm. A little long.', 'Did the moon mind?', 'It came by to look, every night.', 'And the fish waved.', 'With what?', 'With all of itself.'],
  ['There was a train that only ran at night.', 'Where to?', 'Nowhere much. It liked the hum.', 'Who rode it?', 'A moth, two mice and a loaf of bread.', 'The bread had a ticket?', 'Window seat.', 'What did they see?', 'Hills, all of them asleep.', 'And then?', 'Then the train slowed down.', 'So softly nobody noticed.'],
  ['A snail set off to see the sea.', 'Was it far?', 'Three gardens and a hill.', 'Did she hurry?', 'She’s a snail.', 'Right.', 'She heard it before she saw it.', 'What did it sound like?', 'Like someone breathing.', 'Did she go in?', 'She sat beside it.', 'That was the whole plan.'],
  ['Far north, there’s a library of snow.', 'What does it lend?', 'Quiet. In all sizes.', 'Who takes the big ones?', 'Whales.', 'And the small ones?', 'A kettle, once. To stop whistling.', 'Is it ever late, coming back?', 'Nobody counts.', 'Who keeps the door?', 'An owl. She’s nodding off.', 'Then we’ll go on tiptoe.'],
  ['A lighthouse fell in love with a boat.', 'Did it say so?', 'It blinked.', 'Every night?', 'Long, short, long.', 'What did the boat do?', 'Took the slow way home.', 'And blinked back?', 'It had only one little lamp.', 'That’s enough.', 'It was plenty.', 'Long. Short. Long.'],
  ['We were a puddle once, all of us.', 'I remember that.', 'A boot came by.', 'Splash.', 'Then the sun, and up we went.', 'Then a mountain.', 'Then a very tall Tuesday.', 'Then here.', 'Then here.', 'It’s warm here.', 'Mm.', 'Mm.'],
]
export const storyOf = (date) => STORIES[Math.floor(Date.parse(`${date}T12:00:00Z`) / 86400000) % STORIES.length] || STORIES[0]
export function talkNow(date, since, now) {
  const t = elapsed(since, now) - FIRST, n = Math.floor(t / EACH), story = storyOf(date)
  return n >= 0 && n < story.length && t - n * EACH < SAID ? { n, line: story[n], last: n === story.length - 1 } : null
}
