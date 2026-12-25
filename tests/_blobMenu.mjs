// Log food lives in the blob's menu on Today, and only there.
export async function openBlobMenu(page) {
  await page.locator('.rail-blob-btn').click()
  await page.getByTestId('log-food').waitFor()
}
// Opens the menu and taps food: one sheet, with typing and a photo on it.
export async function tapLogFood(page) {
  await openBlobMenu(page)
  await page.getByRole('button', { name:'Log food', exact:true }).click()
  const sheet = page.getByRole('dialog', { name:'Log food', exact:true })
  await sheet.waitFor()
  return sheet
}
// The phone's own photo picker has to come from the tap on the photo button.
export async function tapPhoto(page) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name:/^(Add a|Change) photo$/ }).click()])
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
