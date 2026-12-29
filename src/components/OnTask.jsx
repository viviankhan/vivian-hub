// src/components/OnTask.jsx
// What's on a task or one of its steps, and dragging it there.
//   OnTask     the rows under a task or a step. A tap opens it. Food is its picture and
//              its name, as it was; clothes are the photo and each piece as drawn, with no
//              words, as the task says what they were for.
//   DragMark   a button you can also press, hold and drag onto a task, a step, or a
//              step inside one (lib/holdDrag.js, as a task's own pill is dragged). It's
//              every food and photo on the line, and each of those rows.
// Where it can go is read off the page: [data-task-row] is a task, [data-step] a step
// in it. Held over a folded list of steps or a folded block ([data-unfold]), it opens.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useHoldDrag } from '../lib/holdDrag.js'
import { spotOf } from '../lib/putOn.js'
import { photoIcon } from '../lib/photoFace.js'
import { Icon } from './IconPicker.jsx'
import { PhotoFace } from './PhotoFace.jsx'
import { Garment } from './Clothes.jsx'
import { foodGlyph, foodLook } from '../lib/glyphs.jsx'
import './onTask.css'

// A meal from the food log, as one of these.
export const foodItem = (f) => ({ id: f.id, kind: 'food', at: f.eatenAt, name: f.food, icon: f.icon || '', pic: f.face || '', on: f.on, food: f })

const GUTTER = 52   // the line itself, left of the tasks: letting go there puts it nowhere
function under(x, y) {
  const els = document.elementsFromPoint(x, y)
  for (const el of els) {
    const row = el.closest('[data-task-row]')
    if (!row) continue
    if (x - row.getBoundingClientRect().left < GUTTER) return { fold: null, el: null }
    const step = els.map(e => e.closest('[data-step]')).find(s => s && row.contains(s)), on = step && row.contains(step) ? step : row
    return { el: on, on: spotOf(row.dataset.taskRow, on === step ? step.dataset.step : ''), name: on.dataset.name || '', fold: row.querySelector('[data-unfold]') }
  }
  return { el: null, fold: els.map(e => e.closest('[data-folds]')?.querySelector('[data-unfold]')).find(Boolean) || null }
}

// item: { id, kind: 'food' | 'look' | 'photo', on }. onPut(item, on, name): on '' takes it off.
// chip: it's under a task already, so letting go of it away from every task takes it off.
export function DragMark({ item, onPut, onTap, chip = false, children, ...rest }) {
  const ref = useRef(null), over = useRef(null), fold = useRef(null), last = useRef(null), dragged = useRef(false), [at, setAt] = useState(null)
  const mark = (el) => { if (over.current === el) return; over.current?.removeAttribute('data-drop-over'); el?.setAttribute('data-drop-over', ''); over.current = el }
  const unfold = (el) => { if (fold.current?.el === el) return; clearTimeout(fold.current?.t); fold.current = el ? { el, t: setTimeout(() => el.click(), 600) } : null }
  useEffect(() => () => { mark(null); unfold(null) }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  useHoldDrag(ref, {
    enabled: !!onPut,
    onMove: ({ x, y }) => { dragged.current = true; const t = last.current = under(x, y); mark(t.el); unfold(t.fold); setAt({ x, y }) },
    onDrop: (end) => {
      const t = end ? last.current || under(end.x, end.y) : null   // the one lit up, even if the page moved since
      last.current = null
      mark(null); unfold(null); setAt(null)
      setTimeout(() => { dragged.current = false }, 300)   // the click that comes with letting go isn't a tap
      if (t?.el) { if (t.on !== item.on) onPut(item, t.on, t.name) } else if (t && chip) onPut(item, '', '')
    },
  })
  return <>
    <button ref={ref} type="button" {...rest} data-dragging={at ? '' : undefined} onClick={e => { e.stopPropagation(); if (!dragged.current) onTap?.() }}>{children}</button>
    {at && createPortal(<div className="drag-pic" aria-hidden="true" style={{ left: at.x, top: at.y }}><Face item={item} size={46} /></div>, document.body)}
  </>
}

function Face({ item, size }) {
  const food = item.kind === 'food', drawn = <Icon value={item.icon || foodGlyph(item.name)} size={Math.round(size * .57)} color="currentColor" />
  return item.pic && !(food && item.icon) ? <PhotoFace value={photoIcon(item.pic)} size={size} fallback={drawn} />
    : <i className="ate-disc" style={{ ...(food ? foodLook(item.food) : {}), boxShadow: 'none', width: size, height: size }}>{drawn}</i>
}

export default function OnTask({ items, onOpen, onPut }) {
  return (items || []).map(x => <DragMark key={x.id} item={x} chip onPut={onPut} onTap={() => onOpen(x)} className="task-ate" data-testid="task-ate" data-kind={x.kind} aria-label={`${x.kind === 'food' ? x.name : x.say}. ${x.kind === 'food' ? 'Open in the food log' : 'Open'}`}>
    <Face item={x} size={x.kind === 'food' ? 28 : 38} />{x.kind === 'food' ? <span>{x.name}</span> : x.wear?.length ? x.wear.slice(0, 5).map(p => <Garment key={p.id} id={p.kind} piece={p.color ? p : null} size={30} />) : x.note && <span>{x.note}</span>}</DragMark>)
}
