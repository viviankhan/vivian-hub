// src/components/StudyPortrait.jsx
// ─────────────────────────────────────────────────────────────
// The top of "The study of you": what the scientist (lib/scientist.js) makes
// of everything you have recorded. One thing first, then its theories and how
// each test is going, then you: what matters, what you have said about
// yourself, your moods and what came before better ones, your body.
//
// Your own words stay folded until you open them, because some are hard to
// meet again without asking to. Everything can be marked "Not me", and that is
// kept with the rest of the study.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { emotionMeta } from '../lib/wellness.js'
import { fmtHours } from '../lib/insights.js'

const day = (at) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const key = (k) => day(k + 'T12:00:00')

function Marks({ id, fb, mark }) {
  return <span className="study-marks">
    <button type="button" className={fb[id] === 'yes' ? 'on' : ''} aria-pressed={fb[id] === 'yes'} onClick={() => mark(id, 'yes')}>True</button>
    <button type="button" className={fb[id] === 'no' ? 'on no' : ''} aria-pressed={fb[id] === 'no'} onClick={() => mark(id, 'no')}>Not me</button>
  </span>
}

function Theory({ t, fb, mark }) {
  return (
    <div className={`study-card ${fb[t.id] === 'no' ? 'denied' : ''}`} data-testid="portrait-theory">
      <p>{t.text}</p>
      <div className="study-meta">
        <span className={`study-sure s-${(t.verdict === 'held' ? 'well-supported' : t.strength).replace(/\s+/g, '-')}`}>{t.verdict === 'held' ? 'held up' : t.verdict === 'dropped' ? 'dropped' : t.strength}</span>
        <span>from {t.nWith} days against {t.nWithout}</span>
        <Marks id={t.id} fb={fb} mark={mark} />
      </div>
      <div className="study-thin">
        {t.verdict ? <>Written down {key(t.foundOn)}, checked {key(t.checkedOn)} on the days after. {t.checkText}</>
          : <>Written down {key(t.foundOn)}. It will be checked only on days after that{t.need > 0 ? `, once there are at least ${t.need} more` : ''}.</>}
      </div>
    </div>
  )
}

export default function StudyPortrait({ s, fb, mark }) {
  const [dropped, setDropped] = useState(false)
  if (!s) return null
  const open = s.theories.filter(t => t.verdict !== 'dropped').sort((a, b) => (b.verdict === 'held') - (a.verdict === 'held') || a.p - b.p)
  const gone = s.theories.filter(t => t.verdict === 'dropped')
  const rest = s.changes.filter(c => !s.lead?.lines.includes(c.text))
  const feelings = s.mood?.feelings || []
  return (
    <div data-testid="portrait" className="study">
      <section className="study-lead" data-testid="portrait-lead">
        <h3>{s.lead ? s.lead.title : 'Nothing stands out yet'}</h3>
        {s.lead ? s.lead.lines.map((l, i) => <p key={i}>{l}</p>) : <p>There aren’t enough days on both sides of any comparison to say something about you.</p>}
        {s.lead?.sure && <span className="study-sure">{s.lead.sure}</span>}
        {s.lead?.theory && <div className="study-thin">These go together in your records. That doesn’t show one causes the other.</div>}
      </section>

      {rest.length > 0 && (
        <section className="study-sec">
          <h3>Different lately</h3>
          {rest.map(c => <div key={c.key} className="study-card"><p>{c.text}</p></div>)}
        </section>
      )}

      <section className="study-sec" data-testid="portrait-theories">
        <h3>Its theories about you</h3>
        {open.length === 0 && <p className="study-thin">None right now. {s.tried ? `It compared ${s.tried} pairs of things from your days and none was clear enough to write down.` : 'It needs at least 5 days on each side of a comparison.'}</p>}
        {open.map(t => <Theory key={t.id} t={t} fb={fb} mark={mark} />)}
        {gone.length > 0 && <>
          <button type="button" className="study-more" aria-expanded={dropped} onClick={() => setDropped(!dropped)}>{dropped ? 'Hide' : 'Show'} {gone.length} it got wrong</button>
          {dropped && gone.map(t => <Theory key={t.id} t={t} fb={fb} mark={mark} />)}
        </>}
      </section>

      {s.values.rows.length > 0 && (
        <section className="study-sec" data-testid="portrait-values">
          <h3>What you write about and what you do</h3>
          {s.values.rows.slice(0, 7).map(r => (
            <div key={r.id} className={`study-card ${fb['value:' + r.id] === 'no' ? 'denied' : ''}`}>
              <p>{r.name}</p>
              <div className="study-meta">
                <span>Wrote about it on {r.saidDays} day{r.saidDays === 1 ? '' : 's'}</span>
                <span>Logged on {r.didDays} day{r.didDays === 1 ? '' : 's'}{r.mins > 0 ? `, ${fmtHours(r.mins)}` : ''}</span>
                <Marks id={'value:' + r.id} fb={fb} mark={mark} />
              </div>
              {r.gap && fb['value:' + r.id] !== 'no' && <div className="study-thin">{r.gap}</div>}
              {r.quotes.length > 0 && <details className="study-quotes"><summary>Your words</summary>{r.quotes.map((q, i) => <blockquote key={i}>{q.text.length > 220 ? q.text.slice(0, 220) + '…' : q.text}<cite>{day(q.at)}, {q.from}</cite></blockquote>)}</details>}
            </div>
          ))}
          <p className="study-thin">Last 60 days. Bloom matches words here, so it can count something you wrote about for another reason.</p>
        </section>
      )}

      {s.said.length > 0 && (
        <section className="study-sec" data-testid="portrait-said">
          <h3>What you have said about yourself</h3>
          {s.said.map(g => (
            <details key={g.id} className="study-card study-quotes">
              <summary>{g.name} · {g.lines.length}</summary>
              {g.lines.slice(0, 12).map(l => <blockquote key={l.id}>{l.text}<cite>{day(l.at)}, {l.from}<button type="button" aria-label="Not me, take this off" onClick={() => mark(l.id, 'no')}>Not me</button></cite></blockquote>)}
            </details>
          ))}
        </section>
      )}

      {(s.mood?.count > 0 || s.helped.rows.length > 0) && (
        <section className="study-sec" data-testid="portrait-mood">
          <h3>Your moods</h3>
          {s.mood?.count > 0 && <div className="study-card"><p>{s.mood.count} moods on {s.mood.days} days, averaging {s.mood.avg} of 5.{feelings.length > 0 ? ` You tagged ${feelings.slice(0, 3).map(f => `${emotionMeta(f.id)?.name || f.name} ${f.n} time${f.n === 1 ? '' : 's'}`).join(', ')}.` : ''}</p></div>}
          {s.helped.rows.length > 0 && <>
            <div className="study-level-name">What came before a better mood</div>
            {s.helped.rows.map(h => <div key={h.name} className="study-card" data-testid="portrait-helped"><p>{h.text}</p></div>)}
          </>}
        </section>
      )}

      {s.body.length > 0 && (
        <section className="study-sec" data-testid="portrait-body">
          <h3>Your body and mind</h3>
          {s.body.map(b => <div key={b.id} className="study-card"><p>{b.name}</p><div className="study-thin">{[b.text, ...b.with].join(' ')}</div></div>)}
        </section>
      )}
    </div>
  )
}
