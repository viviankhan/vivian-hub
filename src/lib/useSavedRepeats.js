import { useEffect, useMemo, useRef, useState } from 'react'
import { currentStorageUser, confirmedRepeatChecks, getSavedRepeats, insertSavedRepeat, suppressSavedRepeat, updateSavedRepeat } from './storage.js'
import { repeatSaveSuggestions, savedMatch, templateFromRepeat } from './savedTasks.js'
import { isMedSync } from './lifelog.js'

export default function useSavedRepeats({ loading, series, completions, exceptions, manualTemplates }) {
  const uid = currentStorageUser()
  const [state, setState] = useState({ uid:null, rows:[] })
  const generation = useRef(0)
  const rowWrite = useRef(new Map())
  const candidates = useMemo(() => repeatSaveSuggestions(series.filter(t => !isMedSync(t.id)), completions, exceptions, manualTemplates),
    [series, completions, exceptions, manualTemplates])
  const latest = useRef([])
  latest.current = candidates
  const signature = JSON.stringify(candidates.map(({ task, days }) => [task.id, days]).sort())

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
        const existing = new Set(before.map(row => row.source))
        const proposals = latest.current.filter(({ task }) => !existing.has(task.id)).slice(0, 10)
        const additions = (await confirmedRepeatChecks(proposals)).map(({ task }) => ({
            ...templateFromRepeat(task), id:'tpl-auto-repeat-' + task.id, automaticSavedRepeat:true,
          }))
        let confirmed = before
        if (additions.length && alive && currentStorageUser() === uid) {
          try { await insertSavedRepeat(additions) }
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
    const onCheck = e => { if (latest.current.some(({ task }) => task.id === e.detail)) void sync() }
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
  const generated = rows.flatMap(r => r.status === 'saved' ? [r.template] : [])
    .filter(t => t && !savedMatch(manualTemplates, t))
  const byId = id => generated.find(t => t.id === id)
  const change = async (id, changes) => {
    const template = byId(id)
    if (!template) return false
    ++generation.current
    const revision = (rowWrite.current.get(id) || 0) + 1
    rowWrite.current.set(id, revision)
    let result
    if (changes == null) result = await suppressSavedRepeat(template.sourceRecurringId)
    else result = await updateSavedRepeat(template.sourceRecurringId, { ...template, ...changes,
      id: template.id, sourceRecurringId:template.sourceRecurringId, automaticSavedRepeat:true })
    ++generation.current
    if (currentStorageUser() === uid && revision === rowWrite.current.get(id) && result) {
      setState(v => ({ uid, rows: (v.uid === uid ? v.rows : []).map(r => r.source === result.source ? result : r) }))
    }
    return !!result
  }
  return { generated, change }
}
