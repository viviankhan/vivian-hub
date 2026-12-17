// DUET's screens. The chat is the app; Menu leads to the rest: what needs her, projects,
// activity and settings. Each is one column for a phone, with large buttons and plain text.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { replyTimes } from './schedule.js'
import { claudeWaitingLine, usageLines } from './doorbell.js'
import { makeDraft } from './draft.js'
import { recognizerFor, joinSpoken, listen, isApplePhone, voiceTurns } from './voice.js'
import { MAX_PHOTOS } from './images.js'
import { answeredBy, expectedFrom, replyState } from './replies.js'
import * as api from './api.js'
import { Chip, ago, when, health, label } from './ui.jsx'

const short = id => api.who(id).replace('Executive ', '')
const sideTalkKey = 'duet.showSideTalk'

// A stored photo in a message. Tapping it opens it full size.
function Photo({ item }) {
  const [src, setSrc] = useState(null)
  const [lost, setLost] = useState(false)
  useEffect(() => {
    let live = true
    api.photoUrl(item.path).then(u => live && setSrc(u)).catch(() => live && setLost(true))
    return () => { live = false }
  }, [item.path])
  if (lost) return <div className="bubble-photo empty">Photo couldn't load</div>
  if (!src) return <div className="bubble-photo empty">Photo</div>
  return (
    <a href={src} target="_blank" rel="noreferrer">
      <img className="bubble-photo" src={src} alt="Photo" loading="lazy"
        style={item.width && item.height ? { aspectRatio: `${item.width} / ${item.height}` } : undefined} />
    </a>
  )
}

// A long block of text shows its first part, with "Show more" to open the rest.
function Clamp({ text, limit = 360 }) {
  const [open, setOpen] = useState(false)
  if (!text) return null
  if (text.length <= limit || open) return <div className="pre">{text}</div>
  return (
    <>
      <div className="pre">{text.slice(0, limit).trimEnd()}…</div>
      <button className="link" onClick={() => setOpen(true)}>Show more</button>
    </>
  )
}

// A small heading, then its rows.
function Group({ title, children }) {
  return <section className="group">{title && <h2>{title}</h2>}{children}</section>
}

// ---------- Chat ----------
// The group chat: Vivian, Executive Claude and Executive ChatGPT in one conversation.
// Her messages go to both unless she picks one. Writing to Claude starts Claude straight away
// once the doorbell is set up; otherwise each executive answers at its next scheduled read,
// and the chat says when that is instead of implying it's live.
const IN_CHAT = m => (m.sender === 'vivian' || m.recipient === 'vivian' || m.recipient === 'all')
  && (m.subject || '').toUpperCase() !== 'CHECK-IN OK'

function dayLabel(ts) {
  const d = new Date(ts), today = new Date()
  const y = new Date(); y.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === y.toDateString()) return 'Yesterday'
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
}
const clock = ts => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const side = id => id === 'vivian' ? 'me' : id.startsWith('claude') ? 'claude' : id.startsWith('chatgpt') ? 'chatgpt' : 'other'
const TO = { all: 'both', 'claude-exec': 'Claude', 'chatgpt-exec': 'ChatGPT' }

