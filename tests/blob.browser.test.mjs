// The blob's menu on Today and on a past day: two or three round buttons in the
// theme's colour, and nothing else.
//   node tests/blob.browser.test.mjs        SHOTS=<dir> also takes pictures
import { middle, ok, open, settle, shot, toPast, finish } from './_blobPage.mjs'
import { openBlobMenu } from './_blobMenu.mjs'

// Everything wrong with the open menu, in words.
const menuFaults = (page) => page.evaluate(() => {
  const out = [], bubs = [...document.querySelectorAll('.rail-bub')], at = b => b.getBoundingClientRect()
  for (const b of bubs) {
    const r = at(b), name = b.textContent || 'mood'
    if (r.width < 44 || r.height < 44) out.push(`${name} is ${r.width}x${r.height}`)
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${name} is off the screen`)
    if (![[.5, .5], [.5, .1], [.5, .9], [.1, .5], [.9, .5]].every(([x, y]) => b.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y)))) out.push(`${name} is covered`)
    for (const o of [...bubs, document.querySelector('.rail-anchor-blob')]) if (o !== b) {
      const q = at(o); if (Math.hypot(q.x + q.width / 2 - r.x - r.width / 2, q.y + q.height / 2 - r.y - r.height / 2) < (q.width + r.width) / 2) out.push(`${name} touches ${o.textContent || 'the blob'}`)
    }
    if (!b.getAttribute('aria-label')) out.push(`${name} has no label`)
  }
  const look = b => { const c = getComputedStyle(b), i = getComputedStyle(b.querySelector('svg')); return [c.backgroundColor, c.color, i.color, c.width, c.height].join() }
  const [cloud, ...plain] = bubs
  if (new Set(plain.map(look)).size !== 1) out.push('not alike: ' + plain.map(look).join(' | '))
  // Mood is the cloud with its face, as it was before the menu was made: 40 px in a 58 px circle, no word.
  const c = at(cloud), face = cloud.querySelector('.rail-bub-cloud > *')
  if (!cloud.matches('.rail-bub-cloud') || c.width !== 58 || c.height !== 58 || !face || cloud.textContent) out.push('mood is not the cloud')
  // Nothing in the menu but the blob, its film and the buttons.
  const rest = [...document.querySelectorAll('.rail-anchor > *')].filter(e => !e.matches('.rail-bub, .rail-anchor-blob'))
  if (rest.length) out.push('also there: ' + rest.map(e => e.className).join())
  const said = document.querySelector('.rail-overlay').textContent.trim()
  if (said !== bubs.map(b => b.textContent).join('')) out.push('says: ' + said)
  if (document.documentElement.scrollWidth > innerWidth) out.push('runs off sideways')
  return out
})
const words = (page) => page.locator('.rail-bub').evaluateAll(b => b.map(x => x.matches('.rail-bub-cloud') ? 'mood' : x.textContent.trim()).join())
const noClock = (page) => page.evaluate(() => !document.querySelector('.rail-clock, .rail-clockface, .guide-dial, .rail-say, .rail-blob-flash, .rail-nudge') && !/streak|hold me|timed mode|logged right now|done today/i.test(document.body.innerText))

for (const width of [320, 390, 430]) {
  console.log(`\n— ${width}px —`)
  const { ctx, page } = await open({ width })
  await openBlobMenu(page); await settle(page)
  ok('mood, sleep and food, and nothing else', await words(page) === 'mood,sleep,food', await words(page))
  let bad = await menuFaults(page); ok('all alike, 44 px or more, whole and clear', !bad.length, bad.join(' | '))
  ok('no clock, streak or speech', await noClock(page))
  const wide = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.rail-bub')].map(b => b.getBoundingClientRect().right)))
  ok('it keeps to the left edge, off the day', wide <= 140, wide)
  await shot(page, `${width}-1-menu-mid`)
  // A different theme colour reaches every button.
  const icon = () => page.locator('.rail-bub:not(.rail-bub-cloud) svg').evaluateAll(s => [...new Set(s.map(x => getComputedStyle(x).color))].join())
  const before = await icon(); await page.evaluate(() => document.documentElement.style.setProperty('--teal', 'rgb(180, 20, 90)'))
  ok('the icons follow the theme', before !== 'rgb(180, 20, 90)' && await icon() === 'rgb(180, 20, 90)', `${before} → ${await icon()}`)
  await page.evaluate(() => document.documentElement.style.removeProperty('--teal'))
  await page.locator('.rail-film').click({ position:{ x:width - 10, y:10 } })
  // Low down, just over the bottom bar (the screen is cut short under the blob).
  await page.setViewportSize({ width, height:await middle(page) + 80 }); await page.waitForTimeout(300)
  await openBlobMenu(page); await settle(page)
  bad = await menuFaults(page); ok(`near the foot (${await page.evaluate(() => innerHeight) - await middle(page)} px up) too`, !bad.length, bad.join(' | '))
  await shot(page, `${width}-2-menu-low`)
  await page.locator('.rail-film').click({ position:{ x:width - 10, y:10 } })
  await page.setViewportSize({ width, height:844 })
  await toPast(page)
  ok('a past day has the ordinary blob', await page.locator('.rail-blob.past svg').count() === 1 && await noClock(page))
  // Exactly where the old clock was: 44px across the line's own box, 22px down (measured on the version before).
  const at = await page.evaluate(() => { const b = document.querySelector('.rail-blob-btn').getBoundingClientRect(), r = document.querySelector('.day-rail').getBoundingClientRect(); return [b.left + b.width / 2 - r.left, b.top + b.height / 2 - r.top] })
  ok('it sits where the clock was', Math.abs(at[0] - 44) <= 1 && Math.abs(at[1] - 22) <= 1, at.join())
  await page.getByRole('button', { name:'Log something for yesterday' }).click(); await settle(page)
  ok('with mood and food', await words(page) === 'mood,food', await words(page))
  bad = await menuFaults(page); ok('whole and clear there too', !bad.length, bad.join(' | '))
  await shot(page, `${width}-3-menu-past`)
  await ctx.close()
}

console.log('\n— holding the blob is only a slow tap —')
{
  const { ctx, page } = await open()
  await page.locator('.rail-blob-btn').scrollIntoViewIfNeeded(); const b = await page.locator('.rail-blob-btn').boundingBox()
  await page.mouse.move(b.x + 27, b.y + 27); await page.mouse.down(); await page.clock.runFor(900); await page.mouse.up(); await settle(page)
  ok('it opens the same menu, with no mode', await words(page) === 'mood,sleep,food' && await noClock(page), JSON.stringify([b, await words(page), await page.locator('.rail-bub').count()]))
  await ctx.close()
}

console.log('\n— from the keyboard —')
{
  const { ctx, page } = await open()
  await page.locator('.rail-blob-btn').focus(); await page.keyboard.press('Enter'); await settle(page)
  ok('the first button has the focus', await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Log mood and health')
  await page.keyboard.press('Tab')
  ok('Tab goes to the next', await page.evaluate(() => document.activeElement?.dataset.testid) === 'rail-sleep-now')
  await page.keyboard.press('Escape'); await settle(page)
  ok('Escape closes it, and the blob has the focus again', await page.locator('.rail-bub').count() === 0 && await page.evaluate(() => document.activeElement?.className) === 'rail-blob-btn')
  await ctx.close()
}

await finish()
