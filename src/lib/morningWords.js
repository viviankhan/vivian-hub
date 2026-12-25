// src/lib/morningWords.js
// The good-morning line is one the person wrote and saved, word for word, or
// there is no card at all. No stock lines and no quotes (ChatGPT's decision in
// comms #43, which Vivian asked it to make with Claude).
export const morningLine = (own) => String(own || '').trim()
