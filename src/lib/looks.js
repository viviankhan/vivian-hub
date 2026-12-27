// What you had on, from a photo: kept with the day's outfit (lib/daybreak.js),
// at the time you got dressed. Changing clothes later is another look, so a day
// can hold a few, and `items` is always the one you're in now.
//   outfit.looks: [{ id, at, items, pics, note }]   pics: photo ids (lib/photos.js)   note: what you wrote about it
// Pure: tests/looks.test.mjs.
const HOUR = 3600000
const list = (v) => (Array.isArray(v) ? v : [])
export function normalizeLooks(v) {
  return list(v).filter(l => l && typeof l.id === 'string' && Number(l.at) > 0).map(l => ({ id: l.id, at: Number(l.at), items: list(l.items).map(String).slice(0, 14), pics: list(l.pics).map(String).slice(0, 8), ...(l.note ? { note: String(l.note) } : {}) })).sort((a, b) => a.at - b.at).slice(-8)
}
const withLooks = (o, looks) => { const l = normalizeLooks(looks); return { ...o, items: l.at(-1)?.items.length ? l.at(-1).items : list(o?.items), note: o?.note || '', looks: l } }

// Several photos of the same clothes: a piece seen again in another one, maybe in
// other light, isn't a second piece. Two of a kind in one photo are two.
export function sameClothes(photos) {
  const out = [], kinds = new Set()
  for (const found of photos) { const fresh = list(found).filter(p => !kinds.has(p.kind)); for (const p of fresh) out.push(p); for (const p of fresh) kinds.add(p.kind) }
  return out
}
// Photos within an hour of each other are of getting dressed once.
export function byTime(shots, gap = HOUR) {
  const out = []
  for (const s of [...shots].sort((a, b) => a.at - b.at)) { const g = out.at(-1); if (g && s.at - g.at < gap) g.shots.push(s); else out.push({ at: s.at, shots: [s] }) }
  return out
}
// More photos within an hour of a look join it. Its time stays the earlier one.
export function addLook(outfit, look) {
  const all = normalizeLooks(outfit?.looks), near = all.find(l => Math.abs(l.at - look.at) < HOUR)
  const next = near ? { ...near, at: Math.min(near.at, look.at), items: [...new Set([...near.items, ...look.items])], pics: [...near.pics, ...look.pics], note: near.note || look.note } : look
  // What was picked last night was the plan. The photo is what you wore.
  return { outfit: withLooks(outfit, [...all.filter(l => l !== near), next]), id: next.id }
}
export const changeLook = (outfit, id, patch) => withLooks(outfit, normalizeLooks(outfit?.looks).map(l => (l.id === id ? { ...l, ...patch } : l)))
export function removeLook(outfit, id) {
  const looks = normalizeLooks(outfit?.looks).filter(l => l.id !== id)
  return looks.length ? withLooks(outfit, looks) : { ...outfit, items: [], looks: [] }
}
// When a photo was taken; else now, or this time of day on the day it was added to.
export function shotAt(takenAt, day, today, now = Date.now()) {
  if (Number.isFinite(takenAt) && takenAt > 0 && takenAt <= now + 60000) return takenAt
  if (!day || day === today) return now
  const t = new Date(now), d = new Date(day + 'T12:00:00'); d.setHours(t.getHours(), t.getMinutes(), 0, 0)
  return d.getTime()
}
