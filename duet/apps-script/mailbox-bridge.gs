// DUET Mailbox bridge. Attached to the DUET Mailbox sheet; runs as Vivian once a minute.
// It sends ChatGPT's new rows to the DUET app, so ChatGPT's replies show in the DUET chat
// within about a minute instead of waiting for Claude's hourly run to copy them.
// It only reads this sheet and only sends rows written by chatgpt-exec. It proves who is
// sending with Vivian's own Google sign-in token; there is no password in this script.

const DUET_URL = 'https://fdvfpbhrojniiqqdnoii.supabase.co/functions/v1/duet-mailbox-in'

// Run this once from the editor (and allow access). It sets up the once-a-minute run.
function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t))
  ScriptApp.newTrigger('sendNewRows').timeBased().everyMinutes(1).create()
  sendNewRows()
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

  const res = UrlFetchApp.fetch(DUET_URL, {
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