export function Chat({ data, act, go }) {
  const { messages, control, agents, decisions } = data
  const asks = decisions.filter(d => d.status === 'pending').length
  const [to, setTo] = useState('all')
  const [picking, setPicking] = useState(false)
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  // One id per draft: a second tap, or a retry after a failure, reuses it, and the database
  // never stores the same id twice, so one draft can only ever become one message.
  const draft = useRef(null)
  if (!draft.current) draft.current = makeDraft(() => api.newMessageId('vk'))
  const list = useRef(null)
  const stick = useRef(true)
  const box = useRef(null)
  const sideTalk = localStorage.getItem(sideTalkKey) === 'yes'
  // The microphone: the phone's own speech recognition, shown only where the browser has it.
  const Recognizer = recognizerFor(typeof window === 'undefined' ? null : window)
  const [listening, setListening] = useState(false)
  const [voiceLine, setVoiceLine] = useState('')
  const stopVoice = useRef(null)
  // The listening that may still write into the box. Typing, sending or a new tap of the
  // mic clears it, so words the phone hands over late can't overwrite what she typed or
  // put a sent message back in the box.
  const voiceTurn = useRef(voiceTurns())
  // Photos waiting to go with the next message, each with a preview.
  const [pics, setPics] = useState([])
  const picker = useRef(null)
  const addPics = e => {
    const files = Array.from(e.target.files || []).filter(f => f.type.startsWith('image/') || !f.type)
    e.target.value = ''
    if (!files.length) return
    setPics(p => [...p, ...files.map(file => ({ file, preview: URL.createObjectURL(file) }))].slice(0, MAX_PHOTOS))
    setFailed(false)
    draft.current.edited()
  }
  const dropPic = i => {
    setPics(p => { URL.revokeObjectURL(p[i].preview); return p.filter((_, j) => j !== i) })
    draft.current.edited()
  }
  useEffect(() => () => stopVoice.current?.(), [])

  const shown = messages.filter(m => IN_CHAT(m) || (sideTalk && m.sender !== 'vivian')).slice(-150)
  const times = replyTimes(agents)

  // Who still owes an answer to her latest message.
  const mine = [...messages].reverse().find(m => m.sender === 'vivian')
  const waitingOn = mine ? expectedFrom(mine).filter(id => !answeredBy(mine, messages).includes(id)) : []

  // Start at the newest message, and stay there as new ones arrive or the keyboard opens,
  // unless she has scrolled up to read.
  const toBottom = () => { if (list.current) list.current.scrollTop = list.current.scrollHeight }
  useLayoutEffect(() => { if (stick.current) toBottom() }, [shown.length])
  useEffect(() => {
    if (!list.current || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => { if (stick.current) toBottom() })
    ro.observe(list.current)
    return () => ro.disconnect()
  }, [])
  const onScroll = () => {
    const el = list.current
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  const fit = el => {
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }
  const edit = e => {
    if (listening) { voiceTurn.current.clear(); stopVoice.current?.() }
    setBody(e.target.value)
    setFailed(false)
    draft.current.edited()
    fit(e.target)
  }

  // Tap once to speak, tap again to stop. Her words fill the box as she talks; she sends them
  // herself, so she can fix anything the recognizer got wrong first.
  const mic = () => {
    if (listening) { stopVoice.current?.(); return }
    const before = body
    const turn = voiceTurn.current.start()
    setVoiceLine('')
    setFailed(false)
    setListening(true)
    stopVoice.current = listen(Recognizer, {
      onText: said => {
        if (!voiceTurn.current.mayWrite(turn)) return
        setBody(joinSpoken(before, said))
        draft.current.edited()
        requestAnimationFrame(() => fit(box.current))
      },
      onEnd: (problem, code) => {
        if (!voiceTurn.current.mayEnd(turn)) return  // a newer listening is on
        voiceTurn.current.end(turn)
        setListening(false); setVoiceLine(problem); stopVoice.current = null
        if (code) api.noteVoiceProblem(code, isApplePhone(window), window.matchMedia?.('(display-mode: standalone)').matches)
      },
      continuous: !isApplePhone(window),
    })
  }

  // The draft stays in the box until the database confirms the message, so nothing she
  // typed is lost if the phone drops the connection.
  const send = async () => {
    const text = body.trim()
    if ((!text && !pics.length) || draft.current.busy) return
    voiceTurn.current.clear()
    if (listening) stopVoice.current?.()
    setSending(true)
    setFailed(false)
    stick.current = true
    const files = pics.map(p => p.file)
    const result = await draft.current.send(text || 'photo', async id => {
      const attachments = files.length ? await api.uploadPhotos(id, files) : []
      return api.sendMessage({ id, to, body: text, attachments })
    })
    setSending(false)
    if (result === 'sent') {
      setBody('')
      pics.forEach(p => URL.revokeObjectURL(p.preview))
      setPics([])
      if (box.current) box.current.style.height = 'auto'
      act(async () => {}).catch(() => {})
    } else if (result === 'failed') setFailed(true)
  }

  const onKey = e => {
    // On a computer, Enter sends and Shift+Enter starts a new line. On a phone, the button sends.
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); send() }
  }

  // Under her own messages: Sent, then Seen once an executive has picked it up, then Answered.
  const stateOf = m => replyState(m, messages, short)

  const lines = waitingOn.map(id => {
    if (id === 'claude-exec') return claudeWaitingLine(mine, { wakes: data.wakes, control, nextTime: times.claude })
    if (!times.chatgptSetUp) return "ChatGPT's reading times aren't recorded in DUET yet."
    return times.chatgpt ? `ChatGPT reads it at ${times.chatgpt}${times.chatgptShows ? `, and its answer shows here by ${times.chatgptShows}` : ''}.` : ''
  }).filter(Boolean)

  let lastDay = ''
  return (
    <div className="chat">
      {asks > 0 && (
        <button className="chat-asks" onClick={() => go('needs')}>
          {asks === 1 ? '1 question is waiting for you' : `${asks} questions are waiting for you`} ›
        </button>
      )}
      <div className="chat-list" ref={list} onScroll={onScroll}>
        {control?.paused && <p className="chat-note">DUET is paused. Your messages still go through.</p>}
        {!shown.length && (
          <p className="chat-note">
            Messages here go to Claude and ChatGPT together.
            {times.claude ? ` Claude reads the chat next at ${times.claude}.` : ''}
          </p>
        )}
        {shown.map(m => {
          const day = dayLabel(m.created_at)
          const sep = day !== lastDay ? (lastDay = day, <div className="chat-day">{day}</div>) : null
          const s = side(m.sender)
          const between = m.sender !== 'vivian' && m.recipient !== 'vivian' && m.recipient !== 'all'
          return (
            <React.Fragment key={m.id}>
              {sep}
              <div className={`bubble-row ${s === 'me' ? 'right' : 'left'}`}>
                {s !== 'me' && <div className={`bubble-name name-${s}`}>{short(m.sender)}{between ? ` to ${short(m.recipient)}` : ''}</div>}
                {s === 'me' && m.recipient !== 'all' && <div className="bubble-name">To {TO[m.recipient] || short(m.recipient)}</div>}
                <div className={`bubble bubble-${s} ${between ? 'aside' : ''}`}>
                  {m.subject && <div className="bubble-subject">{m.subject}</div>}
                  {m.attachments?.length > 0 && (
                    <div className="bubble-photos">{m.attachments.map(a => <Photo key={a.path} item={a} />)}</div>
                  )}
                  <Clamp text={m.body} />
                  {m.status === 'held' && m.notes && <div className="small warn">{m.notes.trim()}</div>}
                </div>
                <div className="bubble-time">{clock(m.created_at)}{s === 'me' ? ` · ${stateOf(m)}` : ''}</div>
              </div>
            </React.Fragment>
          )
        })}
      </div>

      {voiceLine && <div className="chat-failed">{voiceLine}</div>}
      {failed && <div className="chat-failed">Not sent. Your message is still here; tap Send to try again.</div>}
      {!failed && lines.length > 0 && <div className="chat-waiting">{lines.map(l => <div key={l}>{l}</div>)}</div>}

      {picking && (
        <div className="to-picker">
          {Object.entries(TO).map(([v, t]) => (
            <button key={v} className={to === v ? 'on' : ''} onClick={() => { setTo(v); setPicking(false); box.current?.focus() }}>
              {v === 'all' ? 'Both' : t}
            </button>
          ))}
        </div>
      )}
      {pics.length > 0 && (
        <div className="pic-tray">
          {pics.map((p, i) => (
            <div key={p.preview} className="pic">
              <img src={p.preview} alt={`Photo ${i + 1} to send`} />
              {!sending && <button aria-label={`Remove photo ${i + 1}`} onClick={() => dropPic(i)}>×</button>}
            </div>
          ))}
        </div>
      )}
      <div className="composer">
        <input ref={picker} type="file" accept="image/*" multiple hidden onChange={addPics} />
        <button className="attach" aria-label="Add photos" disabled={sending || pics.length >= MAX_PHOTOS}
          onPointerDown={e => e.preventDefault()} onClick={() => picker.current?.click()}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        </button>
        <button className="to-pill" aria-label="Who this goes to" onClick={() => setPicking(p => !p)}>
          {to === 'all' ? 'Both' : TO[to]}
        </button>
        <textarea ref={box} rows={1} value={body} enterKeyHint="send" readOnly={sending}
          onChange={edit} onKeyDown={onKey} placeholder={listening ? 'Listening…' : `Message ${TO[to]}`} />
        {Recognizer && (
          <button className={`mic ${listening ? 'on' : ''}`} aria-label={listening ? 'Stop listening' : 'Speak a message'}
            aria-pressed={listening} disabled={sending} onPointerDown={e => e.preventDefault()} onClick={mic}>
            {listening
              ? <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /></svg>
              : <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}
          </button>
        )}
        <button className="send" aria-label="Send" disabled={(!body.trim() && !pics.length) || sending}
          onPointerDown={e => e.preventDefault()} onClick={send}>{sending ? '…' : '↑'}</button>
      </div>
    </div>
  )
}

