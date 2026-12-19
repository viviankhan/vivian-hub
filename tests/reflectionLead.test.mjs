import assert from 'node:assert/strict'
import { reflectionLead } from '../src/lib/reflectionLead.js'
const records = []
for (let i=0; i<56; i++) {
  const day = new Date(Date.UTC(2026, 10, i+1)).toISOString().slice(0,10)
  const later = Math.floor(i/7) % 2 === 0
  records.push({date:day, bed:later ? 1490 : 1390, mood:i%7 === 0 ? null : later ? 2 : 4})
}
const lead=reflectionLead(records)
assert.equal(lead.direction,'lower')
assert.ok(lead.pairs.length >= 6)
assert.ok(lead.pairs.every(p => p.later.dow === p.earlier.dow))
assert.equal(new Set(lead.pairs.flatMap(p=>[p.later.date,p.earlier.date])).size, lead.pairs.length*2)
assert.equal(reflectionLead(records.map(r=>({...r,mood:null}))),null)
assert.equal(reflectionLead(records.slice(0, 14)),null)
assert.equal(reflectionLead(records.map(r=>({...r,mood:3}))),null)
console.log('Reflection lead: 7 checks passed')
