// The scientist's study, run in a Web Worker so Insights never makes the rest of
// Bloom stutter. It gets the same input study() takes and posts the answer back.
import { study } from './scientist.js'
self.onmessage = (e) => {
  const { id, input, opts } = e.data || {}
  try { self.postMessage({ id, ok: true, out: study(input, opts) }) } catch (err) { self.postMessage({ id, ok: false, error: String((err && err.message) || err) }) }
}