// ---------- Menu ----------
export function Menu({ data, go }) {
  const asks = data.decisions.filter(d => d.status === 'pending').length
  const usage = usageLines(data.control)
  const rows = [
    ['usage', 'Usage', usage.length ? usage.join(' ') : 'No usage figure reported yet'],
    ['needs', 'Needs you', asks ? `${asks} waiting` : 'Nothing waiting'],
    ['projects', 'Projects', `${data.projects.length} projects`],
    ['activity', 'Activity', 'How Claude and ChatGPT are doing, and what happened'],
    ['more', 'Settings', 'Pause, images, backup, sign out'],
  ]
  return rows.map(([k, t, sub]) => (
    k === 'usage' ? (
      // Usage is something to read, not a screen to open: last reported figures, with when.
      <div key={k} className="list-row">
        <div className="grow"><div className="list-title">{t}</div>
          {usage.length ? usage.map(l => <div key={l} className="muted small">{l}</div>) : <div className="muted small">{sub}</div>}</div>
      </div>
    ) : (
    <button key={k} className="list-row" onClick={() => go(k)}>
      <div className="grow"><div className="list-title">{t}{k === 'needs' && asks ? <span className="dot inline" /> : null}</div>
        <div className="muted small one-line">{sub}</div></div>
      <span className="chev">›</span>
    </button>
    )
  ))
}

