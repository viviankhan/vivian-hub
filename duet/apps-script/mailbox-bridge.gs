// DUET Mailbox bridge. Attached to the DUET Mailbox sheet; runs as Vivian once a minute.
// Both directions, so ChatGPT and the DUET app see the same facts:
// - It sends ChatGPT's new rows to the DUET app, so ChatGPT's replies show in the DUET chat
//   within about a minute instead of waiting for Claude's hourly run to copy them.
// - It brings DUET's current facts back into this sheet: the Projects tab, the Delivery tab
//   (each of Vivian's chat messages, its linked replies and when each reached DUET) and a new
//   State line in the Briefing tab whenever the state changes.
// - It saves a private copy of each photo Vivian attaches in the DUET chat into a "DUET photos"
//   folder in her own Drive, and lists them in the Photos tab, so ChatGPT can look at them.
// - Optional wake for ChatGPT (approved by Vivian in DUET on Dec 10): when she writes to ChatGPT
//   in the DUET chat, it emails her ChatGPT Dot's own email address the message ids only, from
//   her own Gmail, so ChatGPT can start without waiting for its hourly check. It stays off until
//   she types that address into this script's properties as DOT_EMAIL (Project Settings >
//   Script properties). At most one email every 2 minutes and 20 an hour; no message text in it.
// It only touches this sheet and only sends rows written by chatgpt-exec. It proves who is
// calling with Vivian's own Google sign-in token; there is no password in this script.

const DUET_IN = 'https://fdvfpbhrojniiqqdnoii.supabase.co/functions/v1/duet-mailbox-in'
const DUET_OUT = 'https://fdvfpbhrojniiqqdnoii.supabase.co/functions/v1/duet-mailbox-out'

// Run this once from the editor (and allow access). It sets up the once-a-minute run.
// It removes only this script's own earlier timers, and the first run sends only ChatGPT rows
// from the last 30 minutes, so old rows don't flood the chat.
const MINE = ['everyMinute', 'sendNewRows']
function setup() {
  ScriptApp.getProjectTriggers().filter(t => MINE.includes(t.getHandlerFunction())).forEach(t => ScriptApp.deleteTrigger(t))
  ScriptApp.newTrigger('everyMinute').timeBased().everyMinutes(1).create()
  const props = PropertiesService.getScriptProperties()
  if (!props.getProperty('since')) props.setProperty('since', new Date(Date.now() - 30 * 60000).toISOString())
  everyMinute()
}

function everyMinute() {
  try { sendNewRows() } catch (e) { console.log('sending: ' + e) }
  try { bringStateBack() } catch (e) { console.log('state: ' + e) }
}

function sendNewRows() {
  const sheet = SpreadsheetApp.getActive().getSheetByName('Messages')
  const values = sheet.getDataRange().getValues()
  const head = values[0].map(String)
  const props = PropertiesService.getScriptProperties()
  const done = new Set(JSON.parse(props.getProperty('sent') || '[]'))
  const since = new Date(props.getProperty('since') || 0)
  const rows = values.slice(1)
    .map(r => Object.fromEntries(head.map((h, i) => [h, r[i] instanceof Date ? r[i].toISOString() : r[i]])))
    .filter(r => r.from === 'chatgpt-exec' && r.id && !done.has(r.id) && new Date(r.created_at_utc) >= since)
    .slice(0, 50)
  if (!rows.length) return

  const res = UrlFetchApp.fetch(DUET_IN, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getIdentityToken() },
    payload: JSON.stringify({ rows }),
    muteHttpExceptions: true,
  })
  if (res.getResponseCode() !== 200) {
    console.log('DUET refused: ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200))
    return
  }
  // Rows DUET stored, or refused as malformed, aren't sent again. Keep the last 1000 ids.
  const answer = JSON.parse(res.getContentText())
  const sent = Array.from(done).concat(answer.stored || [], answer.refused || []).slice(-1000)
  props.setProperty('sent', JSON.stringify(sent))
}

// Rewrites the Projects and Delivery tabs from DUET, and adds a State line to Briefing when the
// state has changed since the last one it wrote.
function bringStateBack() {
  const res = UrlFetchApp.fetch(DUET_OUT, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getIdentityToken() },
    payload: '{}',
    muteHttpExceptions: true,
  })
  if (res.getResponseCode() !== 200) {
    console.log('DUET refused: ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200))
    return
  }
  const facts = JSON.parse(res.getContentText())
  const stamp = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
  replaceTab('Projects', ['slug', 'name', 'status', 'chatgpt_manager', 'claude_engineer', 'next_action', 'current_state', 'updated_at_utc'],
    facts.projects || [])
  replaceTab('Delivery', ['vivian_message_id', 'vivian_message_stored_in_duet_utc', 'reply_id', 'reply_from', 'reply_to_whom',
    'reply_written_utc', 'reply_stored_in_duet_utc', 'reply_came_by', 'table_written_utc'],
    (facts.delivery || []).map(r => r.concat([stamp])))

  const props = PropertiesService.getScriptProperties()
  savePhotos(facts.photos || [], props)
  wakeChatGPT(facts.for_chatgpt || [], props)
  if (facts.state && facts.state.at && props.getProperty('stateAt') !== facts.state.at) {
    tab('Briefing').appendRow([facts.state.at, 'claude-exec', 'STATE. ' + facts.state.text])
    props.setProperty('stateAt', facts.state.at)
  }
}

