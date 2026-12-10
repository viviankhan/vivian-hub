// tests/calendarList.test.mjs — calendar list changes touch only the calendar they name.
import assert from 'node:assert/strict'
import {
  applyCalendarChange, rememberRemoved, forgetRemoved, pruneRemoved, canPutBack, asSubscription, feedKey,
} from '../src/lib/calendarList.js'

const fam = { id: 'cal-a', name: 'Family Calendar', url: 'webcal://p1.icloud.com/published/2/x', enabled: true }
const mayo = { id: 'cal-b', name: 'Mayo', url: 'https://outlook.office365.com/owa/calendar/abc/def/calendar.ics', enabled: true }

// The Dec 8 case: a window that only knew the Family calendar toggles it.
// Applied to the cloud's list, Mayo survives.
{
  const cloud = [fam, mayo]
  const next = applyCalendarChange(cloud, { op: 'toggle', id: 'cal-a' })
  assert.equal(next.length, 2)
  assert.equal(next[0].enabled, false)
  assert.deepEqual(next[1], mayo)
}

// Add, and adding the same feed twice keeps one (switched on).
{
  const a = applyCalendarChange([fam], { op: 'add', sub: mayo })
  assert.equal(a.length, 2)
  const off = applyCalendarChange(a, { op: 'toggle', id: 'cal-b' })
  const again = applyCalendarChange(off, { op: 'add', sub: { ...mayo, id: 'cal-c', url: mayo.url.replace('calendar.ics', 'calendar.html') } })
  assert.equal(again.length, 2)
  assert.equal(again[1].id, 'cal-b')
  assert.equal(again[1].enabled, true)
  assert.equal(applyCalendarChange(a, { op: 'add', sub: mayo }).length, 2)
}

// Remove drops only that one; update can't change the link or the id.
{
  assert.deepEqual(applyCalendarChange([fam, mayo], { op: 'remove', id: 'cal-a' }), [mayo])
  const u = applyCalendarChange([fam, mayo], { op: 'update', id: 'cal-b', changes: { name: 'Work', id: 'x', url: 'https://evil' } })
  assert.equal(u[1].name, 'Work')
  assert.equal(u[1].id, 'cal-b')
  assert.equal(u[1].url, mayo.url)
  assert.deepEqual(applyCalendarChange(null, { op: 'toggle', id: 'x' }), [])
}

// Recently removed: kept, newest first, one per feed, expires.
{
  const now = Date.parse('2026-12-10T12:00:00Z')
  let r = rememberRemoved([], mayo, now)
  r = rememberRemoved(r, fam, now + 1000)
  assert.deepEqual(r.map(x => x.id), ['cal-a', 'cal-b'])
  assert.ok(r[0].removedAt)
  r = rememberRemoved(r, mayo, now + 2000)
  assert.deepEqual(r.map(x => x.id), ['cal-b', 'cal-a'])
  assert.deepEqual(forgetRemoved(r, 'cal-b').map(x => x.id), ['cal-a'])
  assert.equal(pruneRemoved(r, now + 61 * 86400000).length, 0)
}

// Put back: only calendars not subscribed now, one per feed.
{
  const cands = [mayo, { ...mayo, id: 'cal-z' }, fam]
  const pb = canPutBack([fam], cands)
  assert.deepEqual(pb.map(x => x.id), ['cal-b'])
  const sub = asSubscription({ ...mayo, enabled: false, removedAt: 'x' })
  assert.equal(sub.enabled, true)
  assert.equal('removedAt' in sub, false)
  assert.equal(feedKey('webcal://A.com/x/'), 'https://a.com/x')
}

console.log('calendarList ok')
