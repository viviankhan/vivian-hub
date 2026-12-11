// Speaking a message instead of typing it. Uses the phone's own speech recognition, the one
// Safari offers web pages (on an iPhone it needs Siri or Dictation turned on). It is free and
// needs no key or account. The words appear in the message box as she speaks, and she still
// taps Send herself, so nothing goes out that she hasn't seen.

// The browser's speech recognizer, or null when this browser has none.
export function recognizerFor(win) {
  if (!win) return null
  return win.SpeechRecognition || win.webkitSpeechRecognition || null
}

// What the box shows while she speaks: what she had already typed, then what she has said so
// far. Spoken words go on the end, after a space, and the first one starts with a capital
// letter when it begins the message or follows a full stop.
export function joinSpoken(before, spoken) {
  const said = (spoken || '').replace(/\s+/g, ' ').trim()
  if (!said) return before || ''
  const base = (before || '').replace(/\s+$/, '')
  const startsSentence = !base || /[.!?]$/.test(base)
  const words = startsSentence ? said[0].toUpperCase() + said.slice(1) : said
  return base ? `${base} ${words}` : words
}

// True on an iPhone or iPad (iPads report themselves as a Mac with a touch screen). Safari there
// is less reliable when asked to keep listening through pauses, so DUET listens for one stretch
// of speech at a time instead.
export function isApplePhone(win) {
  const nav = win && win.navigator
  if (!nav) return false
  return /iPhone|iPad|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
}

// Shown when listening ends without a word heard and without an error.
export const HEARD_NOTHING = "I didn't hear anything. Tap the microphone and try again, or use the microphone key on the iPhone keyboard."

// The line shown when the microphone can't be used, by the browser's error code.
export function voiceProblem(code) {
  if (code === 'not-allowed' || code === 'service-not-allowed')
    return 'The microphone is off for DUET. On an iPhone, turn on Siri or Dictation in Settings, and allow the microphone when asked.'
  if (code === 'audio-capture') return 'No microphone was found.'
  if (code === 'network') return "Speech recognition needs a connection, and the phone couldn't reach it."
  if (code === 'no-speech' || code === 'aborted') return ''
  return `Speech recognition stopped (${code}). Tap the microphone to try again, or use the microphone key on the iPhone keyboard.`
}

// Starts listening. onText gets everything heard so far (final and still-changing words
// together) each time it changes; onEnd is called once when listening stops, with a problem
// line or '' and the browser's error code or '' (the code is kept so a failure on her phone can
// be looked into without asking her). Returns a function that stops listening.
export function listen(Recognizer, { onText, onEnd, lang = 'en-US', continuous = true }) {
  let ended = false
  const finish = (line, code) => { if (!ended) { ended = true; onEnd(line, code) } }
  let rec
  try { rec = new Recognizer() } catch (e) { finish(voiceProblem('start'), `start: ${e && e.name}`); return () => {} }
  rec.lang = lang
  rec.continuous = continuous
  rec.interimResults = true
  let problem = ''
  let code = ''
  let heard = false
  let stoppedByHer = false
  rec.onresult = e => {
    let text = ''
    for (let i = 0; i < e.results.length; i++) text += `${e.results[i][0].transcript} `
    text = text.trim()
    if (text) heard = true
    onText(text)
  }
  rec.onerror = e => { code = e.error || 'unknown'; problem = voiceProblem(code) }
  rec.onend = () => finish(problem || (heard || stoppedByHer || code === 'aborted' ? '' : HEARD_NOTHING), code || (heard || stoppedByHer ? '' : 'nothing-heard'))
  try { rec.start() } catch (e) { finish(voiceProblem('start'), `start: ${e && e.name}`); return () => {} }
  return () => { stoppedByHer = true; try { rec.stop() } catch { /* already stopped */ } }
}

// Which listening may still write into the message box. Typing, sending or a new tap of the
// microphone ends the current one, so words the phone hands over late can't overwrite what she
// typed or put a sent message back in the box (Dec 10).
export function voiceTurns() {
  let current = null
  return {
    start() { const turn = {}; current = turn; return turn },
    mayWrite(turn) { return current === turn },
    // A listening that ends after a newer one began leaves the newer one alone.
    mayEnd(turn) { return !current || current === turn },
    end(turn) { if (current === turn) current = null },
    clear() { current = null },
  }
}
