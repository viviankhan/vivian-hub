// src/components/StudyPortrait.jsx
// ─────────────────────────────────────────────────────────────
// What Insights shows from lib/scientist.js, in two parts:
//
//   PortraitLead   the one thing to read first, on its own page
//   StudyPortrait  the last 28 days as you logged them, then folded sections:
//                  patterns and their checks, what is different lately, what
//                  you write about beside what you log, your own words, low
//                  spells, symptoms, and anything you have hidden
//
// Every pattern opens to the days behind it. Your marks sit beside a pattern:
// "This is wrong" and "Hide this" move it to Hidden, where it can be put back. No mark changes a
// count or a check. Your own words stay folded until you open them, because
// some are hard to meet again without asking to.
// ─────────────────────────────────────────────────────────────
import { rated } from '../lib/ratingWords.js'
import { emotionMeta } from '../lib/wellness.js'
import { MISSING_TITLE, MISSING_LINE } from '../lib/useCoverage.js'
import { fmtHours } from '../lib/insights.js'
import { RULES, TURN, putAway } from '../lib/scientist.js'
import { LastDays } from './YouLandscape.jsx'
import { BothSides, dates } from './LivingInsights.jsx'

const day = (at) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const key = (k) => day(k + 'T12:00:00')
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const pct = (v) => `${Math.round(v * 100)}%`

export function Fold({ title, count, testid, children }) {
  return <details className="you-fold" data-testid={testid}><summary><span>{title}</span>{count != null && <small>{count}</small>}</summary><div className="you-fold-in">{children}</div></details>
}

export function Marks({ id, fb, mark, hide = true }) {
  return <span className="study-marks" role="group" aria-label="Your mark">
    <button type="button" className={fb[id] === 'yes' ? 'on' : ''} aria-pressed={fb[id] === 'yes'} onClick={() => mark(id, 'yes')}>Fits me</button>
    <button type="button" className={fb[id] === 'no' ? 'on no' : ''} aria-pressed={fb[id] === 'no'} onClick={() => mark(id, 'no')}>This is wrong</button>
    {hide && <button type="button" onClick={() => mark(id, 'hide')}>Hide this</button>}
  </span>
}

const status = (t) => (t.past ? TURN[t.lately.state].replace(/\.$/, '') : t.verdict === 'held' ? 'This keeps showing up' : t.verdict === 'dropped' ? 'This didn’t hold up' : 'I’m still seeing whether this holds up')
// What one still being checked is from: its dates, and how many of those days had both things recorded.
const early = ({ evidence: d, nWith, nWithout }) => (d?.from && d.withDates ? `. ${key(d.from)} to ${key(d.to)}: ${d.eligible} of ${plural(d.total, 'day')} could be compared, ${d.withDates.length} with it and ${d.withoutDates.length} without.` : `. ${nWith} days with it and ${nWithout} without.`)

// One set of days: each side, the exceptions, and how many could be compared.
function Days({ d, t }) {
  const odd = [...d.against, ...(d.againstWithout || [])].sort()
  return <>
    <dt>{t.did ? `When ${t.did}` : 'When it happened'} ({plural(d.withDates.length, 'day')})</dt><dd>{dates(d.withDates)}</dd>
    <dt>Other comparable days ({d.withoutDates.length})</dt><dd>{dates(d.withoutDates)}</dd>
    <dt>When it didn’t fit</dt><dd>{!odd.length ? 'None of them.' : odd.length > 1 && odd.length === d.eligible ? 'All of them.' : `${dates(odd)}.`}</dd>
    <dt>Where I found this</dt><dd>{d.eligible} of {plural(d.total, 'day')}, {key(d.from)} to {key(d.to)}.{d.eligible < d.total ? ' The rest were missing one of the two.' : ''}</dd>
  </>
}

// One that held up before and isn't so on the last 28 days: the newer days, then
// the ones it was checked on, each with its own dates and never added together.
function Turned({ t, turn = true }) {
  const span = (d) => `${key(d.from)} to ${key(d.to)}`
  return <div className="lv-turned" data-testid="portrait-turned">
    {turn && <p className="lv-turn">{TURN[t.lately.state]}</p>}
    <p><b>{span(t.lately.days)}</b>{t.lately.text}</p>
    {t.span && <p><b>{span(t.span)}</b>{t.line}</p>}
  </div>
}

