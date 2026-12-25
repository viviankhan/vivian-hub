// "Can't take it": what the medication card and a dose's own details both show
// once you've said so. The line, why (only if you want to say), and one plain
// line for when you're unsure. It never says what to do about the dose.
import { InlineIcon } from './IconPicker.jsx'
import { cantTakeLine } from '../lib/doseTime.js'

// An answer given in a dose's details goes to the same place as the card's
// (answerMedCheck in App.jsx). dose: { id, date, title }.
export const DOSE_ANSWER_EVENT = 'bloom-dose-answer'
export function sendDoseAnswer(dose, answer, reason) {
  try { window.dispatchEvent(new CustomEvent(DOSE_ANSWER_EVENT, { detail: { dose, answer, reason } })) } catch {}
}

export default function DoseCant({ dose, reason, onReason, later = '', inPairs = false, children }) {
  return (<>
    <p data-testid="dose-cant-line"><InlineIcon id="capsule" size={16} /> {cantTakeLine({ title: dose.title, date: dose.date, reason })}</p>
    <div className={inPairs ? 'med-answers' : 'work-off-actions'} role="group" aria-label="Why, if you want to say">
      {[['notWithMe', 'Not with me'], ['other', 'Other']].map(([v, label]) => (
        <button key={v} type="button" data-testid={`dose-why-${v}`} aria-pressed={reason === v} onClick={() => onReason(reason === v ? null : v)}>{label}</button>
      ))}
      {children}
    </div>
    <p className="dose-unsure">{later}If you’re unsure about this dose, ask your pharmacist or doctor.</p>
  </>)
}
