// Shared by the task and saved-task editors. Native buttons keep the same
// keyboard and screen-reader behavior as the ordinary editing actions.
import './subtaskReorder.css'

export default function SubtaskReorder({ first, last, onMove }) {
  return (
    <span className="subtask-reorder">
      <button type="button" onClick={() => onMove(-1)} disabled={first} aria-label="Move subtask up">
        <span aria-hidden="true">↑</span>
      </button>
      <button type="button" onClick={() => onMove(1)} disabled={last} aria-label="Move subtask down">
        <span aria-hidden="true">↓</span>
      </button>
    </span>
  )
}
