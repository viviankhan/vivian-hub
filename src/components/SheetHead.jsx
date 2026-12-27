// The top of every sheet: what it is on the left, × on the right. The × is the only
// way a sheet says close or cancel. The buttons under it are the same everywhere too
// (src/styles/index.css, "The buttons on every sheet"; tests/sheetLook.test.mjs).
export default function SheetHead({ title, icon = null, onClose, closeLabel = 'Close', testId }) {
  return <div className="rail-sheet-head">
    <div className="rail-sheet-title">{icon}{title}</div>
    {onClose && <button type="button" className="rail-sheet-close" aria-label={closeLabel} data-testid={testId} onClick={onClose}>×</button>}
  </div>
}
