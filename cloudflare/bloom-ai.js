// Bloom's AI, run on Cloudflare's free plan (Workers AI). Bloom's own server
// functions are the only ones let in: they send a key, and this keeps only the
// key's SHA-256 (KEY_HASH), so there is nothing here to steal. It runs one
// open model and nothing else, and keeps and logs nothing.
// Needs: the AI binding "AI", the text KEY_HASH, observability off.
const MODEL = '@cf/google/gemma-4-26b-a4b-it'
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('')
const no = (status) => new Response('', { status })

export default {
  async fetch(req, env) {
    if (req.method !== 'POST') return no(404)
    const key = (req.headers.get('authorization') || '').replace(/^Bearer /, '')
    if (!key || (await hash(key)) !== env.KEY_HASH) return no(401)
    let ask
    try { ask = await req.json() } catch { return no(400) }
    try {
      return Response.json(await env.AI.run(MODEL, ask))
    } catch (e) {
      // 3036 is the day's free allowance used up, 3040 is too busy.
      return no(/\b(3036|3040)\b|daily free allocation|capacity temporarily/i.test(String(e?.message)) ? 429 : 502)
    }
  },
}
