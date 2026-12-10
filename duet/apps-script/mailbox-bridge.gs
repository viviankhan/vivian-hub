// DUET Mailbox bridge. Attached to the DUET Mailbox sheet; runs as Vivian once a minute.
// Both directions, so ChatGPT and the DUET app see the same facts:
// - It sends ChatGPT's new rows to the DUET app, so ChatGPT's replies show in the DUET chat
//   within about a minute instead of waiting for Claude's hourly run to copy them.
// - It brings DUET's current facts back into this sheet: the Projects tab, the Delivery tab
//   (each of Vivian's chat messages, its linked replies and when each reached DUET) and a new
//   State line in the Briefing tab whenever the state changes.
// It only touches this sheet and only sends rows written by chatgpt-exec. It proves who is
// calling with Vivian's own Google sign-in token; there is no password in this script.

const DUET_IN = 'https://fdvfpbhrojniiqqdnoii.supabase.co/functions/v1/duet-mailbox-in'
const DUET_OUT = 'https://fdvfpbhrojniiqqdnoii.supabase.co/functions/v1/duet-mailbox-out'

// Run this once from the editor (and allow access). It sets up the once-a-minute run.
function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t))
  ScriptApp.newTrigger('everyMinute').timeBased().everyMinutes(1).create()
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
  const rows = values.slice(1)
    .map(r => Object.fromEntries(head.map((h, i) => [h, r[i] instanceof Date ? r[i].toISOString() : r[i]])))
    .filter(r => r.from === 'chatgpt-exec' && r.id && !done.has(r.id))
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