// The days behind it: first the ones it was noticed on, then the newer ones it
// was tried against.
export function Evidence({ t, table = null, first = null, foot = null, open = false }) {
  const e = t.evidence, sided = t.cut != null, c = t.check
  const lately = t.verdict === 'held' && t.span && t.lately && (t.past || t.span.to < t.lately.days.from) && (
      <div data-testid="evidence-lately">
        <h4>Lately</h4>
        {t.span.to >= t.lately.days.from && <p className="you-quiet">Some of these days are also in the check under this.</p>}
        <p>{t.lately.text}</p>
        <BothSides t={t} table={table} d={t.lately.days} />
        <dl><Days d={t.lately.days} t={t} /></dl>
      </div>)
  // Two sets of days, never added together: the later ones it was tried on,
  // and the ones it was first noticed on.
  const found = (
      <div data-testid="evidence-found">
        <h4>When I first noticed this</h4>
        <p className="you-quiet">{key(t.foundOn)}, from the days up to then.</p>
        <p>{t.text}</p>
        {e.recomputed && <p className="you-quiet">I didn’t save the exact days back then. There were {t.nWith} and {t.nWithout}. These are how your records read now, so they may not match.</p>}
        <BothSides t={t} table={table} d={e} />
        <dl><Days d={e} t={t} /></dl>
      </div>)
  const later = (
      <div data-testid="evidence-check">
        <h4>{c ? (lately ? 'When I checked it' : 'On later days') : 'Still to check'}</h4>
        {c ? <>
          <p className="you-quiet">Checked on {key(t.checkedOn)}, only on days after {key(t.foundOn)}.</p>
          <p>{t.checkText}</p>
          <BothSides t={t} table={table} d={c.days} />
          {c.days ? <dl><Days d={c.days} t={t} /></dl> : <p className="you-quiet">That’s {c.nWith} and {plural(c.nWithout, 'day')}, all after {key(t.foundOn)}. I didn’t save which ones.</p>}
        </> : <p>Once there are {RULES.testSide} newer days {sided ? 'of each kind' : 'with it and 4 without'}. So far there are {t.soFar.with} and {t.soFar.without}.</p>}
      </div>)
  return (
    <details className="you-evidence" data-testid="portrait-evidence" open={open || undefined}>
      <summary>See the days</summary>
      {first}
      <p>{t.past ? 'These two things tended to happen together before.' : 'These two things have tended to happen together.'} I don’t know whether one caused the other.</p>
      {c ? <>{lately}{later}{found}</> : <>{found}{later}</>}
      <dl>
        {t.matched?.length > 0 && <><dt>What matched</dt><dd>I grouped activity entries by words in their titles and descriptions; some may be unrelated. {t.matched.slice(0, 8).map(m => `${m.title} (${key(m.date)})`).join(', ')}{t.matched.length > 8 ? `, and ${t.matched.length - 8} more` : ''}.</dd></>}
        <dt>Also on those days</dt><dd>{e.also.length ? <>{e.also.map(a => `${a.name[0].toUpperCase()}${a.name.slice(1)} on ${pct(a.with)} of those days and ${pct(a.without)} of the others.`).join(' ')} There may be things I don’t record, too.</> : 'Nothing else I record stood out. There may be things I don’t.'}</dd>
        <dt>Where it comes from</dt><dd>{e.sources.map(x => x[0].toUpperCase() + x.slice(1)).join('. ')}.{t.lag ? ' Each day is compared with the day before it, and the dates are the later day.' : ''}</dd>
      </dl>
      {foot}
    </details>
  )
}

// A sentence you can tap for what is behind it. It is words in a paragraph, not
// a row (Vivian, 2026-12-25: "nothing should look like bullets to read"), and a
// real button can't run on from one line to the next, so it is said to be one.
export function Say({ children, open, onTap }) {
  return <span role="button" tabIndex={0} className="lv-say" aria-expanded={open} onClick={onTap} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap() } }}>{children}</span>
}
// One finding: its sentence, and behind a tap the numbers and every day of it.
export function Theory({ t, fb, mark, table = null, open = false, onToggle, bare = false, why = null }) {
  return (
    <span id={'lv-' + t.id} className="lv-finding" data-testid="portrait-theory">
      {bare ? <strong className="lv-head">{t.head}</strong> : <><Say open={open} onTap={onToggle}>{t.head}</Say>{' '}</>}
      {open && <div className="lv-finding-in">{why}{(t.verdict !== 'held' || t.past) && <p className="you-quiet">{status(t)}{!t.verdict && !t.past && early(t)}</p>}{t.past ? <Turned t={t} turn={false} /> : <p>{t.line}</p>}<Evidence t={t} table={table} open foot={<Marks id={t.id} fb={fb} mark={mark} />} /></div>}
    </span>
  )
}

