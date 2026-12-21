import { useState, type FormEvent } from 'react';
import {
  CATEGORY_COLORS,
  LIMITS,
  type CategoryColor,
  type CustomCategory,
} from '../types';

interface AddCategoryModalProps {
  existingNames: string[];
  customCategories: CustomCategory[];
  onClose: () => void;
  onCreate: (name: string, color: CategoryColor) => Promise<void>;
  onDelete: (category: CustomCategory) => Promise<void>;
}

export function AddCategoryModal({
  existingNames,
  customCategories,
  onClose,
  onCreate,
  onDelete,
}: AddCategoryModalProps) {
  const [name, setName] = useState('');
  const [color, setColor] = useState<CategoryColor>('terracotta');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    if (existingNames.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
      setError('A category with that name already exists.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onCreate(trimmed.slice(0, LIMITS.CATEGORY_MAX), color);
      setName('');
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
      aria-labelledby="add-cat-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet">
        <div className="modal-header">
          <h2 id="add-cat-heading">Categories</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field-group">
            <label className="field-label" htmlFor="new-category-name">
              New category name
            </label>
            <input
              id="new-category-name"
              className="field-input"
              type="text"
              placeholder="e.g., Errands, Health, Finance…"
              value={name}
              maxLength={LIMITS.CATEGORY_MAX}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              required
              autoFocus
            />
            {error && (
              <p role="alert" style={{ margin: '6px 0 0', fontSize: '0.82rem', color: 'var(--danger)' }}>
                {error}
              </p>
            )}
          </div>

          <div className="field-group">
            <span className="field-label">Color</span>
            <div className="swatch-row">
              {CATEGORY_COLORS.map((swatch) => (
                <button
                  key={swatch.value}
                  type="button"
                  className={`swatch-btn${color === swatch.value ? ' selected' : ''}`}
                  onClick={() => setColor(swatch.value)}
                >
                  <span className={`cat-dot dot-${swatch.value}`} />
                  {swatch.label}
                </button>
              ))}
            </div>
          </div>

          <div className="modal-footer">
            <div className="modal-footer-right">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
                Close
              </button>
              <button type="submit" className="btn-primary" disabled={saving || !name.trim()}>
                {saving ? 'Adding…' : 'Add category'}
              </button>
            </div>
          </div>
        </form>

        {customCategories.length > 0 && (
          <div className="custom-cat-list">
            <p className="section-heading" style={{ marginBottom: '8px' }}>
              Your custom categories
            </p>
            {customCategories.map((cat) => (
              <div key={cat.id} className="custom-cat-item">
                <span className="custom-cat-name">
                  <span className={`cat-dot dot-${cat.color}`} />
                  {cat.name}
                </span>
                <button
                  type="button"
                  className="btn-danger-ghost"
                  onClick={() => onDelete(cat)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
