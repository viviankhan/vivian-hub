// src/lib/docText.js
// ─────────────────────────────────────────────────────────────
// Turn a document someone hands the AI assistant — a syllabus, an event
// agenda — into something the parse-event function can send to the model.
//
//  • PDF: its text, pulled out here with pdf.js, so the file itself never leaves
//    the phone. A scanned page has no text, so that page goes as pictures of it.
//  • Word (.docx): the text is pulled out here too.
//    A .docx is a zip; word/document.xml holds the body. Tables are kept as
//    one " | "-separated line per row, so "Week 3 | Sep 15 | Quiz 1" stays
//    together.
//  • Plain text (.txt, .md): read as-is.
//
// Old binary Word files (.doc) aren't readable in the browser — the error
// says to save the file as .docx or PDF.
// ─────────────────────────────────────────────────────────────

// The most text one document contributes: a few hundred pages.
export const MAX_DOC_CHARS = 600_000
export const MAX_ASSISTANT_DOCS = 3
// The most pictures of scanned pages in one request: 100 pages, two each.
export const MAX_SCAN_PICTURES = 200
// Up to this much is read in one go. Anything longer is read in parts first.
const ONE_GO = { pictures: 20, chars: 120_000 }
const PART = { pictures: 10, chars: 40_000 }

// What the file picker offers alongside photos.
export const DOC_ACCEPT = '.pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown'

const ext = (name) => (String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || ''

export function docKind(file) {
  const e = ext(file?.name), t = String(file?.type || '')
  if (t === 'application/pdf' || e === 'pdf') return 'pdf'
  if (t === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || e === 'docx') return 'docx'
  if (t === 'application/msword' || e === 'doc') return 'doc'
  if (t === 'text/plain' || t === 'text/markdown' || e === 'txt' || e === 'md') return 'text'
  return null
}

// ── Zip (just enough to read one entry of a .docx) ─────────────
const u16 = (b, o) => b[o] | (b[o + 1] << 8)
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

// The bytes of `path` inside a zip, or null when it isn't there.
export async function zipEntry(buf, path) {
  const b = new Uint8Array(buf)
  // End-of-central-directory record: within the last 64 KB + 22 bytes.
  let eocd = -1
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (u32(b, i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('not a zip')
  const count = u16(b, eocd + 10)
  let p = u32(b, eocd + 16)
  const dec = new TextDecoder()
  for (let n = 0; n < count && p + 46 <= b.length; n++) {
    if (u32(b, p) !== 0x02014b50) break
    const method = u16(b, p + 10)
    const size = u32(b, p + 20)
    const nameLen = u16(b, p + 28), extraLen = u16(b, p + 30), commentLen = u16(b, p + 32)
    const local = u32(b, p + 42)
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen))
    if (name === path) {
      const start = local + 30 + u16(b, local + 26) + u16(b, local + 28)
      const data = b.subarray(start, start + size)
      if (method === 0) return data
      if (method === 8) return inflateRaw(data)
      throw new Error('unsupported zip compression')
    }
    p += 46 + nameLen + extraLen + commentLen
  }
  return null
}

// ── Word XML → text ────────────────────────────────────────────
const unescapeXml = (s) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&amp;/g, '&')

// Walk word/document.xml's tags in order. Paragraphs become lines (empty
// ones, which are only spacing, are dropped); inside a
// table, each cell's paragraphs join with " / " and a row's cells with " | ".
// Word keeps a second copy of a text box in <mc:Fallback> for old readers;
// that copy is skipped so nothing reads twice.
export function wordXmlToText(xml) {
  const lines = []
  const rows = []        // open table rows, innermost last: { cells, cell }
  let para = ''
  let inText = false
  let fallback = 0
  const re = /<(\/?)([A-Za-z]+:[A-Za-z]+)\b[^>]*?(\/?)>|([^<]+)/g
  let m
  while ((m = re.exec(xml))) {
    if (m[4] != null) { if (inText && !fallback) para += unescapeXml(m[4]); continue }
    const closing = !!m[1], tag = m[2], selfClosing = !!m[3]
    if (tag === 'mc:Fallback') { if (!selfClosing) fallback += closing ? -1 : 1; continue }
    if (fallback) continue
    if (tag === 'w:t') { inText = !closing && !selfClosing; continue }
    const row = rows[rows.length - 1]
    if (closing) {
      if (tag === 'w:p') {
        const t = para.replace(/[ \t]+/g, ' ').trim()
        para = ''
        if (t) (row && row.cell ? row.cell : lines).push(t)
      } else if (tag === 'w:tc' && row) {
        row.cells.push((row.cell || []).join(' / '))
        row.cell = null
      } else if (tag === 'w:tr' && row) {
        rows.pop()
        if (row.cells.some(c => c)) {
          const text = row.cells.join(' | ')
          const outer = rows[rows.length - 1]
          if (outer && outer.cell) outer.cell.push(text)
          else lines.push(text)
        }
      }
      continue
    }
    if (tag === 'w:tab') para += '\t'
    else if (tag === 'w:br' || tag === 'w:cr') para += ' '
    else if (tag === 'w:tr' && !selfClosing) rows.push({ cells: [], cell: null })
    else if (tag === 'w:tc' && !selfClosing && row) row.cell = []
  }
  return lines.join('\n').trim()
}

