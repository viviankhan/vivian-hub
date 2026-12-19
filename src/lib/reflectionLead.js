// One conservative, within-person comparison for the Insights front page.
// Missing entries aren't controls; "earlier" means earlier recorded phone use.
export function reflectionLead(records) {
  const eligibleMood = x => Number.isFinite(x) && x >= 1 && x <= 5
  const local = (date, add = 0) => {
    const d = new Date(date + 'T12:00:00')
    d.setDate(d.getDate() + add)
    return d
  }
  const prevDay = date => {
    const d = local(date, -1)
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
  }
  const byDay = new Map((records || []).map(r => [r.date, r]))
  const known = []
  for (const r of byDay.values()) {
    const previous = byDay.get(prevDay(r.date))
    if (!eligibleMood(r.mood) || !Number.isFinite(previous?.bed)) continue
    known.push({ date:r.date, dow:local(r.date).getDay(), mood:r.mood, late:previous.bed >= 24*60 + 30 })
  }
  const earlier = known.filter(r => !r.late)
  const later = known.filter(r => r.late).sort((a,b) => a.date.localeCompare(b.date))
  const used = new Set()
  const pairs = []
  for (const l of later) {
    const days = e => Math.round(Math.abs(local(e.date) - local(l.date)) / 86400000)
    const e = earlier.filter(e => e.dow === l.dow && !used.has(e.date) && days(e) <= 21)
      .sort((a,b) => days(a) - days(b) || a.date.localeCompare(b.date))[0]
    if (!e) continue
    used.add(e.date)
    pairs.push({ later:l, earlier:e, delta:l.mood - e.mood })
  }
  if (pairs.length < 6 || local(pairs.at(-1).later.date) - local(pairs[0].later.date) < 20*86400000) return null
  const mean = pairs.reduce((sum,p) => sum + p.delta, 0) / pairs.length
  const support = pairs.filter(p => Math.sign(p.delta) === Math.sign(mean)).length
  if (Math.abs(mean) < .5 || support / pairs.length < .75) return null
  return { direction:mean < 0 ? 'lower' : 'higher', mean:Math.abs(mean), support, pairs, eligible:known.length }
}
