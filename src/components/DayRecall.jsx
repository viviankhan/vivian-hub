import { useEffect, useRef, useState } from 'react'
import { dbGet, dbMergeSet } from '../lib/storage.js'
import { ENERGY, MOODS } from '../lib/wellness.js'
import { fmt12 } from '../lib/importedTasks.js'
import { makeDayReflection, recallCues } from '../lib/dayRecall.js'
import './DayRecall.css'
import { HoldRow } from './PickerRemove.jsx'

const fresh = () => ({ note: '', mood: null, health: null, approximateTime: '' })
const HEALTH = ['Very poor', 'Poor', 'Fair', 'Good', 'Very good']
const list = (v) => Array.isArray(v) ? v : []
const clock = (at) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const makeId = () => 'rcl-' + (globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2))

function ChoiceRow({ title, options, value, onChange }) {
  return <fieldset className="recall-choice">
    <legend>{title} <span>optional</span></legend>
    <div>
      {options.map(({ label, v }) =>
        <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v === value ? null : v)}>{label}</button>
      )}
    </div>
  </fieldset>
}

// Intentionally separate from timed wellness series. An untimed reflection
// can't skew those charts or trigger a medical, mood or productivity prompt.
export default function DayRecall({ date, sessions, plays, stops, log }) {
  const [open, setOpen] = useState(false)
  const [more, setMore] = useState(false)
  const [rows, setRows] = useState(null)
  const [draft, setDraft] = useState(fresh)
  const [showTime, setShowTime] = useState(false)
  const [status, setStatus] = useState('')
  const [saving, setSaving] = useState(false)
  const [removeId, setRemoveId] = useState('')
  const pending = useRef(false)
  const attempt = useRef(null)
  const statusLink = useRef(null)
  const id = 'day-recall-' + date
  const key = 'wellness_day_recall_' + date
  useEffect(() => {
    if (!open) return
    let stopped = false
    dbGet(key).then(v => { if (!stopped && !pending.current) setRows(list(v)) }, () => {
      if (!stopped) { setRows([]); setStatus('Couldn’t load your saved notes.') }
    })
    return () => { stopped = true }
  }, [open, key])

  const cueRows = open ? recallCues(date, { sessions, plays, stops, log }) : []
  const set = (field, value) => setDraft(d => ({ ...d, [field]: value }))
  const save = async (event) => {
    event.preventDefault()
    if (pending.current || !rows) return
    const entry = makeDayReflection(date, draft, { id: attempt.current || makeId() })
    if (!entry) return
    attempt.current = entry.id
    pending.current = true; setSaving(true); setStatus('')
    try {
      const latest = list(await dbGet(key))
      await dbMergeSet(key, [...latest.filter(r => r.id !== entry.id), entry], latest)
      const saved = list(await dbGet(key))
      if (!saved.some(r => r.id === entry.id && r.recordedAt === entry.recordedAt)) throw Error('No save receipt')
      setRows(saved); setDraft(fresh()); setShowTime(false); attempt.current = null; setStatus('Note saved.')
      statusLink.current?.focus({ preventScroll: true })
    } catch {
      setStatus('Couldn’t confirm the save. Your draft is still here.')
    } finally { pending.current = false; setSaving(false) }
  }
  const remove = async () => {
    if (pending.current || !removeId) return
    pending.current = true; setSaving(true); setStatus('')
    try {
      const latest = list(await dbGet(key))
      if (latest.some(r => r.id === removeId)) await dbMergeSet(key, latest.filter(r => r.id !== removeId), latest)
      const saved = list(await dbGet(key))
      if (saved.some(r => r.id === removeId)) throw Error('No removal receipt')
      setRows(saved); setRemoveId(''); setStatus('Note removed.')
    } catch {
      setStatus('Couldn’t confirm the removal. Try again.')
    } finally { pending.current = false; setSaving(false) }
  }

  return <section className="day-recall">
    <button type="button" className="day-recall-toggle" aria-expanded={open} aria-controls={id}
      onClick={() => { setOpen(!open); setMore(false) }}>Look back <span>{open ? '⌃' : '⌄'}</span></button>
    {open && <div className="day-recall-body" id={id}>
      <form onSubmit={save}>
        <label className="recall-note-title" htmlFor={id+'-note'}>What do you want to remember?</label>
        <textarea id={id+'-note'} rows={2} maxLength={2400} value={draft.note} disabled={saving}
          placeholder="Jot an activity, how you felt, or what was happening in your body." onChange={e => set('note', e.target.value)} />
        <fieldset className="recall-inputs" disabled={saving}>
          <ChoiceRow title="Mood" options={MOODS} value={draft.mood} onChange={v => set('mood', v)} />
          <ChoiceRow title="Physical health" options={HEALTH.map((label, i) => ({ label, v: i+1 }))} value={draft.health} onChange={v => set('health', v)} />
          <div className="recall-actions">
            {showTime ? <label>Approximate time <input type="time" value={draft.approximateTime} onChange={e => set('approximateTime', e.target.value)} /></label>
              : <button type="button" className="recall-link" onClick={() => setShowTime(true)}>Add an approximate time</button>}
            <button type="submit" className="recall-save" disabled={!rows || (!draft.note.trim() && draft.mood == null && draft.health == null)}>Save note</button>
          </div>
        </fieldset>
        <p role="status" tabIndex="-1" ref={statusLink} className="recall-status">{status}</p>
      </form>
      <details className="recall-cues">
        <summary>Memory cues {cueRows.length > 0 && <span>{cueRows.length}</span>}</summary>
        <p>Only what Bloom already has. Gaps are unknown, and a cue doesn’t prove what you were doing.</p>
        {cueRows.length === 0 ? <p>No timestamped cues for this day.</p> : <>
          <ul>{cueRows.slice(0, more ? 40 : 6).map((r, i) =>
            <li key={i}><span>{r.source === 'Place estimate' ? 'About ' : ''}{clock(r.time)}</span>
              <div>{r.text}<small>{r.source}</small></div></li>
          )}</ul>
          {cueRows.length > 6 && <button type="button" className="recall-link" onClick={() => setMore(!more)}>{more ? 'Show fewer cues' : 'Show earlier cues'}</button>}
        </>}
      </details>
      {!!rows?.length && <div className="recall-saved">
        <strong>Saved notes for this day</strong>
        {rows.slice().reverse().map(r =>
          <HoldRow as="article" key={r.id} onHold={() => { if (!saving) setRemoveId(r.id) }}>
            <span>{r.approximateTime ? `About ${fmt12(r.approximateTime)}` : 'Time unknown'}</span>
            {(r.mood != null || r.health != null || r.energy != null) && <small>{[r.mood != null ? `Mood: ${MOODS.find(m => m.v === r.mood)?.label}` : '', r.health != null ? `Physical health: ${HEALTH[r.health-1]}` : '', r.energy != null ? `Energy: ${ENERGY.find(m => m.v === r.energy)?.label}` : ''].filter(Boolean).join(' · ')}</small>}
            {r.note && <p>{r.note}</p>}
            {removeId === r.id ? <><button type="button" className="recall-link" disabled={saving} onClick={remove}>Confirm removal</button> <button type="button" className="recall-link" onClick={() => setRemoveId('')}>Cancel</button></>
              : <button type="button" className="recall-link" disabled={saving} onClick={() => setRemoveId(r.id)}>Remove note</button>}
          </HoldRow>
        )}
      </div>}
    </div>}
  </section>
}
