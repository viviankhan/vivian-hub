// How the browser tests reach a view inside Insights: the way a person does.
// Insights is one page, so a view is a row under the part of life it belongs
// to. Shared by every suite that used to press a tab.
const AREA = { recent: 'body', body: 'body', sleep: 'rhythms', state: 'rhythms', screen: 'rhythms', places: 'people', time: 'do', skills: 'do', goals: 'do', records: 'do', music: 'love' }

export async function openInsights(page) {
  await page.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click')
  await page.getByTestId('lv-map').waitFor()
}
// Two taps: the part of life on the map, then the view. Returns the view.
export async function openView(page, id) {
  const row = page.getByTestId('lv-part-' + id), button = row.locator('h3 button')
  await page.getByTestId('lv-go-' + AREA[id]).click()
  if (await button.getAttribute('aria-expanded') !== 'true') await button.click()
  await row.locator('.lv-part-in').waitFor()
  return row
}
// The question box is behind the search button.
export async function openAsk(page) {
  if (!await page.getByTestId('study-ask-input').count()) await page.getByTestId('lv-search').click()
  return page.getByTestId('study-ask-input')
}
