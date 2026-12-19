// Loaded only when the person asks to read an image. Worker, model and runtime
// are shipped alongside Bloom, so no image is sent to a provider.
import { createWorker, OEM } from 'tesseract.js'
import workerUrl from 'tesseract.js/dist/worker.min.js?url'
import coreUrl from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'
const modelRoot = import.meta.env.BASE_URL + 'assets/ocr/eng-1.0.0/'

function assetURL(path) {
  const url = new URL(path, window.location.href)
  if (url.origin !== window.location.origin) throw new Error('OCR files must be hosted with Bloom.')
  return url.href
}

// Accept only bytes or embedded raster images, never an arbitrary URL that
// the OCR worker could fetch. Callers decide whether/how to show the result.
export async function readImageText(image) {
  if (!(image instanceof Blob && /^image\//i.test(image.type)) &&
    !(typeof image === 'string' && /^data:image\/(?:png|jpe?g|webp|gif|bmp|tiff);base64,/i.test(image))) {
    throw new Error('Choose a photo to read.')
  }
  let worker, expired = false, timer
  let failWorker
  const deadline = new Promise((_, reject) => {
    failWorker = () => reject(new Error('Could not start the on-device text reader.'))
    timer = setTimeout(() => {
      expired = true
      reject(new Error('Reading the image took too long. Try a clearer or smaller photo.'))
    }, 45000)
  })
  const run = async () => {
    worker = await createWorker('eng', OEM.LSTM_ONLY, {
      corePath: assetURL(coreUrl), workerPath: assetURL(workerUrl),
      langPath: assetURL(modelRoot), workerBlobURL: false, cacheMethod: 'none',
      errorHandler: failWorker,
    })
    if (expired) { await worker.terminate(); return }
    const { data } = await worker.recognize(image)
    const text = data.text.trim()
    if (!text || data.confidence < 40) throw new Error('No clear text found. Try a closer crop or type the details.')
    return text
  }
  try {
    return await Promise.race([run(), deadline])
  } finally {
    clearTimeout(timer)
    if (worker) await worker.terminate()
  }
}