export function PortraitLead({ s, ready, cutOff = false, since, recorded, fb, mark, table = null, n = null, picture = null }) {
  const lead = s?.lead, t = lead?.theory && s.theories.find(x => x.id === lead.theory), c = lead?.change
  const joined = !!(t && c)   // a change this week that a pattern is about
  const id = lead?.theory || (lead?.value ? 'value:' + lead.value : null)
  return (
    <section className="you-lead" data-testid="portrait-lead" aria-labelledby="you-lead-title">
      <div className="you-lead-in">
        {(lead?.label || n) && <div className="you-kicker">{n && <i className={t?.verdict === 'held' ? '' : 'early'}>{n}</i>}{lead.label || 'Different in the last 7 days'}</div>}
        <h2 id="you-lead-title">{lead ? lead.title : cutOff ? MISSING_TITLE : ready ? 'Nothing stands out yet.' : 'One moment…'}</h2>
        {t?.past ? <Turned t={t} /> : lead ? [t && !joined ? t.line : lead.lines[0]].map(l => <p key={l} className={t ? 'you-say long' : 'you-say'}>{l}</p>) : cutOff ? <p className="you-say" data-testid="cut-off">{MISSING_LINE}</p> : ready && <p className="you-say">I’m getting to know your days.</p>}
        {id && <div className="you-under">
          {t && <Evidence t={t} table={table} first={joined && <><div className="you-status">{status(t)}</div><p>{t.head}</p><p>{t.line}</p></>} foot={<Marks id={id} fb={fb} mark={mark} />} />}
          {!t && <Marks id={id} fb={fb} mark={mark} />}
        </div>}
        {!t && lead?.change && picture}
        {!t && lead && recorded > 0 && <p className="you-quiet you-days-n">{plural(recorded, 'day')} of records, looking back to {key(since)}{c && !t ? `. The last 7 days have ${plural(c.n, 'recorded day')}, before it ${c.nBefore}, ${c.source}` : ''}.</p>}
      </div>
    </section>
  )
}

// Found and still standing first, then what held up before and isn't so lately
// (or can't be told), then what was dropped.
export const theoriesOf = (s, fb) => {
  const shown = (s?.theories || []).filter(t => !putAway(fb, t.id)).sort((a, b) => (b.verdict === 'held') - (a.verdict === 'held') || a.p - b.p)
  return { open: shown.filter(t => t.verdict !== 'dropped' && !t.past), before: shown.filter(t => t.past), gone: shown.filter(t => t.verdict === 'dropped') }
}
export const Recent = ({ s }) => (s ? <LastDays waves={s.waves} strata={s.strata} currents={s.currents} /> : null)

