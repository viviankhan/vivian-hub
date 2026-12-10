// Answers to "still using Claude?" (src/lib/webSync.js answerNight / sendNightAnswer):
// kept on the phone until the cloud has them, sent one at a time, and a newer
// answer is never cleared by an older send finishing.
// The functions are taken from the file as text and run with a fake cloud and storage.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const src = readFileSync(fileURLToPath(new URL('../src/lib/webSync.js', import.meta.url)), 'utf8')
const from = src.indexOf('const NIGHT_PENDING')
const to = src.indexOf('\n}\n', src.indexOf('async function sendNightAnswerNow')) + 3
const userLine = src.slice(src.indexOf('const nightUser'), src.indexOf('\n', src.indexOf('const nightUser')) + 1)
const body = userLine + src.slice(from, to).replace(/export /g, '')

let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

function setup(signedIn = 'user-a') {
  const store = new Map()
  const localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }
  const calls = []   // each upsert waits until the test settles it
  const who = { id: signedIn }
  const supabase = {
    auth: { getSession: async () => ({ data: { session: who.id ? { user: { id: who.id } } : null } }) },
    from: () => ({ upsert: (row) => new Promise(res => calls.push({ row, res })) }),
  }
  const fns = new Function('localStorage', 'supabase', `${body}; return { answerNight, sendNightAnswer }`)(localStorage, supabase)
  return { ...fns, store, calls, who }
}
const tick = async (n = 5) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)) }
const kept = (store) => JSON.parse(store.get('vivian_night_answer_pending') || 'null')

console.log('\n— an older send finishing does not clear a newer answer —')
{
  const { answerNight, sendNightAnswer, store, calls } = setup()
  store.set('vivian_night_answer_pending', JSON.stringify({ user: 'user-a', row: { reply: 'urgent' } }))
  const older = sendNightAnswer(); await tick()
  const newer = answerNight('tomorrow', 'Bloom'); await tick()
  ok('only one send at a time', calls.length === 1, calls.length)
  calls[0].res({ error: null }); await older; await tick()
  ok('the newer answer is still kept after the older one lands', kept(store)?.row?.reply === 'tomorrow')
  ok('and it is sent next', calls.length === 2 && calls[1].row.reply === 'tomorrow', calls.map(c => c.row.reply))
  calls[1].res({ error: { message: 'offline' } })
  ok('it failed', (await newer) === false)
  ok('so it is still kept to try again', kept(store)?.row?.reply === 'tomorrow')
  const again = sendNightAnswer(); await tick()
  calls[2].res({ error: null })
  ok('sent once back online', (await again) === true && !store.has('vivian_night_answer_pending'))
}

console.log('\n— an answer stays with the account it was given under —')
{
  const { answerNight, sendNightAnswer, store, calls, who } = setup('user-a')
  const first = answerNight('tomorrow', 'Private note'); await tick()
  calls[0].res({ error: { message: 'offline' } }); await first
  ok('kept, with its account', kept(store)?.user === 'user-a')
  who.id = 'user-b'
  await sendNightAnswer(); await tick()
  ok('another account signed in: not sent', calls.length === 1)
  ok('and still kept for its own account', kept(store)?.user === 'user-a')
  who.id = 'user-a'
  const back = sendNightAnswer(); await tick()
  calls[1].res({ error: null })
  ok('sent once that account is back', (await back) === true && calls.length === 2 && !store.has('vivian_night_answer_pending'))
  who.id = null
  ok('signed out: nothing is kept to send later', (await answerNight('urgent')) === false && !store.has('vivian_night_answer_pending'))
}
{
  const { sendNightAnswer, store, calls } = setup('user-b')
  store.set('vivian_night_answer_pending', JSON.stringify({ reply: 'urgent', note: 'old' }))
  await sendNightAnswer(); await tick()
  ok('one kept before accounts were noted is dropped, not sent', calls.length === 0 && !store.has('vivian_night_answer_pending'))
}

console.log('\n— tonight’s window: an older save can’t land after turning it off —')
{
  const wFrom = src.indexOf('const nightUser')
  const wTo = src.indexOf('\n}\n', src.indexOf('function sendWindow')) + 3
  const calls = []
  const who = { id: 'user-a' }
  const supabase = { auth: { getSession: async () => ({ data: { session: who.id ? { user: { id: who.id } } : null } }) }, from: () => ({ upsert: (row) => new Promise(res => calls.push({ row, res })) }) }
  const { saveNightWindow, retryNightWindow } = new Function('supabase', `${src.slice(wFrom, wTo).replace(/export /g, '')}; return { saveNightWindow, retryNightWindow }`)(supabase)
  const on = saveNightWindow({ bedMs: Date.UTC(2026, 11, 10, 6, 5), wakeMs: Date.UTC(2026, 11, 10, 14, 35), startMs: Date.UTC(2026, 11, 10, 5), brief: null }); await tick()
  const turnedOn = saveNightWindow({ bedMs: Date.UTC(2026, 11, 10, 6, 10), wakeMs: Date.UTC(2026, 11, 10, 14, 40), startMs: Date.UTC(2026, 11, 10, 5), brief: null })
  const off = saveNightWindow(null); await tick()
  ok('one save at a time', calls.length === 1, calls.length)
  calls[0].res({ error: null }); await on; await tick()
  ok('the one in between is skipped, and “off” is sent last', calls.length === 2 && calls[1].row.bed_at === null, calls.map(c => c.row.bed_at))
  calls[1].res({ error: null }); await turnedOn; await off
  ok('nothing is sent after it', calls.length === 2)
  // Codex: turned off while offline, it is sent again when the phone is back.
  const offAgain = saveNightWindow({ bedMs: 1, wakeMs: 2, startMs: 1, brief: null }); await tick()
  calls[2].res({ error: null }); await offAgain
  const offline = saveNightWindow(null); await tick()
  calls[3].res({ error: { message: 'offline' } }); await offline
  const retry = retryNightWindow(); await tick()
  ok('an “off” that failed is sent again on retry', calls.length === 5 && calls[4].row.bed_at === null, calls.length)
  calls[4].res({ error: null }); await retry
  await retryNightWindow(); await tick()
  ok('and not again once saved', calls.length === 5)
  // Codex: another account signs in without a reload; the same "off" is still sent for it.
  who.id = 'user-b'
  const forB = saveNightWindow(null); await tick()
  ok('the same window for another account is still saved', calls.length === 6 && calls[5].row.bed_at === null, calls.length)
  calls[5].res({ error: null }); await forB
  who.id = null
  await saveNightWindow({ bedMs: 1, wakeMs: 2, startMs: 1, brief: null }); await tick()
  ok('signed out: nothing is sent', calls.length === 6)
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
