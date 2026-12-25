// src/components/StudyPortrait.jsx
// ─────────────────────────────────────────────────────────────
// What Insights → You shows from lib/scientist.js, in two parts:
//
//   PortraitLead   the one thing to read first, under the painted water
//   StudyPortrait  the last 28 days as you logged them, then folded sections:
//                  patterns and their checks, what is different lately, what
//                  you write about beside what you log, your own words, low
//                  spells, symptoms, and anything you have hidden
//
// Every pattern opens to the days behind it. Your marks sit beside a pattern:
// "Not me" moves it to Hidden, where it can be put back. No mark changes a
// count or a check. Your own words stay folded until you open them, because
// some are hard to meet again without asking to.
// ─────────────────────────────────────────────────────────────
import { emotionMeta } from '../lib/wellness.js'
import { fmtHours } from '../lib/insights.js'
import { RULES } from '../lib/scientist.js'
import { Stillwater, LastDays } from './YouLandscape.jsx'

const day = (at) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const key = (k) => day(k + 'T12:00:00')
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const pct = (v) => `${Math.round(v * 100)}%`
// "Nov 28, 30 · Dec 2, 5": the month once, then its days.
const dates = (ks) => {
  const by = new Map()
  for (const k of [...ks].sort()) { const [m, d] = key(k).split(' '); by.set(m, [...(by.get(m) || []), d]) }
  return [...by].map(([m, ds]) => `${m} ${ds.join(', ')}`).join(' · ') || 'none'
}

export function Fold({ title, count, testid, children }) {
  return <details className="you-fold" data-testid={testid}><summary><span>{title}</span>{count != null && <small>{count}</small>}</summary><div className="you-fold-in">{children}</div></details>
}

export function Marks({ id, fb, mark }) {
  return <span className="study-marks" role="group" aria-label="Your mark">
    <button type="button" className={fb[id] === 'yes' ? 'on' : ''} aria-pressed={fb[id] === 'yes'} onClick={() => mark(id, 'yes')}>Fits me</button>
    <button type="button" className={fb[id] === 'no' ? 'on no' : ''} aria-pressed={fb[id] === 'no'} onClick={() => mark(id, 'no')}>Not me</button>
  </span>
}

const status = (t) => (t.verdict === 'held' ? 'Repeated in later records' : t.verdict === 'dropped' ? 'Did not repeat in later records' : 'Being checked')

// One set of days: how many could be compared, each side, and the exceptions.
function Days({ d }) {
  const odd = [d.against.length && `first side ${dates(d.against)}`, d.againstWithout?.length && `second side ${dates(d.againstWithout)}`].filter(Boolean)
  return <>
    <dt>Days compared</dt><dd>{d.eligible} of {plural(d.total, 'day')} from {key(d.from)} to {key(d.to)}.{d.eligible < d.total ? ' The rest didn’t have both records.' : ''}</dd>
    <dt>First side, {plural(d.withDates.length, 'day')}</dt><dd>{dates(d.withDates)}</dd>
    <dt>Second side, {plural(d.withoutDates.length, 'day')}</dt><dd>{dates(d.withoutDates)}</dd>
    <dt>Days that went the other way</dt><dd>{odd.length ? `${odd.join('; ')}.`.replace(/^./, c => c.toUpperCase()) : 'None.'}</dd>
  </>
}

// The days behind a pattern: first the ones it was written from, then the
// separate ones it was checked on.
function Evidence({ t, first = null }) {
  const e = t.evidence, sided = t.cut != null, c = t.check
  return (
    <details className="you-evidence" data-testid="portrait-evidence">
      <summary>Evidence</summary>
      {first}
      <div data-testid="evidence-found">
        <h4>When it was written down, {key(t.foundOn)}</h4>
        <p>{t.text}</p>
        {e.recomputed && <p className="you-quiet">The exact days weren’t saved then. It used {plural(t.nWith, 'day')} on the first side and {t.nWithout} on the second. The days below are how your records read now, so they may not match.</p>}
        <dl><Days d={e} /></dl>
      </div>
      <div data-testid="evidence-check">
        <h4>{c ? `Later check, ${key(t.checkedOn)}` : 'Later check'}</h4>
        {c ? <>
          <p>{t.checkText}</p>
          {c.days ? <dl><Days d={c.days} /></dl> : <p className="you-quiet">It used {plural(c.nWith, 'day')} on the first side and {c.nWithout} on the second, all after {key(t.foundOn)}. Which days weren’t saved.</p>}
        </> : <p>Checked once, using only days after {key(t.foundOn)}, when there are at least {RULES.testSide} {sided ? 'on each side' : 'days with it recorded and 4 without'}. So far {t.soFar.with} and {t.soFar.without}.</p>}
      </div>
      <dl>
        <dt>Timing</dt><dd>{t.lag ? 'One day against the day after it. The dates are the day after.' : 'Both on the same day.'}</dd>
        <dt>Could also explain it</dt><dd>{e.also.length ? <>{e.also.map(a => `${a.name[0].toUpperCase()}${a.name.slice(1)}: ${pct(a.with)} of first-side days and ${pct(a.without)} of the others.`).join(' ')} Things Bloom doesn’t record could too.</> : 'Nothing else Bloom records fell mostly on one side. Things it doesn’t record could still explain it.'}</dd>
        <dt>Where it comes from</dt><dd>{e.sources.map(x => x[0].toUpperCase() + x.slice(1)).join('. ')}. The averages are Bloom’s arithmetic.</dd>
      </dl>
    </details>
  )
}

