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

// The line shown when the microphone can't be used, by the browser's error code.
export function voiceProblem(code) {
  if (code === 'not-allowed' || code === 'service-not-allowed')
    return 'The microphone is off for DUET. On an iPhone, turn on Siri or Dictation in Settings, and allow the microphone when asked.'
  if (code === 'audio-capture') return 'No microphone was found.'
  if (code === 'network') return "Speech recognition needs a connection, and the phone couldn't reach it."
  if (code === 'no-speech' || code === 'aborted') return ''
  return 'Speech recognition stopped. Tap the microphone to try again.'
}

// Starts listening. onText gets everything heard so far (final and still-changing words
// together) each time it changes; onEnd is called once when listening stops, with a problem
// line or ''. Returns a function that stops listening.
export function listen(Recognizer, { onText, onEnd, lang = 'en-US' }) {
  const rec = new Recognizer()
  rec.lang = lang
  rec.continuous = true
  rec.interimResults = true
  let problem = ''
  let ended = false
  rec.onresult = e => {
    let text = ''
    for (let i = 0; i < e.results.length; i++) text += `${e.results[i][0].transcript} `
    onText(text.trim())
  }
  rec.onerror = e => { problem = voiceProblem(e.error) }
  rec.onend = () => { if (!ended) { ended = true; onEnd(problem) } }
  try { rec.start() } catch { ended = true; onEnd(voiceProblem('start')) ; return () => {} }
  return () => { try { rec.stop() } catch { /* already stopped */ } }
}
