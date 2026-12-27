// Steps inside steps for the task sheet wherever it is opened from outside the
// day page (Calendar, Recurring, a thought). Today passes its own, from the copy
// it already holds; here they are read and saved directly.
import { useEffect, useState } from 'react'
import { getStepTimes, setStepTimes } from './storage.js'
import { nestedFor, addFromEditor } from './nestedSteps.js'

export function useEditorNested(source, day, on) {
  const [subs, setSubs] = useState(null)
  const id = source?.id
  useEffect(() => {
    if (!on || !id) return
    let live = true
    getStepTimes().then(v => { if (live) setSubs(v.subs) }).catch(() => {})
    return () => { live = false }
  }, [on, id])
  if (!on) return null
  return {
    steps: id && subs ? nestedFor(subs, id, day, { all: true }) : {},
    save: async (draft) => {
      const from = id || draft.id
      if (from === draft.id && !draft.parents.some(sid => (draft.draft[sid] || []).length) && !Object.keys(draft.rules || {}).length) return
      const saved = await getStepTimes()
      await setStepTimes({ ...saved, subs: addFromEditor(saved.subs, from, day, draft) }, null, saved)
    },
  }
}