function Theory({ t, fb, mark }) {
  return (
    <div className="study-card" data-testid="portrait-theory">
      <div className="you-status">{status(t)}</div>
      <p>{t.text}</p>
      <div className="you-under"><Evidence t={t} /><Marks id={t.id} fb={fb} mark={mark} /></div>
    </div>
  )
}

export function PortraitLead({ s, ready, since, recorded, fb, mark }) {
  const lead = s?.lead, t = lead?.theory && s.theories.find(x => x.id === lead.theory), c = lead?.change
  const joined = !!(t && c)   // a change this week that a pattern is about
  const id = lead?.theory || (lead?.value ? 'value:' + lead.value : null)
  return (
    <section className="you-lead" data-testid="portrait-lead" aria-labelledby="you-lead-title">
      <Stillwater />
      <div className="you-lead-in">
        <div className="you-kicker">{plural(recorded, 'day')} of records · study began {key(since)}</div>
        <h2 id="you-lead-title">{lead ? lead.title : ready ? 'Not enough comparable days yet' : 'Reading your records…'}</h2>
        {lead ? lead.lines.slice(0, 1).map(l => <p key={l} className={t ? 'you-say long' : 'you-say'}>{l}</p>) : ready && <p>Bloom needs at least {RULES.minSide} recorded days on each side of a comparison before it writes one down.</p>}
        {lead?.theory && <p className="you-quiet">{joined ? 'A pattern about this is under Evidence. It doesn’t show a cause.' : 'This doesn’t show that one causes the other.'}</p>}
        {c && !t && <p className="you-quiet">From {plural(c.n, 'recorded day')} this week and {c.nBefore} in the 4 weeks before, {c.source}.</p>}
        {id && <div className="you-under">
          {t && <Evidence t={t} first={joined && <div className="you-status">{status(t)}</div>} />}
          <Marks id={id} fb={fb} mark={mark} />
        </div>}
      </div>
    </section>
  )
}

