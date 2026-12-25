// Log food lives in the blob's menu on Today, and only there.
export async function openBlobMenu(page) {
  await page.locator('.rail-blob-btn').click()
  await page.getByTestId('log-food').waitFor()
}
// Opens the menu and taps food: the camera has to come from that same tap.
export async function tapLogFood(page) {
  await openBlobMenu(page)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name:'Log food', exact:true }).click()])
  return chooser
}
// True when the ⋯ menu, opened, has nothing about food in it.
export async function moreHasNoFood(page) {
  await page.getByTestId('fab-more').click()
  await page.getByRole('button', { name:'Thought journal', exact:true }).waitFor()
  const none = !(await page.locator('.today-fab-menu').getByText(/food/i).count()) && !(await page.getByTestId('log-food').count())
  await page.getByTestId('fab-more').click()
  return none
}