// ---------- Needs you ----------
export function Needs({ data, act }) {
  const { control, decisions } = data
  const pending = decisions.filter(d => d.status === 'pending')
  return (
    <>
      {control?.paused && (
        <div className="banner banner-paused">
          <span>DUET is paused. The executives' messages to each other wait until you resume.</span>
          <button onClick={() => act(() => api.setPaused(false))}>Resume</button>
        </div>
      )}
      {!pending.length ? <p className="muted">Nothing needs you right now.</p> : pending.map(d => <Decision key={d.id} d={d} act={act} />)}
    </>
  )
}

// ---------- Activity ----------
// How each executive is doing, the latest briefing, and what happened recently.
// Chat messages are left out here: they are already in the chat.
const NOT_ACTIVITY = ['message', 'chat_mirror']
export function Activity({ data, since }) {
  const { agents, briefings } = data
  const events = data.events.filter(e => !NOT_ACTIVITY.includes(e.kind))
  const [shownEvents, setShownEvents] = useState(8)
  const times = replyTimes(agents)
  const fresh = since ? events.filter(e => new Date(e.created_at) > new Date(since) && e.actor !== 'vivian').length : 0
  return (
    <>
      <Group title="Claude and ChatGPT">
        {['claude-exec', 'chatgpt-exec'].map(id => {
          const a = agents.find(x => x.id === id)
          const h = health(a)
          const next = id === 'claude-exec' ? times.claude : times.chatgptSetUp ? times.chatgpt : null
          return (
            <div key={id} className="line">
              <span className={`dot-state dot-${h.state}`} />
              <div className="grow">
                <div><b>{short(id)}</b></div>
                <div className="muted small">{h.text}{next ? ` · next at ${next}` : ''}</div>
              </div>
            </div>
          )
        })}
      </Group>

      {briefings[0] && (
        <Group title="Latest briefing">
          <div className="muted small">{short(briefings[0].author)} · {when(briefings[0].created_at)}</div>
          <Clamp text={briefings[0].body} limit={300} />
        </Group>
      )}

      <Group title={fresh ? `Recent (${fresh} new since your last visit)` : 'Recent'}>
        {!events.length ? <p className="muted">Nothing yet.</p> : (
          <>
            {events.slice(0, shownEvents).map(e => (
              <div key={e.id} className="line small">
                <div className="grow"><b>{short(e.actor)}</b> {e.summary}
                  {e.url && <> · <a href={e.url} target="_blank" rel="noreferrer">open</a></>}</div>
                <span className="muted nowrap">{ago(e.created_at)}</span>
              </div>
            ))}
            {events.length > shownEvents && <button className="link" onClick={() => setShownEvents(n => n + 20)}>Show more</button>}
          </>
        )}
      </Group>
    </>
  )
}