export default function StudyPortrait({ s, fb, mark }) {
  if (!s) return null
  const no = (id) => putAway(fb, id)
  const values = s.values.rows.filter(r => !no('value:' + r.id)).slice(0, 7)
  const feelings = s.mood?.feelings || [], helped = s.helped.rows
  const hidden = [
    ...s.theories.filter(t => no(t.id)).map(t => ({ id: t.id, text: t.head, note: t.past ? 'This kept showing up before' : status(t) })),
    ...s.values.rows.filter(r => no('value:' + r.id)).map(r => ({ id: 'value:' + r.id, text: r.name, note: 'Writing and logging' })),
    ...s.saidHidden.map(l => ({ id: l.id, text: l.text, note: 'Your words' })),
  ]
  return (
    <div data-testid="portrait" className="you-portrait">
      {values.length > 0 && <Fold title="What’s on your mind, and what fills your days" count={values.length} testid="portrait-values">
        {values.map(r => (
          <div key={r.id} className="study-card">
            <p>{r.name}</p>
            <div className="you-quiet">Wrote about it on {plural(r.saidDays, 'day')}. Logged on {plural(r.didDays, 'day')}{r.mins > 0 ? `, ${fmtHours(r.mins)}` : ''}.</div>
            {r.gap && s.lead?.value !== r.id && <div className="you-quiet">{r.gap}</div>}
            {r.quotes.length > 0 && <details className="you-evidence study-quotes"><summary>Your words</summary>{r.quotes.map((q, i) => <blockquote key={i}>{q.text.length > 220 ? q.text.slice(0, 220) + '…' : q.text}<cite>{day(q.at)}, {q.from}</cite></blockquote>)}</details>}
            {s.lead?.value !== r.id && <div className="study-meta"><Marks id={'value:' + r.id} fb={fb} mark={mark} /></div>}
          </div>
        ))}
        <p className="you-quiet">Last 60 days. I’m matching words here, so I can get it wrong.</p>
      </Fold>}

      {s.said.length > 0 && <Fold title="In your words" count={s.said.reduce((n, g) => n + g.lines.length, 0)} testid="portrait-said">
        {s.said.map(g => (
          <details key={g.id} className="you-evidence study-quotes">
            <summary>{g.name} · {g.lines.length}</summary>
            {g.lines.slice(0, 12).map(l => <blockquote key={l.id}>{l.text}<cite>{day(l.at)}, {l.from}<button type="button" onClick={() => mark(l.id, 'hide')}>Hide this</button></cite></blockquote>)}
          </details>
        ))}
      </Fold>}

      {(s.mood?.count > 0 || helped.length > 0) && <Fold title="When you’ve had a low day" count={helped.length || null} testid="portrait-mood">
        <p className="you-quiet">What you recorded afterward</p>
        {s.mood?.count > 0 && <p>{plural(s.mood.count, 'mood')} on {plural(s.mood.days, 'day')}, {rated(Number(s.mood.avg))} on average.{feelings.length > 0 ? ` You tagged ${feelings.slice(0, 3).map(f => `${emotionMeta(f.id)?.name || f.name} ${plural(f.n, 'time')}`).join(', ')}.` : ''}</p>}
        {helped.map(h => <div key={h.name} className="study-card" data-testid="portrait-helped">
          <p>{h.text}</p>
          {h.observed ? <details className="you-evidence"><summary>Dates</summary><p>{dates(h.observed)}</p></details> : <details className="you-evidence"><summary>Dates and what was left out</summary><dl>
            <dt>With it recorded</dt><dd>{dates(h.with.dates)}. Better mood followed on {dates(h.with.roseDates)}.</dd>
            <dt>With no record of it</dt><dd>{dates(h.without.dates)}. Better mood followed on {dates(h.without.roseDates)}.</dd>
            <dt>Left out</dt><dd>{h.unknown ? `${plural(h.unknown, 'low spell')} where the records don’t cover enough to tell${h.unknownSeen ? `, ${h.unknownSeen} of them with it recorded` : ''}.` : 'None.'}</dd>
            <dt>Could also explain it</dt><dd>{h.also.length ? `Also recorded in at least half of those spells: ${h.also.join(', ')}. ` : ''}Moods can also rise with time alone.</dd>
          </dl></details>}
        </div>)}
        <p className="you-quiet">{helped.length ? 'Low moods close together count as one. I don’t know whether any of these helped.' : `${plural(s.helped.spells, 'low spell')} with a later mood. I’m not sure yet what tends to follow them.`}{s.hasPlays && !s.currents.known ? ' None of the songs you played has a genre Bloom could find yet.' : ''}</p>
      </Fold>}

      {s.body.length > 0 && <Fold title="How you’ve been feeling" count={s.body.length} testid="portrait-body">
        <p className="you-quiet">These are the conditions and ratings you logged, not a diagnosis.</p>
        {s.body.map(b => <div key={b.id} className="study-card"><p>{b.name}</p><div className="you-quiet">{[b.text, ...b.with].join(' ')}</div></div>)}
      </Fold>}

      {hidden.length > 0 && <Fold title="Hidden by you" count={hidden.length} testid="portrait-hidden">
        {hidden.map(h => <div key={h.id} className="study-card"><div className="you-status">{fb[h.id] === 'no' ? 'You said this is wrong' : h.note}</div><p>{h.text}</p><div className="study-meta"><span className="study-marks"><button type="button" onClick={() => mark(h.id, fb[h.id])}>Put back</button></span></div></div>)}
      </Fold>}
    </div>
  )
}