export async function docxText(buf) {
  let xml
  try {
    const bytes = await zipEntry(buf, 'word/document.xml')
    if (!bytes) throw new Error('missing body')
    xml = new TextDecoder().decode(bytes)
  } catch {
    throw new Error('That Word file couldn’t be opened. Try saving it again as .docx or PDF.')
  }
  return wordXmlToText(xml)
}

const scanMark = (n) => `(Page ${n} is a scan. Read it from its picture.)`

// ── PDF → text ─────────────────────────────────────────────────
// Items on a page are grouped into lines by their baseline, left to right, so
// a table row reads across.
// A page that is a picture (a scan) is drawn instead: { page, part, url } each,
// up to `room` pictures. `more` says there were scanned pages past that.
export async function pdfText(buf, room = MAX_SCAN_PICTURES, onPage) {
  const { openPdf, hasPicture, pagePictures } = await import('./pdfFigures.js')
  const doc = await openPdf(buf)
  const pages = [], scans = []
  let more = false
  for (let n = 1; n <= doc.numPages; n++) {
    onPage?.(n, doc.numPages)
    const page = await doc.getPage(n)
    const { items } = await page.getTextContent()
    const rows = new Map()
    for (const it of items) {
      if (!it.str || !it.str.trim()) continue
      const y = Math.round(it.transform[5] / 3)
      if (!rows.has(y)) rows.set(y, [])
      rows.get(y).push({ x: it.transform[4], s: it.str })
    }
    const lines = [...rows.entries()].sort((a, b) => b[0] - a[0])
      .map(([, r]) => r.sort((a, b) => a.x - b.x).map(i => i.s.trim()).join('  '))
    const text = lines.join('\n')
    // A scan can still carry a line of real text, such as the scanner app's name.
    if (!text || (text.length < 200 && await hasPicture(page))) {
      const pics = more ? [] : await pagePictures(doc, n)
      if (pics.length && scans.length + pics.length <= room) {
        scans.push(...pics.map(p => ({ page: n, ...p })))
        pages.push([scanMark(n), text].filter(Boolean).join('\n'))
        continue
      }
      if (pics.length) more = true
    }
    pages.push(text)
  }
  await doc.destroy?.()
  return { text: pages.join('\n\n'), scans, more }
}

// What goes to the AI for these documents: their words, and the pictures of any
// scanned pages. The pictures follow the photos already in the request, so each
// file says which ones are its own.
export function docsToSend(docs, photosBefore = 0) {
  let n = photosBefore
  const pictures = []
  const documents = (docs || []).map(d => {
    if (d.data) return { name: d.name, mimeType: d.mimeType, data: d.data } // queued by an older Bloom
    const scans = d.scans || []
    if (!scans.length) return { name: d.name, text: d.text }
    const list = scans.map(s => `picture ${++n}: page ${s.page}${s.part ? `, ${s.part} half` : ''}`).join('; ')
    pictures.push(...scans.map(s => s.url))
    return { name: d.name, text: `This file was scanned, so these attached pictures are its pages: ${list}. The two halves of a page overlap a little, so a line can show in both; it is still one item.\n\n${d.text}` }
  })
  return { documents, pictures }
}

