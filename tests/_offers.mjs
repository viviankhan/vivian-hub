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