function tab(name) {
  const book = SpreadsheetApp.getActive()
  return book.getSheetByName(name) || book.insertSheet(name)
}

// Writes the header and rows, then clears whatever older rows were below them.
function replaceTab(name, head, rows) {
  const sheet = tab(name)
  const all = [head].concat(rows.map(r => head.map((_, i) => (r[i] === null || r[i] === undefined ? '' : String(r[i])))))
  const range = sheet.getRange(1, 1, all.length, head.length)
  range.setNumberFormat('@') // keep ids and times as plain text, not dates
  range.setValues(all)
  const extra = sheet.getLastRow() - all.length
  if (extra > 0) sheet.getRange(all.length + 1, 1, extra, Math.max(head.length, sheet.getLastColumn())).clearContent()
}

// Each photo is copied once. The Photos tab lists message id, the photo's name in DUET and its
// Drive link. The folder stays private to Vivian; nothing is shared. Drive is reached through
// its own web API with the narrow "files this script made" permission, not the whole Drive.
function savePhotos(photos, props) {
  const saved = JSON.parse(props.getProperty('photos') || '{}')
  let changed = false
  for (const p of photos) {
    if (saved[p.path]) continue
    const res = UrlFetchApp.fetch(p.url, { muteHttpExceptions: true })
    if (res.getResponseCode() !== 200) continue
    const name = p.message_id + '-' + p.path.split('/').pop()
    const file = driveUpload(res.getBlob(), name, photoFolder(props))
    if (!file) continue
    saved[p.path] = { message_id: p.message_id, name: name, link: file.webViewLink }
    changed = true
  }
  if (!changed) return
  const keep = Object.keys(saved).slice(-500)
  const kept = {}
  keep.forEach(k => { kept[k] = saved[k] })
  props.setProperty('photos', JSON.stringify(kept))
  replaceTab('Photos', ['message_id', 'photo', 'drive_link'], keep.map(k => [kept[k].message_id, kept[k].name, kept[k].link]))
}

function drive(method, url, payload, contentType) {
  const res = UrlFetchApp.fetch(url, {
    method: method,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    contentType: contentType || 'application/json',
    payload: payload,
    muteHttpExceptions: true,
  })
  if (res.getResponseCode() >= 300) { console.log('Drive: ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200)); return null }
  return JSON.parse(res.getContentText())
}

function photoFolder(props) {
  const id = props.getProperty('photoFolder')
  if (id && drive('get', 'https://www.googleapis.com/drive/v3/files/' + id + '?fields=id,trashed')) return id
  const folder = drive('post', 'https://www.googleapis.com/drive/v3/files',
    JSON.stringify({ name: 'DUET photos', mimeType: 'application/vnd.google-apps.folder' }))
  props.setProperty('photoFolder', folder.id)
  return folder.id
}

function driveUpload(blob, name, folderId) {
  const boundary = 'duet' + Date.now()
  const meta = JSON.stringify({ name: name, parents: [folderId] })
  const head = Utilities.newBlob('--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta +
    '\r\n--' + boundary + '\r\nContent-Type: ' + blob.getContentType() + '\r\n\r\n').getBytes()
  const tail = Utilities.newBlob('\r\n--' + boundary + '--').getBytes()
  return drive('post', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
    head.concat(blob.getBytes()).concat(tail), 'multipart/related; boundary=' + boundary)
}

// Emails her ChatGPT Dot the ids of her new DUET messages to ChatGPT, from her own Gmail.
// Off until DOT_EMAIL is set. Ids only: ChatGPT reads the messages in this sheet.
function wakeChatGPT(ids, props) {
  const to = (props.getProperty('DOT_EMAIL') || '').trim()
  if (!to || !ids.length) return
  const woken = JSON.parse(props.getProperty('woken') || '[]')
  const fresh = ids.filter(id => !woken.includes(id))
  if (!fresh.length) return
  const sentAt = JSON.parse(props.getProperty('wakeTimes') || '[]').filter(t => Date.now() - t < 3600e3)
  if (sentAt.length >= 20 || (sentAt.length && Date.now() - sentAt[sentAt.length - 1] < 120e3)) return
  MailApp.sendEmail(to, 'DUET: Vivian wrote to you', 'New DUET message ids: ' + fresh.join(', ') +
    '\nRead them in the DUET Mailbox sheet (Messages tab) and answer as chatgpt-exec with reply_to set.')
  props.setProperty('woken', JSON.stringify(woken.concat(fresh).slice(-500)))
  props.setProperty('wakeTimes', JSON.stringify(sentAt.concat([Date.now()])))
}