// ── Long files ─────────────────────────────────────────────────
// Too much to read at once? Then each file is read a few pages at a time, and
// the plan is made from the notes. The parts of one file: its words, then its
// scanned pages.
export function partsOf(d) {
  const parts = []
  const words = String(d.text || '').replace(/\(Page \d+ is a scan\. Read it from its picture\.\)\s*/g, '').trim()
  for (let at = 0; at < words.length;) {
    // Cut at the end of a line, so nothing is split down the middle.
    let end = Math.min(words.length, at + PART.chars)
    if (end < words.length) end = Math.max(words.lastIndexOf('\n', end), at + PART.chars / 2)
    parts.push({ text: words.slice(at, end) })
    at = end
  }
  let pics = []
  const flush = () => { if (pics.length) parts.push({ scans: pics }); pics = [] }
  for (const s of d.scans || []) {
    // Both halves of a page stay together.
    if (pics.length >= PART.pictures - 1 && s.page !== pics[pics.length - 1].page) flush()
    pics.push(s)
  }
  flush()
  return parts
}
export function needsParts(docs) {
  const all = docs || []
  return all.reduce((n, d) => n + (d.scans || []).length, 0) > ONE_GO.pictures || all.reduce((n, d) => n + String(d.text || '').length, 0) > ONE_GO.chars
}
// `ask(part, name, which)` reads one part and gives its notes; `keep(docs)` saves
// what's been read, so closing the app loses nothing; `tell(done, all)` says how
// far it is. Gives back the documents with their notes in place of the pages.
export async function readLong(docs, { ask, keep, tell }) {
  if (!needsParts(docs)) return docs
  let now = docs.map(d => ({ ...d }))
  const todo = now.flatMap((d, i) => d.data ? [] : partsOf(d).map((part, n, all) => ({ i, n, part, which: part.scans
    ? `pages ${part.scans[0].page} to ${part.scans[part.scans.length - 1].page}` : `part ${n + 1} of ${all.length}` })))
  const left = todo.filter(t => !now[t.i].notes?.[t.n])
  let done = todo.length - left.length
  tell?.(done, todo.length)
  let failed = null
  // Four at a time, so a long one takes a minute or two and not ten.
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let t; !failed && (t = left.shift());) {
      try {
        const notes = await ask(t.part, now[t.i].name, t.which)
        now = now.map((d, i) => (i === t.i ? { ...d, notes: { ...d.notes, [t.n]: notes } } : d))
        keep?.(now)
        tell?.(++done, todo.length)
      } catch (e) { failed = failed || e }
    }
  }))
  if (failed) throw failed
  const short = now.map(({ scans, notes, ...d }) => (notes ? { ...d, text:
    `This file is long, so it was read a few pages at a time. These notes are what it says that belongs on a planner, in order. The same item can be noted twice; it is still one item.\n\n${
      Object.keys(notes).sort((a, b) => a - b).flatMap(n => notes[n]).join('\n').slice(0, ONE_GO.chars) || '(No dates or tasks found in it.)'}` } : d))
  keep?.(short)
  return short
}

// Read one picked file. Returns { name, kind, text, truncated }, with `scans` for
// a PDF's scanned pages. Throws an Error with a message fit to show.
export async function readDocument(file, { room, onPage } = {}) {
  const kind = docKind(file)
  const name = String(file?.name || 'document')
  if (kind === 'doc') throw new Error(`“${name}” is an older Word file (.doc). Open it and save it as .docx or PDF, then add it again.`)
  if (!kind) throw new Error(`“${name}” isn’t a file the assistant can read — use a PDF, a Word .docx, or a photo.`)
  const buf = await file.arrayBuffer()
  let text, scans = [], more = false
  if (kind === 'pdf') {
    try { ({ text, scans, more } = await pdfText(buf, room, onPage)) } catch { throw new Error(`“${name}” couldn’t be opened as a PDF.`) }
  } else if (kind === 'docx') {
    text = await docxText(buf)
  } else {
    text = new TextDecoder().decode(buf)
  }
  text = String(text || '').trim()
  if (!text) {
    throw new Error(more
      ? `There isn’t room for more scanned pages. Send “${name}” by itself.`
      : `“${name}” looks empty.`)
  }
  const cut = text.length > MAX_DOC_CHARS
  return { name, kind, text: cut ? text.slice(0, MAX_DOC_CHARS) : text, truncated: cut || more, ...(scans.length ? { scans } : {}) }
}
