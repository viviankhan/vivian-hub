// Focus Now only opens the screen. This taps the screen's own Start now, which
// is what starts the task and its clock.
export const focusStart = (page) => page.getByTestId('focus-steps').or(page.getByTestId('focus-plain')).getByRole('button', { name:'Start now', exact:true })
export const startFocus = async (page) => { await focusStart(page).click(); await focusStart(page).waitFor({ state:'detached' }) }
