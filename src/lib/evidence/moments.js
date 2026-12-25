// What came right before a mood rating, and what came right after: songs and
// apps. The time order is real here, so each is its own comparison, one row a
// rating instead of one a day. A window with no music (or no app) recorded is
// left out: it can't be told from one that wasn't being recorded.
const HOUR = 3600000
export const WINDOW = 2 * HOUR, TOP = 4, TIMES = 10   // the 4 most frequent of each, if there at least 10 times by the split
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const one = (v) => String(Math.round(v * 10) / 10), pct = (v) => `${Math.round(v * 100)}%`

export function moments(eps, { from, split }) {
  const ratings = eps.filter(e => e.kind === 'rating' && e.value.mood != null && e.date >= from), out = []
  const early = ratings.filter(r => r.date <= split)
  if (early.length < 16) return out
  const mid = median(early.map(r => r.value.mood))
  // The same time of day, in the same 4 weeks.
  const kind = (r) => `${new Date(r.at).getHours() < 15 ? 'day' : 'evening'}|${Math.floor(r.at / (28 * 24 * HOUR))}`
  for (const [type, keyOf, name, was, other] of [['play', e => e.key, e => `“${e.what}” by ${e.by}`, 'played', 'other music'], ['app', e => e.what, e => e.what, 'open', 'other apps']]) {
    const all = eps.filter(e => e.kind === type).sort((a, b) => a.at - b.at), count = new Map()
    for (const e of all) if (e.date <= split) count.set(keyOf(e), { n: (count.get(keyOf(e))?.n || 0) + 1, e })
    const top = [...count].filter(([, v]) => v.n >= TIMES).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).slice(0, TOP)
    const seen = (a, b) => all.filter(e => e.at >= a && e.at < b).map(keyOf)
    const near = new Map(ratings.map(r => [r.id, { before: seen(r.at - WINDOW, r.at), after: seen(r.at, r.at + WINDOW) }]))
    const part = (k) => ({ key: `${type}:${k}`, blob: 'mind', source: type === 'play' ? 'plays your music service recorded' : 'app openings your phone reported' }), mood = { key: 'mood', blob: 'mind', source: 'your check-ins' }
    for (const [k, { e }] of top) {
      out.push({ id: `${type}:${k}>mood:before`, parts: [part(k)], outcome: mood, lag: 0, order: 'before', min: 0.4,
        pairs: (a, b) => ratings.filter(r => r.date >= a && r.date <= b && near.get(r.id).before.length).map(r => ({ date: r.date, y: r.value.mood, x: +near.get(r.id).before.includes(k), kind: kind(r) })),
        say: (g) => `With ${name(e)} ${was} in the 2 hours before, your mood rating averaged ${one(g.with)}/5, compared with ${one(g.without)}/5 after ${other}.` })
      out.push({ id: `mood>${type}:${k}:after`, parts: [mood], outcome: part(k), lag: 0, order: 'before', min: 0.25,
        pairs: (a, b) => ratings.filter(r => r.date >= a && r.date <= b && near.get(r.id).after.length).map(r => ({ date: r.date, y: +near.get(r.id).after.includes(k), x: +(r.value.mood > mid), kind: kind(r) })),
        say: (g) => `In the 2 hours after a mood rating above ${one(mid)}/5, ${name(e)} was ${was} ${pct(g.with)} of the time, compared with ${pct(g.without)} after lower ones.` })
    }
  }
  return out
}
