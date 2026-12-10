// DUET's five screens: Home, Talk, Projects, Activity, More.
import React, { useMemo, useState } from 'react'
import * as api from './api.js'
import { Chip, Section, Empty, List, ago, when, health, label } from './ui.jsx'

const EXECS = ['claude-exec', 'chatgpt-exec', 'gemini']

// ---------- Home ----------
export function Home({ data, since, act, go }) {
  const { control, agents, projects, assignments, decisions, briefings, events } = data
  const fresh = events.filter(e => since && new Date(e.created_at) > new Date(since) && e.actor !== 'vivian')
  const pending = decisions.filter(d => d.status === 'pending')
  const count = (rows, s) => rows.filter(r => r.status === s).length
  return (
    <>
      {control?.paused && (
        <div className="banner banner-paused">
          DUET is paused{control.pause_reason ? `: ${control.pause_reason}` : ''}. Messages between the executives are held until you resume.
          <button onClick={() => act(() => api.setPaused(false))}>Resume</button>
        </div>
      )}

      <Section title="Since your last visit">
        {!since ? <Empty>This is your first visit.</Empty>
          : !fresh.length ? <Empty>Nothing new since {when(since)}.</Empty>
          : <ul className="events">{fresh.slice(0, 6).map(e => <Event key={e.id} e={e} />)}
              {fresh.length > 6 && <li className="more" onClick={() => go('activity')}>{fresh.length - 6} more in Activity</li>}</ul>}
      </Section>

      <Section title={`Waiting on you (${pending.length})`}>
        {!pending.length ? <Empty>No decisions waiting.</Empty> : pending.map(d => <Decision key={d.id} d={d} act={act} />)}
      </Section>

      <Section title="Executives">
        <div className="cards">
          {EXECS.map(id => {
            const a = agents.find(x => x.id === id)
            const h = health(a)
            return (
              <div key={id} className="card">
                <div className="card-title">{api.who(id)}</div>
                <Chip value={h.state} />
                <div className="muted small">{h.text}</div>
                {a?.last_summary && <div className="small">{a.last_summary}</div>}
              </div>
            )
          })}
        </div>
      </Section>

      <Section title="Latest briefing">
        {briefings[0]
          ? <div className="briefing"><div className="muted small">{api.who(briefings[0].author)} · {when(briefings[0].created_at)}</div><p className="pre">{briefings[0].body}</p></div>
          : <Empty>No briefing yet. The first one comes from an executive's first check-in.</Empty>}
      </Section>

      <Section title="At a glance">
        <table className="glance">
          <thead><tr><th></th>{api.STATUSES.map(s => <th key={s}><Chip value={s} /></th>)}</tr></thead>
          <tbody>
            <tr><td>Projects</td>{api.STATUSES.map(s => <td key={s}>{count(projects, s)}</td>)}</tr>
            <tr><td>Assignments</td>{api.STATUSES.map(s => <td key={s}>{count(assignments, s)}</td>)}</tr>
          </tbody>
        </table>
      </Section>
    </>
  )
}

function Decision({ d, act }) {
  const [answer, setAnswer] = useState('')
  const opts = Array.isArray(d.options) ? d.options : []
  return (
    <div className="decision">
      <div className="card-title">{d.question}</div>
      {d.project_id && <div className="muted small">Project: {d.project_id} · asked by {api.who(d.asked_by)}</div>}
      {d.context && <p className="pre small">{d.context}</p>}
      {d.claude_view && <p className="small"><b>Claude:</b> {d.claude_view}</p>}
      {d.chatgpt_view && <p className="small"><b>ChatGPT:</b> {d.chatgpt_view}</p>}
      <div className="row wrap">
        {opts.map((o, i) => {
          const text = typeof o === 'string' ? o : o.label
          return <button key={i} onClick={() => act(() => api.answerDecision(d.id, 'answered', text))}>{text}</button>
        })}
        <button className="primary" onClick={() => act(() => api.answerDecision(d.id, 'approved', answer))}>Approve</button>
        <button onClick={() => act(() => api.answerDecision(d.id, 'declined', answer))}>Decline</button>
      </div>
      <div className="row">
        <input value={answer} onChange={e => setAnswer(e.target.value)} placeholder="Add a note or your own answer" />
        <button disabled={!answer.trim()} onClick={() => act(() => api.answerDecision(d.id, 'answered', answer))}>Send</button>
      </div>
    </div>
  )
}

function Event({ e }) {
  return (
    <li>
      <span className="muted small">{when(e.created_at)}</span> <b>{api.who(e.actor)}</b> {e.summary}
      {e.url && <> · <a href={e.url} target="_blank" rel="noreferrer">open</a></>}
    </li>
  )
}

// ---------- Talk ----------
export function Talk({ data, act }) {
  const { messages, projects, control } = data
  const [to, setTo] = useState('all')
  const [project, setProject] = useState('')
  const [body, setBody] = useState('')
  const [priority, setPriority] = useState('normal')
  const [filter, setFilter] = useState('everything')
  const shown = messages.filter(m => filter === 'everything' || m.sender === filter || m.recipient === filter
    || (filter === 'vivian' && m.recipient === 'all'))
  const send = () => act(async () => { await api.sendMessage({ to, project, body: body.trim(), priority }); setBody('') })
  return (
    <>
      <Section title="Conversation" right={
        <select value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="everything">Everything</option>
          <option value="vivian">With me</option>
          <option value="claude-exec">Executive Claude</option>
          <option value="chatgpt-exec">Executive ChatGPT</option>
        </select>}>
        {!shown.length ? <Empty>No messages yet.</Empty> : (
          <div className="thread">
            {shown.slice(-120).map(m => (
              <div key={m.id} className={`msg ${m.sender === 'vivian' ? 'mine' : ''}`}>
                <div className="msg-head">
                  <b>{api.who(m.sender)}</b> → {api.who(m.recipient)}
                  {m.project_id && <span className="muted"> · {m.project_id}</span>}
                </div>
                {m.subject && <div className="msg-subject">{m.subject}</div>}
                <div className="pre">{m.body}</div>
                <div className="msg-foot">
                  <span className="muted small">{when(m.created_at)}{m.channel === 'mailbox' ? ' · via Drive mailbox' : ''}</span>
                  <Chip value={m.status} kind="msg" />
                  {m.priority !== 'normal' && <Chip value={m.priority} kind="prio" />}
                </div>
                {m.status === 'held' && <div className="small warn">{(m.notes || '').trim()}</div>}
              </div>
            ))}
          </div>
        )}
      </Section>
      <Section title="Send a message">
        {control?.paused && <p className="small warn">DUET is paused. Your messages still go through; theirs to each other are held.</p>}
        <div className="row">
          <select value={to} onChange={e => setTo(e.target.value)}>
            <option value="all">Both executives</option>
            <option value="claude-exec">Executive Claude</option>
            <option value="chatgpt-exec">Executive ChatGPT</option>
          </select>
          <select value={project} onChange={e => setProject(e.target.value)}>
            <option value="">No project</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select value={priority} onChange={e => setPriority(e.target.value)}>
            {['low', 'normal', 'high', 'urgent'].map(p => <option key={p}>{p}</option>)}
          </select>
        </div>
        <textarea rows={4} value={body} onChange={e => setBody(e.target.value)} placeholder="Instruction or question" />
        <button className="primary" disabled={!body.trim()} onClick={send}>Send</button>
        <p className="muted small">Each executive picks up new messages at its next check-in, then marks them seen and done.</p>
      </Section>
    </>
  )
}

// ---------- Projects ----------
export function Projects({ data, act, open, setOpen }) {
  const [status, setStatus] = useState('all')
  if (open) {
    const p = data.projects.find(x => x.id === open)
    if (p) return <ProjectDetail p={p} data={data} act={act} back={() => setOpen(null)} />
  }
  const list = data.projects.filter(p => status === 'all' || p.status === status)
  return (
    <Section title={`Projects (${data.projects.length})`} right={
      <select value={status} onChange={e => setStatus(e.target.value)}>
        <option value="all">All</option>
        {api.STATUSES.map(s => <option key={s} value={s}>{label(s)}</option>)}
      </select>}>
      {!list.length ? <Empty>No projects here yet.</Empty> : list.map(p => {
        const next = Array.isArray(p.next_actions) && p.next_actions[0]
        const outstanding = data.assignments.filter(a => a.project_id === p.id && a.status !== 'completed').length
        return (
          <button key={p.id} className="project-row" onClick={() => setOpen(p.id)}>
            <div className="row between"><b>{p.name}</b><Chip value={p.status} /></div>
            {p.objective && <div className="small">{p.objective}</div>}
            <div className="muted small">
              {outstanding} open assignment{outstanding === 1 ? '' : 's'} · updated {ago(p.updated_at)}
            </div>
            {next && <div className="small">Next: {typeof next === 'string' ? next : next.label}</div>}
          </button>
        )
      })}
    </Section>
  )
}

function ProjectDetail({ p, data, act, back }) {
  const assignments = data.assignments.filter(a => a.project_id === p.id)
  const items = data.items.filter(i => i.project_id === p.id)
  const events = data.events.filter(e => e.project_id === p.id)
  const messages = data.messages.filter(m => m.project_id === p.id)
  const [kind, setKind] = useState('bug')
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const byKind = k => items.filter(i => i.kind === k)
  return (
    <>
      <button className="link" onClick={back}>‹ All projects</button>
      <Section title={p.name} right={
        <select value={p.status} onChange={e => act(() => api.setProjectStatus(p.id, e.target.value))}>
          {api.STATUSES.map(s => <option key={s} value={s}>{label(s)}</option>)}
        </select>}>
        {p.objective && <p>{p.objective}</p>}
        {p.current_state && <p className="small"><b>Where it stands:</b> {p.current_state}</p>}
        <div className="muted small">Manager: {api.who(p.chatgpt_manager)} · Engineer: {api.who(p.claude_engineer)}</div>
        {p.status === 'unverified' && <p className="small warn">Not yet checked against its sources. {p.evidence || ''}</p>}
        {p.verified_at && <div className="muted small">Checked {when(p.verified_at)}{p.evidence ? ` · ${p.evidence}` : ''}</div>}
      </Section>
      <Section title="Next actions"><List items={p.next_actions} /></Section>
      <Section title="Assignments">
        {!assignments.length ? <Empty>No assignments yet.</Empty> : assignments.map(a => (
          <div key={a.id} className="item">
            <div className="row between"><b>{a.title}</b><Chip value={a.status} /></div>
            <div className="muted small">{a.id} · {api.who(a.assigned_by)} → {api.who(a.assignee)} · {ago(a.updated_at)}</div>
            {a.detail && <div className="small pre">{a.detail}</div>}
            {a.evidence && <div className="small">Evidence: {a.evidence}</div>}
          </div>
        ))}
      </Section>
      <Section title="Outstanding"><List items={p.outstanding} /></Section>
      <Section title="Done"><List items={p.completed} /></Section>
      <Section title="Problems"><List items={p.problems} /></Section>
      <Section title="Decisions"><List items={p.decisions} /></Section>
      <Section title="Deliverables, links and bugs">
        {['deliverable', 'link', 'bug', 'media_asset'].map(k => byKind(k).length > 0 && (
          <div key={k}><h3>{label(k)}s</h3>{byKind(k).map(i => <ItemRow key={i.id} i={i} act={act} />)}</div>
        ))}
        {!items.length && <Empty>None yet.</Empty>}
        <div className="row">
          <select value={kind} onChange={e => setKind(e.target.value)}>
            <option value="bug">Bug</option><option value="link">Link</option><option value="deliverable">Deliverable</option>
          </select>
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Title" />
        </div>
        <input value={url} onChange={e => setUrl(e.target.value)} placeholder="Link (optional)" />
        <button disabled={!title.trim()} onClick={() => act(async () => {
          await api.addItem({ project_id: p.id, kind, title: title.trim(), url: url.trim() || null }); setTitle(''); setUrl('')
        })}>Add</button>
      </Section>
      <Section title="Sources"><List items={(p.sources || []).map(s => s.url ? `${s.label || s.kind}: ${s.url}` : (s.label || s))} /></Section>
      <Section title="Messages about this project">
        {!messages.length ? <Empty>None yet.</Empty> : messages.slice(-10).map(m => (
          <div key={m.id} className="small item"><b>{api.who(m.sender)}</b> → {api.who(m.recipient)}: {m.subject || m.body.slice(0, 140)} <Chip value={m.status} kind="msg" /></div>
        ))}
      </Section>
      <Section title="History">
        {!events.length ? <Empty>Nothing recorded yet.</Empty> : <ul className="events">{events.slice(0, 30).map(e => <Event key={e.id} e={e} />)}</ul>}
      </Section>
    </>
  )
}

function ItemRow({ i, act }) {
  return (
    <div className="item">
      <div className="row between">
        <span>{i.url ? <a href={i.url} target="_blank" rel="noreferrer">{i.title}</a> : i.title}</span>
        <Chip value={i.status} kind="item" />
      </div>
      {i.detail && <div className="small pre">{i.detail}</div>}
      <div className="muted small">{api.who(i.created_by)} · {when(i.created_at)}
        {i.status === 'open' && <> · <button className="link" onClick={() => act(() => api.setItemStatus(i.id, 'closed'))}>Close</button></>}
      </div>
    </div>
  )
}

// ---------- Activity ----------
export function Activity({ data }) {
  const [tab, setTab] = useState('events')
  return (
    <>
      <div className="tabs">
        {[['events', 'Everything'], ['checkins', 'Check-ins'], ['agents', 'Agents']].map(([k, t]) =>
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}
      </div>
      {tab === 'events' && (
        <Section title="Recent activity">
          {!data.events.length ? <Empty>Nothing yet.</Empty> : <ul className="events">{data.events.map(e => <Event key={e.id} e={e} />)}</ul>}
        </Section>
      )}
      {tab === 'checkins' && (
        <Section title="Check-ins">
          {!data.checkins.length ? <Empty>No check-ins recorded yet.</Empty> : data.checkins.map(c => (
            <div key={c.id} className="item">
              <div className="row between"><b>{api.who(c.agent_id)}</b><Chip value={c.ok ? 'completed' : 'blocked'} /></div>
              <div className="muted small">{when(c.finished_at)}{c.source ? ` · ${c.source}` : ''}</div>
              {c.summary && <div className="small pre">{c.summary}</div>}
            </div>
          ))}
        </Section>
      )}
      {tab === 'agents' && (
        <Section title="Agents">
          {data.agents.map(a => {
            const h = health(a)
            return (
              <div key={a.id} className="item">
                <div className="row between"><b>{api.who(a.id)}</b><Chip value={h.state} /></div>
                <div className="small">{a.role}</div>
                <div className="muted small">{h.text} · setup: {label(a.setup_state)}
                  {a.expected_every_minutes ? ` · expected every ${Math.round(a.expected_every_minutes / 60)} h` : ''}</div>
                {a.notes && <div className="muted small">{a.notes}</div>}
              </div>
            )
          })}
        </Section>
      )}
    </>
  )
}

// ---------- More ----------
export function More({ data, act, signOut }) {
  const { control, items, projects } = data
  const [reason, setReason] = useState('')
  const [prompt, setPrompt] = useState('')
  const [mediaProject, setMediaProject] = useState('')
  const media = items.filter(i => i.kind === 'media_request' || i.kind === 'media_asset')
  const bugs = items.filter(i => i.kind === 'bug')
  const download = () => act(async () => {
    const blob = await api.exportAll()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `duet-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
  })
  return (
    <>
      <Section title="Pause everything">
        {control?.paused ? (
          <>
            <p>DUET has been paused since {when(control.paused_at)}.</p>
            <button className="primary" onClick={() => act(() => api.setPaused(false))}>Resume</button>
          </>
        ) : (
          <>
            <p className="small">Pausing holds every message the executives send each other. Messages to you still arrive. Each executive reads the pause at the start of its check-in and stops there.</p>
            <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason (optional)" />
            <button className="danger" onClick={() => act(() => api.setPaused(true, reason.trim()))}>Pause DUET</button>
          </>
        )}
      </Section>

      <Section title={`Media (${media.length})`}>
        <p className="small muted">Gemini has no automatic connection. Requests wait here; you run them in Gemini and add the result.</p>
        {media.map(i => <ItemRow key={i.id} i={i} act={act} />)}
        <textarea rows={2} value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="What image or video should Gemini make?" />
        <select value={mediaProject} onChange={e => setMediaProject(e.target.value)}>
          <option value="">No project</option>
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button disabled={!prompt.trim()} onClick={() => act(async () => {
          await api.addItem({ kind: 'media_request', title: prompt.trim().slice(0, 80), detail: prompt.trim(), project_id: mediaProject || null })
          setPrompt('')
        })}>Add request</button>
      </Section>

      <Section title={`Bugs (${bugs.filter(b => b.status === 'open').length} open)`}>
        {!bugs.length ? <Empty>No bugs recorded.</Empty> : bugs.map(i => <ItemRow key={i.id} i={i} act={act} />)}
      </Section>

      <Section title="Backup">
        <p className="small">Download everything DUET holds as one file.</p>
        <button onClick={download}>Download backup</button>
      </Section>

      <Section title="Add to your home screen">
        <ol className="small">
          <li>Open this page in Safari on your iPhone.</li>
          <li>Tap the Share button, then Add to Home Screen.</li>
          <li>Tap Add. DUET opens from its own icon after that.</li>
        </ol>
        <p className="small muted">On Android, open it in Chrome and choose Install app from the menu.</p>
      </Section>

      <Section title="This device">
        <div className="muted small">Build {typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev'} · data loaded {when(data.loadedAt)}</div>
        <button onClick={signOut}>Sign out</button>
      </Section>
    </>
  )
}
