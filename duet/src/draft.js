// One message being written in the chat box. It keeps the same id until the message is
// stored or the text changes, and ignores a second tap while a send is under way. With
// the database refusing a second row with the same id, one draft can only become one message.

// The database's answer when a row with this id is already stored.
export const isDuplicate = e => /duplicate|already exists|23505/i.test((e && (e.message || e.code)) || '')

export function makeDraft(newId) {
  let id = null
  let busy = false
  return {
    get id() { return id },
    get busy() { return busy },
    // Changed text is a new message, so it gets a new id.
    edited() { id = null },
    // insert(id) stores the message. Answers 'sent', 'failed' (the text stays for a retry)
    // or 'ignored' (empty text, or a send already under way).
    async send(text, insert) {
      if (!String(text || '').trim() || busy) return 'ignored'
      if (!id) id = newId()
      busy = true
      try {
        await insert(id)
        id = null
        return 'sent'
      } catch (e) {
        // The same id already stored means an earlier tap got through: that is a success.
        if (isDuplicate(e)) { id = null; return 'sent' }
        return 'failed'
      } finally {
        busy = false
      }
    },
  }
}
