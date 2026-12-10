// src/components/DoNow.jsx
// "Do this now": a full-screen view that shows one thing at a time, the step
// to do right now, with its own countdown, and what comes after it. It reads
// today's timed tasks and their checklists in order (see lib/doNow.js), so in
// the morning there is nothing to decide: do what's on the screen, tap Done.
//
// It changes nothing on the day's schedule. Done ticks the step (or the task)
// the same way the checklist on the day does. "Skip for now" and "Start it
// now" are kept on this device for today only (lib/doNowStore.js).
import { useState, useEffect, useRef } from 'react'
import { whatNow, stepAllot } from '../lib/doNow.js'
import { loadDoNow, saveDoNow } from '../lib/doNowStore.js'
import { fmtLeft } from '../lib/stepTimer.js'
import { deepForWhite, deeper } from '../lib/focusColor.js'

const MIN = 60000

function clock(mins) {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440
  const h = Math.floor(m / 60), mm = m % 60
  return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}
const range = (it) => it.dur ? `${clock(it.start)} – ${clock(it.start + it.dur)}` : clock(it.start)

// Minutes since midnight, with seconds as a fraction.
function minsNow(ms) {
  const d = new Date(ms)
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60
}
function dayStartMs(dateKey) {
  const [y, m, d] = String(dateKey).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1).getTime()
}

