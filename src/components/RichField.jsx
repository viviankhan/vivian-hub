// src/components/RichField.jsx
// A box to write in with bullets, numbers, bold, italic, underline, strike, and left, center or right.
// "- " or "1. " at the start of a line makes a list by itself; Enter carries it on, and Enter on an
// empty one ends it. `value` is { text, marks } (lib/noteText.js), never HTML.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { InlineIcon } from './IconPicker.jsx'
import { fromDom, toHtml } from '../lib/noteText.js'

const NUMBERS = <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path fill="currentColor" d="M7 13v-2h14v2zm0 6v-2h14v2zM7 7V5h14v2zM3 8V5H2V4h2v4zm-1 9v-1h3v4H2v-1h2v-.5H3v-1h1V17zm2.25-7a.75.75 0 0 1 .75.75c0 .2-.08.39-.21.52L3.12 13H5v1H2v-.92L4 11H2v-1z" /></svg>
const LOOKS = [
  ['insertUnorderedList', 'Bullets', <InlineIcon id="list" size={19} />],
  ['insertOrderedList', 'Numbers', NUMBERS],
  ['bold', 'Bold', <b>B</b>],
  ['italic', 'Italic', <i>I</i>],
  ['underline', 'Underline', <u>U</u>],
  ['strikeThrough', 'Strikethrough', <s>S</s>],
]
// Where the line sits: one button that shows it, and a tap goes on to the next.
const SIDES = [
  ['justifyLeft', 'Left', 'M3 5h18v2H3zm0 4h12v2H3zm0 4h18v2H3zm0 4h12v2H3z'],
  ['justifyCenter', 'Center', 'M3 5h18v2H3zm3 4h12v2H6zm-3 4h18v2H3zm3 4h12v2H6z'],
  ['justifyRight', 'Right', 'M3 5h18v2H3zm6 4h12v2H9zm-6 4h18v2H3zm6 4h12v2H9z'],
]
const ASKED = [...LOOKS, ...SIDES].map(([what]) => what)
const run = (what, words) => { try { return document.execCommand(what, false, words) } catch { return false } }

// The words, drawn.
export const RichText = ({ value }) => <div className="rich-words" dangerouslySetInnerHTML={{ __html: toHtml(value) }} />

export default function RichField({ value, onChange, label, placeholder = '', disabled = false, className = '', onFocus }) {
  const box = useRef(null)
  const mine = useRef(null)     // the last value that came from typing here
  const caret = useRef(null)    // where the caret was, for a tap on a button
  const [on, setOn] = useState({})
  useLayoutEffect(() => {
    if (value === mine.current) return
    mine.current = value
    box.current.innerHTML = toHtml(value)
  }, [value])
  useEffect(() => {
    const look = () => {
      const at = document.getSelection()
      if (!at?.rangeCount || !box.current?.contains(at.anchorNode)) return
      caret.current = at.getRangeAt(0).cloneRange()
      const now = {}
      for (const what of ASKED) { try { now[what] = document.queryCommandState(what) } catch { /* not known here */ } }
      setOn(was => ASKED.every(what => !!was[what] === !!now[what]) ? was : now)
    }
    document.addEventListener('selectionchange', look)
    return () => document.removeEventListener('selectionchange', look)
  }, [])
  const tell = () => { const next = fromDom(box.current); if (!next.text) next.marks = []; mine.current = next; onChange(next) }

  const press = (what) => {
    const el = box.current, at = document.getSelection()
    el.focus({ preventScroll: true })
    if (!el.contains(at.anchorNode) || at.anchorNode === el) {
      if (caret.current && el.contains(caret.current.startContainer)) { at.removeAllRanges(); at.addRange(caret.current) }
      else { at.selectAllChildren(el); at.collapseToEnd() }
    }
    run('styleWithCSS', false)
    run(what)
    setOn(now => ({ ...now, ...Object.fromEntries(ASKED.map(w => [w, !!document.queryCommandState?.(w)])) }))
    tell()
  }

  // "- " or "1. " just typed at the start of a line turns into a list.
  const makeList = () => {
    const at = document.getSelection(), node = at?.anchorNode
    if (!at?.isCollapsed || node?.nodeType !== 3 || !box.current.contains(node) || node.parentElement.closest('li')) return
    let line = node.parentElement
    while (line !== box.current && !/^(DIV|P)$/.test(line.nodeName)) line = line.parentElement
    const before = document.createRange()
    before.setStart(line, 0); before.setEnd(node, at.anchorOffset)
    const m = /^(?:([-*•])|(\d{1,3})[.)])[ \u00a0]$/.exec(before.toString())
    if (!m || before.cloneContents().querySelector?.('br, div, ul, ol')) return
    at.removeAllRanges(); at.addRange(before)
    run('delete')
    run(m[1] ? 'insertUnorderedList' : 'insertOrderedList')
    if (Number(m[2]) > 1) { const here = document.getSelection().anchorNode, ol = (here?.nodeType === 1 ? here : here?.parentElement)?.closest('ol'); if (ol) ol.start = Number(m[2]) }
  }

  const side = on.justifyCenter ? 1 : on.justifyRight ? 2 : 0
  return (
    <div className={`rich ${className}`}>
      <div className="rich-bar" role="toolbar" aria-label="Formatting">
        {LOOKS.map(([what, name, face]) => <button key={what} type="button" aria-label={name} title={name} aria-pressed={!!on[what]} disabled={disabled}
          onMouseDown={e => e.preventDefault()} onClick={() => press(what)}>{face}</button>)}
        <button type="button" aria-label={`Align: ${SIDES[side][1]}`} title={`Align: ${SIDES[side][1]}`} disabled={disabled} onMouseDown={e => e.preventDefault()} onClick={() => press(SIDES[(side + 1) % 3][0])}>
          <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path fill="currentColor" d={SIDES[side][2]} /></svg></button>
      </div>
      <div ref={box} className="rich-box rich-words" contentEditable={!disabled} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={label}
        data-hint={value.text ? undefined : placeholder} onFocus={e => { run('defaultParagraphSeparator', 'div'); onFocus?.(e) }}
        onInput={e => { if (/^insert(Text|ReplacementText|CompositionText)$/.test(e.nativeEvent.inputType || '')) makeList(); tell() }}
        onPaste={e => { e.preventDefault(); run('insertText', e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')) }} onDrop={e => e.preventDefault()} />
    </div>
  )
}
