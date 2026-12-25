// Bloom's questions are one quiet line on Today (components/QuietOffers.jsx),
// and a sheet opens only when it's tapped. What the browser tests use to do that.
const line = (page, kind) => page.locator(`[data-offer="${kind}"]`)
// Is Bloom asking about `kind`, on the line or under "Things to check"?
export async function offered(page, kind) {
  if (await line(page, kind).count()) return true
  const more = page.getByTestId('offer-more')
  if (await more.count() && await more.getAttribute('aria-expanded') !== 'true') { await more.click(); await page.waitForTimeout(150) }
  return (await line(page, kind).count()) > 0
}
// Tap it open. False when Bloom isn't asking.
export async function openOffer(page, kind, wait = 5000) {
  for (let i = 0; i < wait / 200; i++) { if (await offered(page, kind)) break; await new Promise(r => setTimeout(r, 200)) }
  if (!await line(page, kind).count()) return false
  await line(page, kind).first().getByTestId('offer-open').click(); await page.waitForTimeout(250)
  return true
}
// Something above the timeline, by its test id: on the line, or under "Things
// to check", which this opens. Then openLine taps one that opens in place.
export async function seeLine(page, testId, wait = 0) {
  const it = page.getByTestId(testId), more = page.getByTestId('offer-more')
  for (let i = 0; ; i++) {
    if (await it.count()) return it
    if (await more.count() && await more.getAttribute('aria-expanded') !== 'true') { await more.click(); await page.waitForTimeout(150) }
    if (await it.count() || i * 200 >= wait) return it
    await new Promise(r => setTimeout(r, 200))
  }
}
export async function openLine(page, testId, wait = 0) {
  const it = await seeLine(page, testId, wait)
  if (!await it.count()) return it
  const fold = it.getByTestId('offer-open')
  if (await fold.getAttribute('aria-expanded') !== 'true') { await fold.click(); await page.waitForTimeout(200) }
  return it
}
