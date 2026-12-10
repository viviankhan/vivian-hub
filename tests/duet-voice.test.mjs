// Checks the microphone in DUET's chat: spoken words join what she typed, and a stopped or
// blocked microphone shows a plain line instead of failing silently.
import assert from 'node:assert/strict'
import { recognizerFor, joinSpoken, voiceProblem, listen } from '../duet/src/voice.js'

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

console.log('duet voice: ok')
