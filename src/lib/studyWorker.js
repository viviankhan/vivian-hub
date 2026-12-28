// Runs the scientist's study off the main thread (study.worker.js), so a long look
// through the records never freezes the screen. If the worker can't start, or the
// input or answer can't be copied to it, study() runs here instead, after the page
// has drawn. Used by StudyView.jsx; the same answer either way.
import { study } from './scientist.js'

let worker = null, seq = 0
const waiting = new Map()
const fail = (err) => { for (const w of waiting.values()) w.reject(err); waiting.clear(); try { worker?.terminate() } catch {} worker = null }
const start = () => {
  if (worker) return worker
  worker = new Worker(new URL('./study.worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = (e) => { const { id, ok, out, error } = e.data || {}; const w = waiting.get(id); if (!w) return; waiting.delete(id); ok ? w.resolve(out) : w.reject(new Error(error || 'study failed')) }
  worker.onerror = (e) => fail((e && e.error) || new Error((e && e.message) || 'worker failed'))
  worker.onmessageerror = () => fail(new Error('worker message failed'))
  return worker
}
// The same study here, once the screen has had a frame to draw.
const here = (input, opts) => new Promise((resolve, reject) => setTimeout(() => { try { resolve(study(input, opts)) } catch (e) { reject(e) } }, 0))

export function studyOffThread(input, opts) {
  if (typeof Worker === 'undefined') return here(input, opts)
  return new Promise((resolve, reject) => {
    const id = ++seq
    waiting.set(id, { resolve, reject })
    try { start().postMessage({ id, input, opts }) } catch (e) { waiting.delete(id); reject(e) }
  }).catch(() => here(input, opts))
}
