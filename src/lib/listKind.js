// src/lib/listKind.js
// What a list of steps is a list of, going by what is in it, so the line that
// adds to it can say so. Vivian (2026-12-27): "if it customizes the wording bc it
// recognizes a list, that's pretty cool". It only changes words.
//   listKind({ title, items, isFood }) → 'med' | 'food' | 'pack' | null
// Everything in it has to be that kind. Its title (Groceries, Take meds) settles
// one that is empty or has names Bloom doesn't know, unless something in it is a
// thing to do (Get water). Anything mixed or unsure is null: a plain subtask.
// Pure: tests/medName.test.mjs.
import { isMedItem, namesMeds } from './medName.js'

const DOES = /^(get|go|do|make|put|pull|take|turn|open|close|clean|wash|brush|floss|drink|eat|cook|call|email|text|write|read|check|set|start|finish|send|find|move|fold|feed|walk|shower|stretch|print|review|ask|plan|book|pay|fill|empty|wipe|prep)\b/i
const MORE_FOOD = /\b(spinach|lettuce|kale|broccoli|tomato(es)?|onions?|garlic|potato(es)?|peppers?|cucumbers?|celery|bananas?|berries|strawberries|blueberries|butter|flour|sugar|salt|oil|tofu|peanut butter|jam|snacks?|chips)\b/i
const PACK = /\b(chargers?|socks?|underwear|pajamas|pjs|toothbrush|toothpaste|deodorant|shampoo|toiletries|passport|headphones|earbuds|laptop|swimsuit|jacket|coat|shoes|boots|shirts?|pants|jeans|dress|sweater|umbrella|sunscreen|glasses|contacts|towels?|wallet|keys|water bottle)\b/i
const TITLES = [['food', /\b(grocer(y|ies)|shopping list|food to buy)\b/i], ['pack', /\b(pack(ing)?|bring)\b/i]]

export function listKind({ title = '', items = [], isFood = () => false } = {}) {
  const list = items.map(x => String(x || '').trim()).filter(Boolean)
  const is = { med: isMedItem, food: x => !DOES.test(x) && (isFood(x) || MORE_FOOD.test(x)), pack: x => !DOES.test(x) && PACK.test(x) }
  if (list.length > 1) for (const [kind, test] of Object.entries(is)) if (list.every(test)) return kind
  const named = namesMeds(title) ? 'med' : TITLES.find(([, re]) => re.test(title))?.[0]
  return named && list.every(x => is[named](x) || !DOES.test(x)) ? named : null
}
export const ADD_WORDS = { med: 'a med', food: 'an item', pack: 'something to pack' }
