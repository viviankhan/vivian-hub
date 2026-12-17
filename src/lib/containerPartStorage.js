import { supabase, isUsingSupabase, currentStorageUser } from './storage.js'
import { ready as offlineReady, isOnline, isAuthError, requestReauth, noteSuccess, noteFailure } from './offline.js'
import { PARTS_PREFIX, parsePartKey, proposeDayLayout } from './containerParts.js'

// Container layouts have one owner/day row, with independent host revisions. They intentionally do
// not use the normal offline upsert queue: a delayed stale edit must not
// overwrite somebody's already-saved order. A revision also survives clearing
// the layout, so a stale first insert cannot resurrect it after a removal.
const partRowsLocal = () => {
  const rows = {}
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const lsKey = localStorage.key(i)
      if (!lsKey?.startsWith('vivian_' + PARTS_PREFIX)) continue
      const key = lsKey.slice('vivian_'.length)
      const value = JSON.parse(localStorage.getItem(lsKey) || 'null')
      if (parsePartKey(key) && value?.rev) rows[key] = { key, value }
    }
  } catch {}
  return rows
}

// A missing, slow or failed list is not confirmation that the owner has
// no saved layouts. The caller leaves schedules at their original times and
// disables layout edits until a fresh authenticated read completes.
export async function getContainerPartRows({ owner = currentStorageUser(), signal } = {}) {
  if (signal?.aborted || !owner || owner !== currentStorageUser()) return null
  if (!isUsingSupabase) return partRowsLocal()
  try {
    await offlineReady()
    if (signal?.aborted || owner !== currentStorageUser() || !isOnline()) return null
    const rows = {}
    const pageSize = 200
    for (let from = 0; ; from += pageSize) {
      let read = supabase.from('kv_store').select('key,value')
        .eq('user_id', owner).like('key', PARTS_PREFIX + '%').order('key').range(from, from + pageSize - 1)
      if (signal) read = read.abortSignal(signal)
      const { data, error } = await read
      if (signal?.aborted || currentStorageUser() !== owner) return null
      if (error) throw error
      for (const row of data || []) {
        if (parsePartKey(row.key) && typeof row.value?.rev === 'string') rows[row.key] = row
      }
      if (!data || data.length < pageSize) break
    }
    return rows
  } catch (error) {
    // Container layout reads are optional; a failed or canceled read must
    // not mark all of Bloom offline or trigger a global refresh loop.
    if (!signal?.aborted && owner === currentStorageUser() && isAuthError(error)) requestReauth()
    return null
  }
}

async function readContainerPartRow(uid, key) {
  const { data, error } = await supabase.from('kv_store').select('key,value')
    .eq('user_id', uid).eq('key', key).maybeSingle()
  if (error || currentStorageUser() !== uid) return { status:'conflict-unread' }
  return { status:'loaded', row:data || null }
}

export async function compareSetContainerPart(key, host, expected, layout) {
  if (!parsePartKey(key) || (expected !== null && typeof expected !== 'string')) return { status:'failed' }
  const rev = globalThis.crypto?.randomUUID?.() || (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2))
  if (!isUsingSupabase) {
    const compare = () => {
      try {
        const old = JSON.parse(localStorage.getItem('vivian_' + key) || 'null')
        const { status, value } = proposeDayLayout(old, host, expected, layout, rev)
        if (status !== 'ready') return { status, row:old ? { key, value:old } : null }
        localStorage.setItem('vivian_' + key, JSON.stringify(value))
        return { status:'saved', row:{ key, value } }
      } catch { return { status:'failed' } }
    }
    return globalThis.navigator?.locks ? navigator.locks.request('bloom-layout:' + key, compare) : compare()
  }
  const uid = currentStorageUser()
  if (!uid) return { status:'failed' }
  await offlineReady()
  if (currentStorageUser() !== uid || !isOnline()) return { status:'offline' }
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { status: read, row } = await readContainerPartRow(uid, key)
      if (read !== 'loaded') return { status:read }
      const old = row?.value || null
      const { status, value } = proposeDayLayout(old, host, expected, layout, rev)
      if (status !== 'ready') return { status, row }
      const now = new Date().toISOString()
      if (!old) {
        const { error } = await supabase.from('kv_store').insert({ user_id:uid, key, value, updated_at:now })
        if (error?.code === '23505') continue
        if (error) throw error
      } else {
        if (typeof old.rev !== 'string') return { status:'failed' }
        const { data, error } = await supabase.from('kv_store').update({ value, updated_at:now })
          .eq('user_id', uid).eq('key', key).eq('value->>rev', old.rev).select('key').maybeSingle()
        if (error) throw error
        if (!data) continue
      }
      if (currentStorageUser() !== uid) return { status:'failed' }
      noteSuccess()
      return { status:'saved', row:{ key, value } }
    }
    const latest = await readContainerPartRow(uid, key)
    return latest.status === 'loaded' ? { status:'conflict', row:latest.row } : { status:latest.status }
  } catch (error) {
    if (isAuthError(error)) { requestReauth(); return { status:'failed' } }
    // A dropped HTTP response does not prove the server did not commit it.
    if (noteFailure(error)) return { status:'unconfirmed' }
    return { status:'failed' }
  }
}
