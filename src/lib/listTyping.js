// src/lib/listTyping.js
// Lists typed into a text box carry on by themselves: after "- milk" or "1. milk",
// Enter starts the next "- " or "2. ", and Enter on an empty one ends the list.
// Pure: tested in tests/listTyping.test.mjs.
const MARK = /^(\s*)(?:([-*•–])|(\d{1,3})([.)]))[ \t]+/

// `value` and `caret` are the box just after Enter put its new line in.
// → { value, caret } with the list carried on, or null when it isn't a list.
export function carryList(value, caret) {
  if (value[caret - 1] !== '\n') return null
  const from = value.lastIndexOf('\n', caret - 2) + 1
  const line = value.slice(from, caret - 1)
  const m = MARK.exec(line)
  if (!m) return null
  const after = value.slice(caret)
  const [mark, pad, bullet, num, dot] = m
  // Nothing written on it: Enter ends the list and leaves a plain empty line.
  if (line.length === mark.length && (!after || after[0] === '\n')) {
    return { value: value.slice(0, from) + after, caret: from }
  }
  const next = `${pad}${bullet || `${Number(num) + 1}${dot}`} `
  return { value: value.slice(0, caret) + next + (num ? renumber(after, pad, dot, Number(num) + 2) : after), caret: caret + next.length }
}

// The numbers under a new one move up by one, as far as that list goes.
function renumber(rest, pad, dot, n) {
  const lines = rest.split('\n')
  for (let i = 1; i < lines.length; i++) {
    const m = MARK.exec(lines[i])
    if (!m || !m[3] || m[1] !== pad || m[4] !== dot) break
    lines[i] = `${pad}${n++}${dot}${lines[i].slice(pad.length + m[3].length + 1)}`
  }
  return lines.join('\n')
}
