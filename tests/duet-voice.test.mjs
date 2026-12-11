// Checks the microphone in DUET's chat: spoken words join what she typed, and a stopped or
// blocked microphone shows a plain line instead of failing silently.
import assert from 'node:assert/strict'
import { recognizerFor, joinSpoken, voiceProblem, listen, isApplePhone, HEARD_NOTHING, voiceTurns } from '../duet/src/voice.js'

// Which recognizer a browser offers.
assert.equal(recognizerFor({}), null)
assert.equal(recognizerFor(null), null)
const Fake = function () {}
assert.equal(recognizerFor({ webkitSpeechRecognition: Fake }), Fake)

// Spoken words after typed ones.
assert.equal(joinSpoken('', 'hey guys'), 'Hey guys')
assert.equal(joinSpoken('Quick one.', 'can you check MBL'), 'Quick one. Can you check MBL')
assert.equal(joinSpoken('Also', 'the flow data'), 'Also the flow data')
assert.equal(joinSpoken('Typed  ', '  '), 'Typed  ')
assert.equal(joinSpoken('', '  spaced   out  '), 'Spaced out')

// Lines for problems; none for silence or a stop she asked for.
assert.match(voiceProblem('not-allowed'), /Siri or Dictation/)
assert.equal(voiceProblem('no-speech'), '')
assert.equal(voiceProblem('aborted'), '')
assert.match(voiceProblem('something-new'), /try again/)

// listen(): everything heard so far, then one end call with the problem line.
let made
class Rec { constructor () { made = this } start () { this.started = true } stop () { this.onend() } }
const heard = []; const ends = []
const stop = listen(Rec, { onText: t => heard.push(t), onEnd: p => ends.push(p) })
assert.equal(made.started, true)
assert.equal(made.continuous, true)
assert.equal(made.interimResults, true)
made.onresult({ results: [[{ transcript: 'hello' }]] })
made.onresult({ results: [[{ transcript: 'hello' }], [{ transcript: 'there' }]] })
assert.deepEqual(heard, ['hello', 'hello there'])
stop()
made.onend()
assert.deepEqual(ends, [''])

// A blocked microphone reports once.
const ends2 = []
listen(Rec, { onText: () => {}, onEnd: p => ends2.push(p) })
made.onerror({ error: 'not-allowed' })
made.onend()
assert.equal(ends2.length, 1)
assert.match(ends2[0], /microphone is off/)

// A recognizer that won't start reports instead of throwing.
class Broken { start () { throw new Error('no') } stop () {} }
const ends3 = []
listen(Broken, { onText: () => {}, onEnd: p => ends3.push(p) })
assert.equal(ends3.length, 1)

// iPhones and iPads (which call themselves a Mac with a touch screen) listen one stretch at a time.
assert.equal(isApplePhone({ navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)' } }), true)
assert.equal(isApplePhone({ navigator: { userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 } }), true)
assert.equal(isApplePhone({ navigator: { userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 0 } }), false)
assert.equal(isApplePhone(null), false)
listen(Rec, { onText: () => {}, onEnd: () => {}, continuous: false })
assert.equal(made.continuous, false)

// Listening that ends with nothing heard says so, with a code kept for diagnosis.
const ends4 = []
listen(Rec, { onText: () => {}, onEnd: (p, c) => ends4.push([p, c]) })
made.onend()
assert.deepEqual(ends4, [[HEARD_NOTHING, 'nothing-heard']])

// An unfamiliar error names its code and offers the keyboard's microphone.
const ends5 = []
listen(Rec, { onText: () => {}, onEnd: (p, c) => ends5.push([p, c]) })
made.onerror({ error: 'language-not-supported' })
made.onend()
assert.match(ends5[0][0], /language-not-supported/)
assert.equal(ends5[0][1], 'language-not-supported')

// Words heard, then the phone ends listening by itself: no problem line, no code.
const ends6 = []
listen(Rec, { onText: () => {}, onEnd: (p, c) => ends6.push([p, c]) })
made.onresult({ results: [[{ transcript: 'hi' }]] })
made.onend()
assert.deepEqual(ends6, [['', '']])

// Late words from the phone (Dec 10). The chat screen wires the microphone like this: what
// is heard fills the box only while that listening is still the current one.
{
  const turns = voiceTurns()
  let body = ''
  let listening = false
  const mic = () => {
    const before = body
    const turn = turns.start()
    listening = true
    return listen(Rec, {
      onText: said => { if (turns.mayWrite(turn)) body = joinSpoken(before, said) },
      onEnd: () => { if (!turns.mayEnd(turn)) return; turns.end(turn); listening = false },
    })
  }
  const edit = text => { if (listening) turns.clear(); body = text }
  const send = () => { turns.clear(); body = '' }

  // She talks, then starts typing; the phone sends the last words after that.
  mic()
  const first = made
  first.onresult({ results: [[{ transcript: 'pick up' }]] })
  assert.equal(body, 'Pick up')
  edit('Pick up oat milk')
  first.onresult({ results: [[{ transcript: 'pick up milk' }]] })
  assert.equal(body, 'Pick up oat milk', 'late words do not overwrite typing')

  // She talks and sends; the late words do not put the message back in the box.
  mic()
  const second = made
  second.onresult({ results: [[{ transcript: 'on my way' }]] })
  send()
  second.onresult({ results: [[{ transcript: 'on my way home' }]] })
  assert.equal(body, '', 'a sent message stays sent')

  // A second tap starts a new listening; the first one ending late leaves it running.
  mic()
  const old = made
  mic()
  const fresh = made
  old.onend()
  assert.equal(listening, true, 'the newer listening is still on')
  fresh.onresult({ results: [[{ transcript: 'hello' }]] })
  assert.equal(body, 'Hello')
}

console.log('duet voice: ok')
