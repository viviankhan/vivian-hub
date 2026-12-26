// How the browser tests reach something inside Insights: the way a person does.
// The front has one thing to read and three blobs; each longer view is behind
// More on the page of the blob it belongs to; Places opens from the little globe. Shared by every suite that needs one.
const AREA = { body: 'body', sleep: 'body', recent: 'mind', state: 'mind', screen: 'mind', music: 'mind', study: 'mind', goals: 'goals', time: 'goals', skills: 'goals', records: 'goals' }

export async function openInsights(page) {
  await page.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click')
  await page.getByTestId('study').waitFor()
}
// Back to the front, from wherever it is.
export async function toFront(page) {
  await page.getByTestId('study').waitFor()
  const search = page.getByTestId('lv-search'), back = page.getByTestId('ins-back')
  if (await search.getAttribute('aria-expanded') === 'true') await search.click()
  for (let i = 0; i < 6 && await back.count(); i++) await back.click()
  await page.getByTestId('lv-synth').waitFor()
}
// A blob's page, or 'synth' for what links them.
export async function openArea(page, id) {
  await toFront(page)
  await page.getByTestId(id === 'synth' ? 'lv-synth' : 'lv-go-' + id).click()
  const area = page.getByTestId(id === 'synth' ? 'ins-links' : 'ins-' + id)
  await area.waitFor()
  return area
}
export async function openMore(page) {
  const more = page.getByTestId('ins-more')
  if (await more.count() && await more.getAttribute('aria-expanded') !== 'true') await more.click()
}
// The blob, More, then the view. Returns the view.
export async function openView(page, id) {
  if (id === 'places') { await toFront(page); await page.getByTestId('lv-places').click() }
  else { await openArea(page, AREA[id]); await openMore(page); await page.getByTestId('ins-view-' + id).click() }
  const view = page.getByTestId('lv-part-' + id)
  await view.locator('.lv-part-in').waitFor()
  return view
}
// The first thing, opened to what is behind it.
export async function openFirst(page) {
  await toFront(page); await page.getByTestId('ins-first').click()
  const lead = page.getByTestId('portrait-lead'); await lead.waitFor()
  return lead
}
// The question box is behind the search button.
export async function openAsk(page) {
  if (!await page.getByTestId('study-ask-input').count()) await page.getByTestId('lv-search').click()
  return page.getByTestId('study-ask-input')
}
// The first thing under Synthesize, opened: where a pattern still being checked is.
export async function openLink(page) {
  const page_ = await openArea(page, 'synth'), row = page_.getByTestId('pattern-card').first(), joined = page_.getByTestId('chain-pic').first(), one = await joined.count() ? joined : row.locator('.lv-say').first()
  if (await one.getAttribute('aria-expanded') !== 'true') await one.click()
  return row
}
