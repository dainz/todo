import { useState, type FormEvent } from 'react';
import {
  LIMITS,
  type CategoryOption,
  type Priority,
  type TodoItem,
} from '../types';

interface EditTaskModalProps {
  task: TodoItem;
  categories: CategoryOption[];
  onClose: () => void;
  onSave: (
    task: TodoItem,
    updates: {
      title: string;
      notes: string;
      category: string;
      priority: Priority;
      dueDate: string;
    }
  ) => Promise<void>;
  onDelete: (task: TodoItem) => Promise<void>;
}

export function EditTaskModal({
  task,
  categories,
  onClose,
  onSave,
  onDelete,
}: EditTaskModalProps) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [category, setCategory] = useState(task.category);
  const [priority, setPriority] = useState<Priority>(task.priority);
  const [dueDate, setDueDate] = useState(task.dueDate);
  const [saving, setSaving] = useState(false);

  const categoryNames = categories.some((c) => c.name === category)
    ? categories
    : [...categories, { name: category, color: 'slate' as const, builtIn: false }];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await onSave(task, {
        title: trimmed.slice(0, LIMITS.TITLE_MAX),
        notes: notes.trim().slice(0, LIMITS.NOTES_MAX),
        category: category.trim().slice(0, LIMITS.CATEGORY_MAX) || 'Personal',
        priority,
        dueDate,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-task-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet">
        <div className="modal-header">
          <h2 id="edit-task-heading">Edit task</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field-group">
            <label className="field-label" htmlFor="edit-title">
              Task
            </label>
            <input
              id="edit-title"
              className="field-input"
              type="text"
              value={title}
              maxLength={LIMITS.TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="edit-notes">
              Notes
            </label>
            <textarea
              id="edit-notes"
              className="field-textarea"
              value={notes}
              maxLength={LIMITS.NOTES_MAX}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add details, links, or next steps…"
            />
          </div>

          <div className="field-row">
            <div className="field-group">
              <label className="field-label" htmlFor="edit-category">
                Category
              </label>
              <select
                id="edit-category"
                className="field-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {categoryNames.map((cat) => (
                  <option key={cat.name} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="edit-priority">
                Priority
              </label>
              <select
                id="edit-priority"
                className="field-select"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
              >
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="edit-due-date">
              Due date
            </label>
            <input
              id="edit-due-date"
              className="field-input"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn-danger-ghost"
              onClick={async () => {
                setSaving(true);
                try {
                  await onDelete(task);
                  onClose();
                } finally {
                  setSaving(false);
                }
              }}
              disabled={saving}
            >
              Delete
            </button>
            <div className="modal-footer-right">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={saving || !title.trim()}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
