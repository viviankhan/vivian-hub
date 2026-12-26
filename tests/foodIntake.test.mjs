import assert from 'node:assert/strict'
import { merge3 } from '../src/lib/merge3.js'
import { pruneFoodPhotos, FOOD_PHOTO_TTL } from '../src/lib/foodPhotoCache.js'
import { dayFacts, careFor } from '../src/lib/care.js'
import { foodRecord, calorieEstimate, nutritionOf, nutritionWords, knownNutrition, mealEvidenceFromFood, localFoodTime, readLocalFoodTime, readFoodEntries, updateFoodEntry } from '../src/lib/foodIntake.js'
const now = Date.parse('2026-12-18T21:00:00Z')
const draft = { id:'sample', food:'Greek yogurt', slot:'lunch', photoAt:now-2e5, photoSource:'import', eatenAt:now-1e5, labelKcal:'180', labelConfirmed:true, servings:'1/2' }
const pending = foodRecord(draft, { now })
const eaten = foodRecord(draft, { now, confirm:true })
assert.equal(pending.eatenAt, null)
assert.equal(pending.servings, null)
assert.equal(calorieEstimate(pending), null)
assert.equal(pending.photoSource, 'import')
assert.equal(eaten.eatenAt, draft.eatenAt)
assert.equal(eaten.photoAt, draft.photoAt)
assert.equal(eaten.servings, 0.5)
assert.equal(calorieEstimate(eaten), 90)
assert.deepEqual(mealEvidenceFromFood({pending, eaten}, () => true), [{ at:draft.eatenAt, text:'ate lunch' }])
assert.deepEqual(mealEvidenceFromFood({ eaten }, () => false), [])
assert.equal(calorieEstimate(foodRecord({ ...draft, labelConfirmed:false }, { now,confirm:true })), null)
assert.equal(calorieEstimate(foodRecord({ ...draft, servings:'' }, { now,confirm:true })), null)
assert.equal(calorieEstimate(foodRecord({ ...draft, labelKcal:'0' }, { now,confirm:true })), 0)
assert.throws(() => foodRecord({ ...draft, eatenAt:null }, { now, confirm:true }), /when you ate/)
assert.throws(() => foodRecord({ ...draft, eatenAt:now+1 }, { now, confirm:true }), /when you ate/)
assert.throws(() => foodRecord({ ...draft, servings:'1/0' }, { now, confirm:true }), /amount/)
assert.throws(() => foodRecord({ ...draft, servings:'0' }, { now, confirm:true }), /amount/)
assert.throws(() => foodRecord({ ...draft, labelKcal:'' }, { now,confirm:true }), /package/)
assert.equal(readLocalFoodTime('2026-02-30T12:01'), null)
assert.equal(readLocalFoodTime(localFoodTime(now)), now)
const date = '2026-12-18'
const stamped = new Date(2026,11,18,14,0).getTime()
const factsWith = entries => dayFacts({ date, items:[], texts:mealEvidenceFromFood(entries,()=>true), checkins:[], episodes:[], effects:[], now:stamped })
assert.equal(careFor({ today:date, now:stamped, todayFacts:factsWith({pending}) })?.slot, 'lunch')
assert.equal(careFor({ today:date, now:stamped, todayFacts:factsWith({eaten}) }), null)
const monthOld = { ...eaten, id:'old', updatedAt:now-35*86400000, eatenAt:now-35*86400000 }
const raw = { old:monthOld, sample:eaten }
const changed = { ...eaten, labelKcal:220, servings:1, updatedAt:now+1 }
const saved = updateFoodEntry(raw,'sample',changed,now)
assert.deepEqual(readFoodEntries(saved).old,monthOld)
assert.equal(updateFoodEntry(saved,'sample',null,now),null)
assert.equal(updateFoodEntry(saved,'sample',changed,now),null)
assert.equal(readFoodEntries(updateFoodEntry(saved,'sample',null,now+1)).sample,undefined)
assert.deepEqual(readFoodEntries(updateFoodEntry(saved,'sample',null,now+1)).old,monthOld)
const cloud = updateFoodEntry(raw,'sample',{ ...eaten, labelKcal:340, servings:0.2, updatedAt:now+2 },now)
assert.deepEqual(readFoodEntries(merge3(raw,saved,cloud)).sample,changed)
const image = { data:'data:image/jpeg;base64,aaa', expiresAt:now+FOOD_PHOTO_TTL, photoAt:now-10 }
assert.deepEqual(pruneFoodPhotos({ a:image, b:{ ...image, expiresAt:now } },now),{ a:image })
assert.deepEqual(pruneFoodPhotos({ a:image }, now, { a:{ photoAt:0 } }),{})
assert.equal(Object.keys(pruneFoodPhotos(Object.fromEntries(Array.from({length:15},(_,i)=>['p'+i,{ ...image, expiresAt:now+i+1 }])),now)).length,12)
// The estimate for one portion.
const soup = { kcal:[180, 260], portion:'1 bowl', protein:12, fiber:9, carbs:30, fat:4, sodium:780, caffeine:0, junk:1 }
assert.deepEqual(Object.keys(nutritionOf(soup)), ['kcal', 'portion', 'protein', 'fiber', 'carbs', 'fat', 'sodium', 'caffeine'])
for (const kcal of [undefined, [0, 0], [500, 100], [200, 900], [100, 9000]]) assert.equal(nutritionOf({ ...soup, kcal }), null)
assert.equal(nutritionWords({ nutrition:soup }).main, 'About 180–260 kcal · 12 g protein · 9 g fiber', 'no caffeine: it isn’t mentioned')
assert.equal(nutritionWords({ nutrition:soup }).rest, '30 g carbs · 4 g fat · 780 mg sodium', 'what isn’t known is left out')
assert.equal(nutritionWords({ nutrition:soup, amount:'half' }).main, 'About 90–130 kcal · 6 g protein · 5 g fiber')
assert.equal(nutritionWords({ nutrition:{ kcal:[0, 5], caffeine:95 } }).main, 'Under 5 kcal · 95 mg caffeine')
assert.equal(nutritionWords({}), null)
assert.deepEqual(knownNutrition({ a:{ food:'Lentil soup', updatedAt:1, nutrition:soup } }, ' lentil SOUP ').kcal, [180, 260])
assert.equal(knownNutrition({ a:{ food:'Lentil soup', updatedAt:1 } }, 'Lentil soup'), null)
console.log('Food intake, existing-care evidence, month-old retention, conflict and photo expiry checks passed')