function Decision({ d, act }) {
  const [noting, setNoting] = useState(false)
  const [note, setNote] = useState('')
  const opts = Array.isArray(d.options) ? d.options : []
  const answer = (status, text) => act(() => api.answerDecision(d.id, status, text))
  return (
    <div className="decision">
      <div className="decision-q">{d.question}</div>
      <div className="muted small">From {short(d.asked_by)}{d.project_id ? ` · ${d.project_id}` : ''}</div>
      {d.context && <div className="small"><Clamp text={d.context} limit={200} /></div>}
      {d.claude_view && <div className="small"><b>Claude:</b> {d.claude_view}</div>}
      {d.chatgpt_view && <div className="small"><b>ChatGPT:</b> {d.chatgpt_view}</div>}
      <div className="stack">
        {opts.map((o, i) => {
          const text = typeof o === 'string' ? o : o.label
          return <button key={i} className="wide" onClick={() => answer('answered', text)}>{text}</button>
        })}
        {!opts.length && <button className="primary wide" onClick={() => answer('approved', note)}>Approve</button>}
        <div className="row">
          {!opts.length && <button className="grow" onClick={() => answer('declined', note)}>Decline</button>}
          <button className="grow" onClick={() => setNoting(n => !n)}>{noting ? 'Cancel' : 'Answer in words'}</button>
        </div>
        {noting && (
          <div className="row">
            <input value={note} onChange={e => setNote(e.target.value)} placeholder="Your answer" />
            <button className="primary" disabled={!note.trim()} onClick={() => answer('answered', note.trim())}>Send</button>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------- Projects ----------
const ORDER = ['blocked', 'active', 'queued', 'unverified', 'paused', 'completed']
const GROUP_NAMES = { blocked: 'Blocked', active: 'Active', queued: 'Queued', unverified: 'Not yet checked', paused: 'Paused', completed: 'Done' }

export function Projects({ data, act, open, setOpen }) {
  const [showDone, setShowDone] = useState(false)
  if (open) {
    const p = data.projects.find(x => x.id === open)
    if (p) return <ProjectDetail p={p} data={data} act={act} back={() => setOpen(null)} />
  }
  if (!data.projects.length) return <p className="muted">No projects yet.</p>
  // A project Vivian has named as top priority (sort below 0) stays at the top whatever its status.
  const top = data.projects.filter(p => p.sort < 0)
  const row = p => {
    const next = Array.isArray(p.next_actions) && p.next_actions[0]
    const sub = next ? `Next: ${typeof next === 'string' ? next : next.label}` : p.objective
    return (
      <button key={p.id} className="list-row" onClick={() => setOpen(p.id)}>
        <div className="grow">
          <div className="list-title">{p.name}</div>
          {sub && <div className="muted small one-line">{sub}</div>}
        </div>
        <span className="chev">›</span>
      </button>
    )
  }
  return (
    <>
      {top.length > 0 && <Group title="Top priority">{top.map(row)}</Group>}
      {ORDER.map(s => {
        const rows = data.projects.filter(p => p.status === s && !(p.sort < 0))
        if (!rows.length) return null
        if (s === 'completed' && !showDone) {
          return <button key={s} className="link" onClick={() => setShowDone(true)}>Show {rows.length} done</button>
        }
        return (
          <Group key={s} title={`${GROUP_NAMES[s]} (${rows.length})`}>{rows.map(row)}</Group>
        )
      })}
    </>
  )
}

function Bullets({ title, items }) {
  if (!Array.isArray(items) || !items.length) return null
  return (
    <Group title={title}>
      <ul className="plain">{items.map((x, i) => <li key={i}>{typeof x === 'string' ? x : (x.label || x.title || JSON.stringify(x))}</li>)}</ul>
    </Group>
  )
}

function ProjectDetail({ p, data, act, back }) {
  const assignments = data.assignments.filter(a => a.project_id === p.id && a.status !== 'completed')
  const items = data.items.filter(i => i.project_id === p.id && i.status !== 'closed')
  const events = data.events.filter(e => e.project_id === p.id)
  const [changing, setChanging] = useState(false)
  const [adding, setAdding] = useState(false)
  const [kind, setKind] = useState('bug')
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [history, setHistory] = useState(false)
  return (
    <>
      <button className="link back" onClick={back}>‹ Projects</button>
      <div className="detail-head">
        <h2 className="detail-title">{p.name}</h2>
        <button className="chip-button" aria-label="Change status" onClick={() => setChanging(c => !c)}><Chip value={p.status} /></button>
      </div>
      {changing && (
        <div className="stack">
          {api.STATUSES.map(s => (
            <button key={s} className={`wide ${p.status === s ? 'on' : ''}`}
              onClick={() => { setChanging(false); act(() => api.setProjectStatus(p.id, s)) }}>{GROUP_NAMES[s] || label(s)}</button>
          ))}
        </div>
      )}
      {p.objective && <p>{p.objective}</p>}
      {p.current_state && <p className="small">{p.current_state}</p>}
      {p.status === 'unverified' && <p className="small warn">Not yet checked against its sources.</p>}

      <Bullets title="Next" items={p.next_actions} />
      {assignments.length > 0 && (
        <Group title="Being worked on">
          {assignments.map(a => (
            <div key={a.id} className="line">
              <div className="grow">{a.title}<div className="muted small">{short(a.assignee)} · {label(a.status)}</div></div>
            </div>
          ))}
        </Group>
      )}
      <Bullets title="Still open" items={p.outstanding} />
      <Bullets title="Problems" items={p.problems} />
      {items.length > 0 && (
        <Group title="Bugs and links">
          {items.map(i => (
            <div key={i.id} className="line">
              <div className="grow">{i.url ? <a href={i.url} target="_blank" rel="noreferrer">{i.title}</a> : i.title}
                <div className="muted small">{label(i.kind)} · {short(i.created_by)}</div></div>
              {i.status === 'open' && <button className="small" onClick={() => act(() => api.setItemStatus(i.id, 'closed'))}>Close</button>}
            </div>
          ))}
        </Group>
      )}
      <Bullets title="Done" items={p.completed} />

      {!adding ? <button className="wide" onClick={() => setAdding(true)}>Add a bug or link</button> : (
        <Group title="Add">
          <div className="row">
            {[['bug', 'Bug'], ['link', 'Link'], ['deliverable', 'Deliverable']].map(([k, t]) =>
              <button key={k} className={`grow ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{t}</button>)}
          </div>
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="What is it?" />
          <input value={url} onChange={e => setUrl(e.target.value)} placeholder="Link (optional)" />
          <div className="row">
            <button className="grow" onClick={() => setAdding(false)}>Cancel</button>
            <button className="primary grow" disabled={!title.trim()} onClick={() => act(async () => {
              await api.addItem({ project_id: p.id, kind, title: title.trim(), url: url.trim() || null })
              setTitle(''); setUrl(''); setAdding(false)
            })}>Add</button>
          </div>
        </Group>
      )}

      {events.length > 0 && (
        !history ? <button className="link" onClick={() => setHistory(true)}>Show history ({events.length})</button> : (
          <Group title="History">
            {events.slice(0, 30).map(e => (
              <div key={e.id} className="line small"><div className="grow"><b>{short(e.actor)}</b> {e.summary}</div>
                <span className="muted nowrap">{ago(e.created_at)}</span></div>
            ))}
          </Group>
        )
      )}
    </>
  )
}

// ---------- More ----------
// What the Fast replies box says about the doorbell, from the state the server last recorded.
function fastRepliesLine(state) {
  if (state === 'ok') return 'On. Claude starts within about 2 minutes of your message.'
  if (state === 'saved') return 'Key saved. It turns on when your next message starts Claude.'
  if (state === 'bad_token') return 'The saved key was refused. Make a new one on the routine page and paste it here.'
  return 'Off. Claude reads the chat at its scheduled times until a key is saved here.'
}

export function More({ data, act, signOut }) {
  const { control, items } = data
  const [asking, setAsking] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [sideTalk, setSideTalk] = useState(localStorage.getItem(sideTalkKey) === 'yes')
  const [key, setKey] = useState('')
  const media = items.filter(i => i.kind === 'media_request' && i.status === 'open')
  const bugs = items.filter(i => i.kind === 'bug' && i.status === 'open')
  const download = () => act(async () => {
    const blob = await api.exportAll()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `duet-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
  })
  const toggleSideTalk = () => {
    const v = !sideTalk
    setSideTalk(v)
    localStorage.setItem(sideTalkKey, v ? 'yes' : 'no')
  }
  return (
    <>
      <Group>
        {control?.paused
          ? <button className="primary wide" onClick={() => act(() => api.setPaused(false))}>Resume DUET</button>
          : <button className="wide danger" onClick={() => act(() => api.setPaused(true, ''))}>Pause DUET</button>}
        <p className="muted small">{control?.paused
          ? `Paused since ${when(control.paused_at)}.`
          : "Pausing holds the executives' messages to each other. Yours still go through."}</p>
      </Group>

      <Group>
        <label className="toggle">
          <span>Show the executives' messages to each other in Chat</span>
          <input type="checkbox" checked={sideTalk} onChange={toggleSideTalk} />
        </label>
      </Group>

      <Group title="Fast replies">
        <p className="muted small">{fastRepliesLine(control?.doorbell_state)}</p>
        <input type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)}
          placeholder="Paste the routine's key here" />
        <button className="wide" disabled={key.trim().length < 20} onClick={() => act(async () => {
          await api.setDoorbellKey(key.trim())
          setKey('')
        })}>Save key</button>
      </Group>

      <Group title={media.length ? `Images and video (${media.length} waiting)` : 'Images and video'}>
        {media.map(i => <div key={i.id} className="line small"><div className="grow">{i.title}</div></div>)}
        {!asking ? <button className="wide" onClick={() => setAsking(true)}>Ask Gemini for an image or video</button> : (
          <>
            <textarea rows={3} value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="What should Gemini make?" />
            <p className="muted small">Gemini isn't connected, so this waits here until you run it in Gemini yourself.</p>
            <div className="row">
              <button className="grow" onClick={() => setAsking(false)}>Cancel</button>
              <button className="primary grow" disabled={!prompt.trim()} onClick={() => act(async () => {
                await api.addItem({ kind: 'media_request', title: prompt.trim().slice(0, 80), detail: prompt.trim() })
                setPrompt(''); setAsking(false)
              })}>Save</button>
            </div>
          </>
        )}
      </Group>

      {bugs.length > 0 && (
        <Group title={`Open bugs (${bugs.length})`}>
          {bugs.map(i => (
            <div key={i.id} className="line small">
              <div className="grow">{i.title}</div>
              <button className="small" onClick={() => act(() => api.setItemStatus(i.id, 'closed'))}>Close</button>
            </div>
          ))}
        </Group>
      )}

      <Group>
        <details className="fold">
          <summary>Add DUET to your home screen</summary>
          <ol className="small">
            <li>Open this page in Safari.</li>
            <li>Tap Share, then Add to Home Screen.</li>
            <li>Tap Add.</li>
          </ol>
        </details>
        <button className="wide" onClick={download}>Download a backup</button>
        <button className="wide" onClick={signOut}>Sign out</button>
        <p className="muted tiny">Version {typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev'}</p>
      </Group>
    </>
  )
}