//   items: [{ key, id, title, start, dur, done, fixed, color, steps: [{ id, text, done }], along: [title] }]
//   runs:  step times on record (lib/stepTimer.js), for each step's share
//   onStepDone(item, stepId), onTaskDone(item), onRun(run), onClose()
export default function DoNow({ items, runs = [], dateKey, onStepDone, onTaskDone, onRun, onClose }) {
  const [nowMs, setNowMs] = useState(Date.now())
  const [store, setStore] = useState(() => loadDoNow(dateKey))
  const storeRef = useRef(store)
  storeRef.current = store

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    setStore(loadDoNow(dateKey))
    const on = (e) => { if (!e.detail || e.detail.date === dateKey) setStore(loadDoNow(dateKey)) }
    window.addEventListener('bloom-donow', on)
    return () => window.removeEventListener('bloom-donow', on)
  }, [dateKey])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const update = (fn) => { const next = fn(storeRef.current); storeRef.current = next; setStore(next); saveDoNow(dateKey, next) }

  const base = dayStartMs(dateKey)
  const r = whatNow(items, minsNow(nowMs), { skipped: new Set(store.skipped), early: new Set(store.early) })
  const item = r.item
  const step = r.step
  const unitKey = item ? (step ? `${item.key}/${step.id}` : item.key) : null
  const endMs = item ? base + (item.start + (item.dur || 0)) * MIN : null

  // When a new step comes up, its clock starts and it gets its share of the
  // time left in the task.
  useEffect(() => {
    if (!unitKey || storeRef.current.cur?.key === unitKey) return
    const t = Date.now()
    const allotMs = step
      ? stepAllot({ steps: (item.steps || []).filter(s => !s.done), stepId: step.id, leftMs: endMs - t, runs, task: item.id })
      : (item.dur ? Math.max(0, endMs - t) : null)
    update(v => ({ ...v, cur: { key: unitKey, startedAt: t, allotMs } }))
  }, [unitKey])

  const cur = store.cur && store.cur.key === unitKey ? store.cur : null
  const elapsed = cur ? nowMs - cur.startedAt : 0
  const leftMs = cur && Number.isFinite(cur.allotMs) ? cur.allotMs - elapsed : null
  const over = leftMs != null && leftMs < 0

  const done = () => {
    if (!item) return
    if (step) {
      if (cur && elapsed >= 5000 && onRun) onRun({ task: item.id, title: item.title, step: step.id, text: step.text, parent: null, ms: elapsed, planMs: cur.allotMs ?? null, at: Date.now() })
      onStepDone?.(item, step.id)
      // Shown as done straight away; the day's data catches up a moment later.
      update(v => ({ ...v, cur: null, skipped: [...v.skipped, unitKey] }))
    } else {
      onTaskDone?.(item)
      update(v => ({ ...v, cur: null, skipped: [...v.skipped, item.key] }))
    }
  }
  const skip = () => unitKey && update(v => ({ ...v, cur: null, skipped: [...v.skipped, unitKey] }))
  const startEarly = (it) => update(v => ({ ...v, early: [...v.early.filter(k => k !== it.key), it.key], skipped: v.skipped.filter(k => k !== it.key) }))

  const shown = item || r.upcoming
  const bg = deepForWhite(shown?.color || '#4A9EB5')
  const btn = { border: '1.5px solid rgba(255,255,255,.6)', background: 'rgba(255,255,255,.18)', color: '#fff', borderRadius: 14, padding: '12px 16px', fontSize: 15, fontWeight: 650, cursor: 'pointer' }

  return (
    <div data-testid="do-now" role="dialog" aria-label="Do this now"
      style={{ position: 'fixed', inset: 0, zIndex: 400, background: `linear-gradient(165deg, ${bg}, ${deeper(bg)})`, color: '#fff',
        display: 'flex', flexDirection: 'column', padding: 'max(18px, env(safe-area-inset-top)) 22px max(22px, env(safe-area-inset-bottom))', overflowY: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: .4, textTransform: 'uppercase', opacity: .85 }}>Do this now</div>
        <button aria-label="Close" onClick={onClose} style={{ ...btn, padding: '6px 12px', fontSize: 18, lineHeight: 1 }}>✕</button>
      </div>

      {r.mode === 'do' && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 14, maxWidth: 560, width: '100%', margin: '0 auto' }}>
          <div>
            <div data-testid="do-now-task" style={{ fontSize: 17, fontWeight: 700 }}>{item.title}</div>
            <div style={{ fontSize: 13.5, opacity: .85 }}>{range(item)}{step && r.stepCount > 1 ? ` · step ${r.stepIndex} of ${r.stepCount}` : ''}</div>
          </div>
          <div data-testid="do-now-step" style={{ fontSize: 'clamp(30px, 9vw, 46px)', fontWeight: 800, lineHeight: 1.12 }}>{step ? step.text : item.title}</div>
          {leftMs != null && (
            <div>
              <div data-testid="do-now-clock" style={{ fontSize: 'clamp(46px, 16vw, 76px)', fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{fmtLeft(leftMs)}</div>
              <div style={{ fontSize: 13.5, opacity: .85, marginTop: 4 }}>{over ? (step ? 'over this step’s time' : 'past the end time') : (step ? 'left for this step' : `left, until ${clock(item.start + item.dur)}`)}</div>
            </div>
          )}
          {item.along?.length > 0 && <div style={{ fontSize: 14, opacity: .9 }}>Along with it: {item.along.join(', ')}</div>}
          <button data-testid="do-now-done" onClick={done}
            style={{ marginTop: 6, border: 'none', background: '#fff', color: bg, borderRadius: 18, padding: '18px 16px', fontSize: 20, fontWeight: 800, cursor: 'pointer' }}>
            Done
          </button>
          <button onClick={skip} style={btn}>Skip for now</button>
          {r.then && (
            <div data-testid="do-now-then" style={{ fontSize: 15, opacity: .92, marginTop: 4 }}>
              {r.then.kind === 'step' ? `Then: ${r.then.step.text}` : `Then${r.then.item.start > minsNow(nowMs) ? ` at ${clock(r.then.item.start)}` : ''}: ${r.then.item.title}`}
            </div>
          )}
        </div>
      )}

      {r.mode === 'wait' && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 14, maxWidth: 560, width: '100%', margin: '0 auto' }}>
          <div style={{ fontSize: 15, opacity: .85 }}>Nothing is timed right now.</div>
          <div data-testid="do-now-next" style={{ fontSize: 'clamp(28px, 8vw, 40px)', fontWeight: 800, lineHeight: 1.15 }}>Next at {clock(r.upcoming.start)}: {r.upcoming.title}</div>
          <div style={{ fontSize: 15, opacity: .85 }}>Starts in {fmtLeft(base + r.upcoming.start * MIN - nowMs)}</div>
          <button onClick={() => startEarly(r.upcoming)}
            style={{ border: 'none', background: '#fff', color: bg, borderRadius: 18, padding: '16px', fontSize: 18, fontWeight: 800, cursor: 'pointer' }}>
            Start it now
          </button>
        </div>
      )}

      {r.mode === 'clear' && (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          <div data-testid="do-now-clear" style={{ fontSize: 22, fontWeight: 700 }}>Nothing else is timed for today.</div>
        </div>
      )}

      {r.missed.length > 0 && (
        <div data-testid="do-now-missed" style={{ maxWidth: 560, width: '100%', margin: '14px auto 0', fontSize: 13.5, opacity: .9 }}>
          <div style={{ marginBottom: 6 }}>Time passed, not ticked:</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {r.missed.map(it => (
              <button key={it.key} onClick={() => startEarly(it)} style={{ ...btn, padding: '6px 10px', fontSize: 13, fontWeight: 600 }}>
                {it.title} · do it now
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
