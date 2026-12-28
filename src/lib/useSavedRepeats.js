import { useEffect, useMemo, useRef, useState } from 'react'
import { currentStorageUser, confirmedRepeatChecks, getSavedRepeats, insertSavedRepeat, restoreSavedRepeat, suppressSavedRepeat, updateSavedRepeat } from './storage.js'
import { repeatSaveReview, savedMatch, taskName, templateFromRepeat } from './savedTasks.js'
import { missing } from './coverage.js'
import { isMedSync } from './lifelog.js'

// Repeating tasks ticked off on several days get a copy in Saved tasks
// (rules: lib/savedTasks.js repeatSaveReview). Each copy is its own kv row
// keyed by the repeating task; deleting it leaves a 'dismissed' row with its
// name, so neither that repeating task nor another with the same name ever
// brings a copy back. A name already in Saved tasks gets no copy, and is
// remembered the same way.
const nameKey = s => String(s || '').trim().toLowerCase()

export default function useSavedRepeats({ loading, series, completions, exceptions, manualTemplates }) {
  const uid = currentStorageUser()
  const [state, setState] = useState({ uid:null, rows:[] })
  const generation = useRef(0)
  const rowWrite = useRef(new Map())
  const review = useMemo(() => repeatSaveReview(series.filter(t => !isMedSync(t.id)), completions, exceptions, manualTemplates),
    [series, completions, exceptions, manualTemplates])
  const candidates = review.add
  const latest = useRef({ add:[], covered:[] })
  latest.current = review
  const seriesRef = useRef(series)
  seriesRef.current = series
  const signature = JSON.stringify([candidates.map(({ task, days }) => [task.id, days]).sort(), review.covered.map(({ task }) => task.id).sort()])

  useEffect(() => {
    if (loading || !uid) return
    let alive = true
    let running = false
    let again = false
    const sync = async () => {
      if (!alive || currentStorageUser() !== uid) return
      if (running) { again = true; return }
      running = true
      const started = generation.current
      try {
        const before = await getSavedRepeats()
        if (before == null || !alive || currentStorageUser() !== uid) return
        // A single batch of independent, insert-if-absent rows. Never queue an
        // automatic write offline; re-evaluate using current history later.
        // Nor from a list of ticks or tasks that was cut off (lib/coverage.js).
        const found = missing(['completions', 'recurring_tasks']) === 'no' ? latest.current : { add:[], covered:[] }
        const existing = new Set(before.map(row => row.source))
        // Every name already copied, or deleted, once: the copy's name, the
        // name kept with a deleted one, and the repeating task's own name.
        const taken = new Set()
        for (const row of before) {
          taken.add(nameKey(row.status === 'saved' ? row.template?.text : row.name))
          taken.add(nameKey(taskName(seriesRef.current.find(t => t.id === row.source))))
        }
        taken.delete('')
        const fresh = found.add.filter(({ task }) => !existing.has(task.id))
        const proposals = fresh.filter(({ task }) => !taken.has(nameKey(taskName(task)))).slice(0, 10)
        const covered = [...found.covered.filter(({ task }) => !existing.has(task.id)),
          ...fresh.filter(({ task }) => taken.has(nameKey(taskName(task))))]
          .map(({ task }) => ({ source:task.id, name:taskName(task) }))
        const additions = (await confirmedRepeatChecks(proposals)).map(({ task }) => ({
            ...templateFromRepeat(task), id:'tpl-auto-repeat-' + task.id, automaticSavedRepeat:true,
          }))
        let confirmed = before
        if ((additions.length || covered.length) && alive && currentStorageUser() === uid) {
          try { await insertSavedRepeat(additions, covered) }
          catch (e) { console.warn('[Bloom] repeated tasks not auto-saved:', e.message) }
          confirmed = (await getSavedRepeats()) ?? before
        }
        if (alive && currentStorageUser() === uid && started === generation.current) setState({ uid, rows:confirmed })
      } catch (e) { console.warn('[Bloom] repeated tasks not refreshed:', e.message) }
      finally {
        running = false
        if (again) { again = false; void sync() }
      }
    }
    void sync()
    const onCheck = e => { if (latest.current.add.some(({ task }) => task.id === e.detail)) void sync() }
    window.addEventListener('bloom-repeat-check-saved', onCheck)
    window.addEventListener('online', sync)
    window.addEventListener('bloom-sync-flushed', sync)
    window.addEventListener('focus', sync)
    const show = () => { if (document.visibilityState === 'visible') void sync() }
    document.addEventListener('visibilitychange', show)
    return () => {
      alive = false
      window.removeEventListener('bloom-repeat-check-saved', onCheck)
      window.removeEventListener('online', sync)
      window.removeEventListener('bloom-sync-flushed', sync)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', show)
    }
  }, [uid, loading, signature])

  const rows = state.uid === uid ? state.rows : []
  // One per name: a name already in Saved tasks (or in an earlier copy) shows once.
  const shownNames = new Set()
  const generated = rows.flatMap(r => r.status === 'saved' ? [r.template] : [])
    .filter(t => {
      if (!t || savedMatch(manualTemplates, t) || shownNames.has(nameKey(t.text))) return false
      shownNames.add(nameKey(t.text))
      return true
    })
  const byId = id => generated.find(t => t.id === id)
  const change = async (id, changes) => {
    const template = byId(id)
    if (!template) return false
    ++generation.current
    const revision = (rowWrite.current.get(id) || 0) + 1
    rowWrite.current.set(id, revision)
    let result
    if (changes == null) result = await suppressSavedRepeat(template.sourceRecurringId, template.text)
    else result = await updateSavedRepeat(template.sourceRecurringId, { ...template, ...changes,
      id: template.id, sourceRecurringId:template.sourceRecurringId, automaticSavedRepeat:true })
    ++generation.current
    if (currentStorageUser() === uid && revision === rowWrite.current.get(id) && result) {
      setState(v => ({ uid, rows: (v.uid === uid ? v.rows : []).map(r => r.source === result.source ? result : r) }))
    }
    return !!result
  }
  // Undo of a removal: the copy comes back as it was.
  const putBack = async (template) => {
    const id = template.id
    ++generation.current
    const revision = (rowWrite.current.get(id) || 0) + 1
    rowWrite.current.set(id, revision)
    const result = await restoreSavedRepeat(template.sourceRecurringId, template)
    ++generation.current
    if (currentStorageUser() === uid && revision === rowWrite.current.get(id) && result) {
      setState(v => {
        const rows = v.uid === uid ? v.rows : []
        return { uid, rows: rows.some(r => r.source === result.source) ? rows.map(r => r.source === result.source ? result : r) : [...rows, result] }
      })
    }
    return !!result
  }
  return { generated, change, putBack }
}
