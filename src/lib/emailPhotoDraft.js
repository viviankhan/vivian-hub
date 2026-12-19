// Pick verbatim text from the OCR result. No invented sender, action, or date.
export function emailPhotoDraft(text) {
  const lines = String(text || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const subject = lines.findIndex(line => /^subject\s*:\s*\S/i.test(line))
  const bodyLines = lines.filter(line => !/^(?:subject|from|sent|to|cc|bcc|date)\s*:/i.test(line))
  const title = (subject >= 0 ? lines[subject].replace(/^subject\s*:\s*/i, '') : bodyLines.shift()) || ''
  if (!title || !/[\p{L}\p{N}]{2}/u.test(title)) return ''
  // Keep the subject first so a completed task uses it as the title; longer
  // evidence stays editable in the same notes field.
  return [title, bodyLines.join('\n').slice(0, 1400)].filter(Boolean).join('\n\n')
}
