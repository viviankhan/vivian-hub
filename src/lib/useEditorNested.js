// Steps inside steps for the task sheet wherever it is opened from outside the
// day page (Calendar, Recurring, a thought). Today passes its own, from the copy
// it already holds; here they are read and saved directly.
import { useEffect, useState } from 'react'
import { getStepTimes, setStepTimes, getCompletions } from './storage.js'
import { nestedFor, addFromEditor, nestedWithLast } from './nestedSteps.js'

export function useEditorNested(source, day, on) {
  const [subs, setSubs] = useState(null)
  const id = source?.id
  useEffect(() => {
    if (!on || !id) return
    let live = true
    Promise.all([getStepTimes(), getCompletions()]).then(([v, ticks]) => { if (live) setSubs(nestedWithLast(v.subs, ticks)) }).catch(() => {})
    return () => { live = false }
  }, [on, id])
  if (!on) return null
  return {
    steps: id && subs ? nestedFor(subs, id, day, { all: true }) : {},
    save: async (draft) => {
      const from = id || draft.id
      if (from === draft.id && !draft.parents.some(sid => (draft.draft[sid] || []).length) && !Object.keys(draft.rules || {}).length && !Object.keys(draft.order || {}).length && !Object.keys(draft.texts || {}).length) return
      const saved = await getStepTimes()
      await setStepTimes({ ...saved, subs: addFromEditor(saved.subs, from, day, draft, subs || saved.subs) }, null, saved)
    },
  }
}
