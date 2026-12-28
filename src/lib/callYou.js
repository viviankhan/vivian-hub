// src/lib/callYou.js
// What Bloom calls you, and your pronouns. Both are yours to fill in or leave
// empty (Settings → Your name), and kept with the rest of your records.
//   called('Good morning', 'Viv') → 'Good morning, Viv'
//   fill('{name} did {their} best', you) → for your own goodnight lines
// Bloom says "you" to you, so pronouns are only for words about you.
// Pure: tests/callYou.test.mjs.
export const SETS = [['she/her', ['she', 'her', 'her']], ['he/him', ['he', 'him', 'his']], ['they/them', ['they', 'them', 'their']]]
const tidy = (v, n) => String(v ?? '').replace(/[\s{}<>]+/g, ' ').trim().slice(0, n)
export const normalizeYou = (v) => { const birth = normalizeBirth(v?.birth); return { nick: tidy(v?.nick, 24), pronouns: tidy(v?.pronouns, 30), ...(birth ? { birth } : {}) } }
// When and where you were born, for the campfire's puddle (lib/astro.js). Never sent anywhere with your name.
export function normalizeBirth(b) {
  const p = b?.place, out = { date: /^\d{4}-\d{2}-\d{2}$/.test(b?.date || '') ? b.date : '', time: /^\d{2}:\d{2}$/.test(b?.time || '') ? b.time : '', place: p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.zone ? { name: tidy(p.name, 60), lat: p.lat, lng: p.lng, zone: String(p.zone).slice(0, 40) } : null }
  return out.date || out.time || out.place ? out : null
}
// The name goes before the last mark: "How are you?" → "How are you, Viv?"
export function called(line, nick) {
  const name = tidy(nick, 24)
  return name ? line.replace(/[.?!]?$/, end => `, ${name}${end}`) : line
}
// she/they takes the first. One Bloom doesn't know, like ze/zir, is used as written.
export function words(pronouns) {
  const p = tidy(pronouns, 30).toLowerCase(), parts = p.split(/[/, ]+/).filter(Boolean)
  const known = SETS.find(([, w]) => w[0] === parts[0])
  if (known) return known[1]
  return parts.length >= 2 ? [parts[0], parts[1], parts[2] || parts[1]] : SETS[2][1]
}
export function fill(line, you) {
  const { nick, pronouns } = normalizeYou(you), [they, them, their] = words(pronouns)
  const out = String(line).replace(/,\s*\{name\}/g, () => (nick ? `, ${nick}` : '')).replace(/\{(name|they|them|their)\}/g, (_, w) => ({ name: nick || they, they, them, their })[w])
  return out.replace(/^\p{Ll}/u, c => (line[0] === '{' ? c.toUpperCase() : c))
}
// For the Assistant, which writes to you and about you. Nothing filled in,
// nothing sent.
export function savedYou() {
  try { const { nick, pronouns } = normalizeYou(JSON.parse(localStorage.getItem('vivian_wellness_mind') || '{}').you), you = { nick, pronouns }; return you.nick || you.pronouns ? you : null } catch { return null }
}