export default function StudyPortrait({ s, fb, mark }) {
  if (!s) return null
  const no = (id) => fb[id] === 'no'
  const shown = s.theories.filter(t => !no(t.id) && t.id !== s.lead?.theory).sort((a, b) => (b.verdict === 'held') - (a.verdict === 'held') || a.p - b.p)
  const open = shown.filter(t => t.verdict !== 'dropped'), gone = shown.filter(t => t.verdict === 'dropped')
  const rest = s.changes.filter(c => !s.lead?.lines.includes(c.text))
  const values = s.values.rows.filter(r => !no('value:' + r.id)).slice(0, 7)
  const feelings = s.mood?.feelings || [], helped = s.helped.rows
  const hidden = [
    ...s.theories.filter(t => no(t.id)).map(t => ({ id: t.id, text: t.text, note: status(t) })),
    ...s.values.rows.filter(r => no('value:' + r.id)).map(r => ({ id: 'value:' + r.id, text: r.name, note: 'Writing and logging' })),
    ...s.saidHidden.map(l => ({ id: l.id, text: l.text, note: 'Your words' })),
  ]
  return (
    <div data-testid="portrait" className="you-portrait">
      <LastDays waves={s.waves} strata={s.strata} currents={s.currents} />

      <Fold title="Patterns and their checks" count={open.length} testid="portrait-theories">
        {open.length === 0 && <p className="you-quiet">{s.lead?.theory ? 'No others right now.' : s.tried ? `Bloom compared ${s.tried} pairs of things from your days. None was clear enough to write down.` : `Not enough comparable days yet. Bloom needs at least ${RULES.minSide} on each side.`}</p>}
        {open.map(t => <Theory key={t.id} t={t} fb={fb} mark={mark} />)}
        {gone.length > 0 && <Fold title="Did not repeat in later records" count={gone.length}>{gone.map(t => <Theory key={t.id} t={t} fb={fb} mark={mark} />)}</Fold>}
        <p className="you-quiet">“Fits me” and “Not me” are your own marks. They don’t change the counts or the check.</p>
      </Fold>

      {rest.length > 0 && <Fold title="Different this week" count={rest.length} testid="portrait-changes">
        {rest.map(c => <div key={c.key} className="study-card"><p>{c.text}</p><p className="you-quiet">From {plural(c.n, 'recorded day')} this week and {c.nBefore} before, {c.source}.</p></div>)}
      </Fold>}

      {values.length > 0 && <Fold title="What you write about and what you log" count={values.length} testid="portrait-values">
        {values.map(r => (
          <div key={r.id} className="study-card">
            <p>{r.name}</p>
            <div className="you-quiet">Wrote about it on {plural(r.saidDays, 'day')}. Logged on {plural(r.didDays, 'day')}{r.mins > 0 ? `, ${fmtHours(r.mins)}` : ''}.</div>
            {r.gap && s.lead?.value !== r.id && <div className="you-quiet">{r.gap}</div>}
            {r.quotes.length > 0 && <details className="you-evidence study-quotes"><summary>Your words</summary>{r.quotes.map((q, i) => <blockquote key={i}>{q.text.length > 220 ? q.text.slice(0, 220) + '…' : q.text}<cite>{day(q.at)}, {q.from}</cite></blockquote>)}</details>}
            {s.lead?.value !== r.id && <div className="study-meta"><Marks id={'value:' + r.id} fb={fb} mark={mark} /></div>}
          </div>
        ))}
        <p className="you-quiet">Last 60 days. Bloom matches words here, so it can count something you wrote about for another reason.</p>
      </Fold>}

      {s.said.length > 0 && <Fold title="In your own words" count={s.said.reduce((n, g) => n + g.lines.length, 0)} testid="portrait-said">
        {s.said.map(g => (
          <details key={g.id} className="you-evidence study-quotes">
            <summary>{g.name} · {g.lines.length}</summary>
            {g.lines.slice(0, 12).map(l => <blockquote key={l.id}>{l.text}<cite>{day(l.at)}, {l.from}<button type="button" aria-label="Not me, hide this" onClick={() => mark(l.id, 'no')}>Not me</button></cite></blockquote>)}
          </details>
        ))}
      </Fold>}

      {(s.mood?.count > 0 || helped.length > 0) && <Fold title="Low moods and what was recorded after" count={helped.length || null} testid="portrait-mood">
        {s.mood?.count > 0 && <p>{plural(s.mood.count, 'mood')} on {plural(s.mood.days, 'day')}, averaging {s.mood.avg} of 5.{feelings.length > 0 ? ` You tagged ${feelings.slice(0, 3).map(f => `${emotionMeta(f.id)?.name || f.name} ${plural(f.n, 'time')}`).join(', ')}.` : ''}</p>}
        {helped.map(h => <div key={h.name} className="study-card" data-testid="portrait-helped">
          <p>{h.text}</p>
          {h.observed ? <details className="you-evidence"><summary>Dates</summary><p>{dates(h.observed)}</p></details> : <details className="you-evidence"><summary>Dates and what was left out</summary><dl>
            <dt>With it recorded</dt><dd>{dates(h.with.dates)}. Better mood followed on {dates(h.with.roseDates)}.</dd>
            <dt>With no record of it</dt><dd>{dates(h.without.dates)}. Better mood followed on {dates(h.without.roseDates)}.</dd>
            <dt>Left out</dt><dd>{h.unknown ? `${plural(h.unknown, 'low spell')} where the records don’t cover enough to tell${h.unknownSeen ? `, ${h.unknownSeen} of them with it recorded` : ''}.` : 'None.'}</dd>
            <dt>Could also explain it</dt><dd>{h.also.length ? `Also recorded in at least half of those spells: ${h.also.join(', ')}. ` : ''}Moods can also rise with time alone.</dd>
          </dl></details>}
        </div>)}
        <p className="you-quiet">{helped.length ? 'Low moods close together count as one spell. This doesn’t show that anything helped.' : `${plural(s.helped.spells, 'low spell')} with a later mood. Not enough comparable days yet.`}{s.hasPlays && !s.currents.known ? ' None of the songs you played has a genre Bloom could find yet.' : ''}</p>
      </Fold>}

      {s.body.length > 0 && <Fold title="Symptoms and states you logged" count={s.body.length} testid="portrait-body">
        {s.body.map(b => <div key={b.id} className="study-card"><p>{b.name}</p><div className="you-quiet">{[b.text, ...b.with].join(' ')}</div></div>)}
      </Fold>}

      {hidden.length > 0 && <Fold title="Hidden by you" count={hidden.length} testid="portrait-hidden">
        {hidden.map(h => <div key={h.id} className="study-card"><div className="you-status">{h.note}</div><p>{h.text}</p><div className="study-meta"><span className="study-marks"><button type="button" onClick={() => mark(h.id, 'no')}>Put back</button></span></div></div>)}
      </Fold>}
    </div>
  )
}
