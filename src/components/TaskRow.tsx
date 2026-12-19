import type { CategoryColor, TodoItem } from '../types';

interface TaskRowProps {
  task: TodoItem;
  categoryColor: CategoryColor;
  onToggle: (task: TodoItem) => void;
  onEdit: (task: TodoItem) => void;
  onDelete: (task: TodoItem) => void;
}

function formatDueDate(dueDate: string): { label: string; tone: 'overdue' | 'today' | 'normal' } | null {
  if (!dueDate) return null;
  const now = new Date();
  const todayStr = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const tomorrowStr = [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, '0'),
    String(tomorrow.getDate()).padStart(2, '0'),
  ].join('-');

  if (dueDate < todayStr) {
    const parsed = new Date(`${dueDate}T12:00:00`);
    const label = parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return { label: `Overdue · ${label}`, tone: 'overdue' };
  }
  if (dueDate === todayStr) {
    return { label: 'Today', tone: 'today' };
  }
  if (dueDate === tomorrowStr) {
    return { label: 'Tomorrow', tone: 'normal' };
  }
  const parsed = new Date(`${dueDate}T12:00:00`);
  return {
    label: parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    tone: 'normal',
  };
}

export function TaskRow({
  task,
  categoryColor,
  onToggle,
  onEdit,
  onDelete,
}: TaskRowProps) {
  const dueInfo = !task.completed ? formatDueDate(task.dueDate) : null;

  return (
    <li className={`task-row${task.completed ? ' completed' : ''}`}>
      <button
        type="button"
        className={`check-btn${task.completed ? ' checked' : ''}${
          !task.completed && task.priority === 'high' ? ' priority-high' : ''
        }`}
        aria-label={task.completed ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
        onClick={() => onToggle(task)}
      >
        {task.completed && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        )}
      </button>

      <button
        type="button"
        className="task-body"
        onClick={() => onEdit(task)}
        aria-label={`Edit "${task.title}"`}
      >
        <p className="task-title">{task.title}</p>
        {task.notes && <p className="task-notes">{task.notes}</p>}
        <div className="task-meta">
          <span className={`meta-pill badge-${categoryColor}`}>{task.category}</span>
          {!task.completed && task.priority === 'high' && (
            <span className="meta-pill meta-priority-high">High priority</span>
          )}
          {!task.completed && task.priority === 'low' && (
            <span className="meta-pill meta-priority-low">Low</span>
          )}
          {dueInfo && (
            <span className={`meta-pill meta-due ${dueInfo.tone}`}>{dueInfo.label}</span>
          )}
        </div>
      </button>

      <div className="task-actions">
        <button
          type="button"
          className="icon-btn"
          aria-label={`Edit "${task.title}"`}
          onClick={() => onEdit(task)}
          title="Edit task"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
        </button>
        <button
          type="button"
          className="icon-btn danger"
          aria-label={`Delete "${task.title}"`}
          onClick={() => onDelete(task)}
          title="Delete task"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            <path d="M10 11v6" />
            <path d="M14 11v6" />
          </svg>
        </button>
      </div>
    </li>
  );
}
