import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  getStandaloneUrl,
  handleFirestoreError,
  isEmbeddedPreview,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  BUILT_IN_CATEGORIES,
  DUE_DATE_PATTERN,
  LIMITS,
  type CategoryColor,
  type CategoryOption,
  type CustomCategory,
  type Priority,
  type TodoItem,
} from './types';
import { TaskRow } from './components/TaskRow';
import { EditTaskModal } from './components/EditTaskModal';
import { AddCategoryModal } from './components/AddCategoryModal';

const PRIORITY_RANK: Record<Priority, number> = {
  high: 0,
  normal: 1,
  low: 2,
};

function getTodayLabel(): string {
  return new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

function getRelativeIsoDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

function getInitials(user: User): string {
  const source = user.displayName || user.email || '?';
  return source.trim().charAt(0).toUpperCase();
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Composer state
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [showNotes, setShowNotes] = useState(false);
  const [composerCategory, setComposerCategory] = useState('Work');
  const [priority, setPriority] = useState<Priority>('normal');
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // UI state
  const [showCompleted, setShowCompleted] = useState(true);
  const [editingTask, setEditingTask] = useState<TodoItem | null>(null);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [needsExternalBrowser, setNeedsExternalBrowser] = useState(false);
  const [themeMode, setThemeMode] = useState<'auto' | 'light' | 'dark'>('auto');

  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  // Sync manual theme override; 'auto' follows OS prefers-color-scheme
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'auto') {
      delete root.dataset.theme;
    } else {
      root.dataset.theme = themeMode;
    }
  }, [themeMode]);

  function cycleThemeMode() {
    setThemeMode((current) =>
      current === 'auto' ? 'dark' : current === 'dark' ? 'light' : 'auto'
    );
  }

  // Normalize 127.0.0.1 -> localhost on load
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.hostname === '127.0.0.1') {
      url.hostname = 'localhost';
      window.location.replace(url.toString());
    }
  }, []);

  // Close account menu when clicking outside
  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setShowAccountMenu(false);
      }
    }
    if (showAccountMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showAccountMenu]);

  // Auth listener + scoped Firestore subscriptions
  useEffect(() => {
    let unsubTodos: Unsubscribe | null = null;
    let unsubCats: Unsubscribe | null = null;

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      unsubTodos?.();
      unsubTodos = null;
      unsubCats?.();
      unsubCats = null;

      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setTodos([]);
        setCustomCategories([]);
        return;
      }

      setNeedsExternalBrowser(false);

      const todosQuery = query(
        collection(db, 'todos'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubTodos = onSnapshot(
        todosQuery,
        (snapshot) => {
          const items: TodoItem[] = snapshot.docs.map((docSnap) => {
            const data = docSnap.data();
            return {
              id: docSnap.id,
              title: String(data.title ?? ''),
              notes: String(data.notes ?? ''),
              category: String(data.category ?? 'Personal'),
              priority:
                data.priority === 'high' || data.priority === 'low'
                  ? data.priority
                  : 'normal',
              completed: Boolean(data.completed),
              dueDate: String(data.dueDate ?? ''),
              ownerId: String(data.ownerId ?? ''),
              createdAt: Number(data.createdAt ?? 0),
              updatedAt: Number(data.updatedAt ?? 0),
              completedAt: Number(data.completedAt ?? 0),
            };
          });
          setTodos(items);
        },
        (err) => {
          setErrorBanner('Could not sync tasks. Please check your connection and try reloading.');
          try {
            handleFirestoreError(err, OperationType.LIST, 'todos');
          } catch {
            // Error already logged as structured JSON
          }
        }
      );

      const categoriesQuery = query(
        collection(db, 'categories'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubCats = onSnapshot(
        categoriesQuery,
        (snapshot) => {
          const cats: CustomCategory[] = snapshot.docs
            .map((docSnap) => {
              const data = docSnap.data();
              return {
                id: docSnap.id,
                name: String(data.name ?? ''),
                color: (data.color as CategoryColor) || 'slate',
                ownerId: String(data.ownerId ?? ''),
                createdAt: Number(data.createdAt ?? 0),
              };
            })
            .sort((a, b) => a.createdAt - b.createdAt);
          setCustomCategories(cats);
        },
        (err) => {
          setErrorBanner('Could not sync custom categories.');
          try {
            handleFirestoreError(err, OperationType.LIST, 'categories');
          } catch {
            // Error already logged as structured JSON
          }
        }
      );
    });

    return () => {
      unsubTodos?.();
      unsubCats?.();
      unsubAuth();
    };
  }, []);

  const allCategories = useMemo<CategoryOption[]>(() => {
    const builtInLower = new Set(BUILT_IN_CATEGORIES.map((c) => c.name.toLowerCase()));
    const extras: CategoryOption[] = customCategories
      .filter((c) => !builtInLower.has(c.name.toLowerCase()))
      .map((c) => ({
        name: c.name,
        color: c.color,
        builtIn: false,
        id: c.id,
      }));
    return [...BUILT_IN_CATEGORIES, ...extras];
  }, [customCategories]);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, CategoryColor>();
    for (const cat of allCategories) {
      map.set(cat.name, cat.color);
    }
    return map;
  }, [allCategories]);

  // Keep composer default aligned when user switches category filter
  function handleSelectCategory(catName: string) {
    setSelectedCategory(catName);
    if (catName !== 'All') {
      setComposerCategory(catName);
    }
  }

  async function ensureSignedIn(): Promise<User | null> {
    if (auth.currentUser) return auth.currentUser;
    const result = await signInWithGoogle();
    if (result.needsExternalBrowser || isEmbeddedPreview()) {
      setNeedsExternalBrowser(true);
    }
    if (result.errorMessage) {
      setErrorBanner(result.errorMessage);
    } else {
      setErrorBanner(null);
    }
    return result.user;
  }

  async function handleSignInClick() {
    setErrorBanner(null);
    await ensureSignedIn();
  }

  async function handleAddTask(e: FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    const cleanDue = DUE_DATE_PATTERN.test(dueDate) ? dueDate : '';
    const cleanCategory = composerCategory.trim().slice(0, LIMITS.CATEGORY_MAX) || 'Work';

    setSubmitting(true);
    setErrorBanner(null);
    try {
      const signedInUser = await ensureSignedIn();
      if (!signedInUser) return;

      const now = Date.now();
      await addDoc(collection(db, 'todos'), {
        title: trimmedTitle.slice(0, LIMITS.TITLE_MAX),
        notes: notes.trim().slice(0, LIMITS.NOTES_MAX),
        category: cleanCategory,
        priority,
        completed: false,
        dueDate: cleanDue,
        ownerId: signedInUser.uid,
        createdAt: now,
        updatedAt: now,
        completedAt: 0,
      });

      setTitle('');
      setNotes('');
      setDueDate('');
      setPriority('normal');
      setShowNotes(false);
    } catch (err) {
      setErrorBanner('Could not save your task. Please try again.');
      try {
        handleFirestoreError(err, OperationType.CREATE, 'todos');
      } catch {
        // Logged
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleTask(task: TodoItem) {
    if (!auth.currentUser) return;
    const now = Math.max(Date.now(), task.updatedAt, task.createdAt);
    const nextCompleted = !task.completed;
    try {
      await updateDoc(doc(db, 'todos', task.id), {
        completed: nextCompleted,
        updatedAt: now,
        completedAt: nextCompleted ? now : 0,
      });
    } catch (err) {
      setErrorBanner('Could not update that task.');
      try {
        handleFirestoreError(err, OperationType.UPDATE, `todos/${task.id}`);
      } catch {
        // Logged
      }
    }
  }

  async function handleSaveEdit(
    task: TodoItem,
    updates: {
      title: string;
      notes: string;
      category: string;
      priority: Priority;
      dueDate: string;
    }
  ) {
    if (!auth.currentUser) return;
    const now = Math.max(Date.now(), task.updatedAt, task.createdAt);
    try {
      await updateDoc(doc(db, 'todos', task.id), {
        ...updates,
        updatedAt: now,
      });
    } catch (err) {
      setErrorBanner('Could not save changes to that task.');
      try {
        handleFirestoreError(err, OperationType.UPDATE, `todos/${task.id}`);
      } catch {
        // Logged
      }
    }
  }

  async function handleDeleteTask(task: TodoItem) {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'todos', task.id));
    } catch (err) {
      setErrorBanner('Could not delete that task.');
      try {
        handleFirestoreError(err, OperationType.DELETE, `todos/${task.id}`);
      } catch {
        // Logged
      }
    }
  }

  async function handleClearCompleted() {
    if (!auth.currentUser || completedTasks.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const item of completedTasks) {
        batch.delete(doc(db, 'todos', item.id));
      }
      await batch.commit();
    } catch (err) {
      setErrorBanner('Could not clear completed tasks.');
      try {
        handleFirestoreError(err, OperationType.DELETE, 'todos');
      } catch {
        // Logged
      }
    }
  }

  async function handleCreateCategory(name: string, color: CategoryColor) {
    const signedInUser = await ensureSignedIn();
    if (!signedInUser) return;
    try {
      await addDoc(collection(db, 'categories'), {
        name: name.trim().slice(0, LIMITS.CATEGORY_MAX),
        color,
        ownerId: signedInUser.uid,
        createdAt: Date.now(),
      });
      setSelectedCategory(name);
      setComposerCategory(name);
    } catch (err) {
      setErrorBanner('Could not add category.');
      try {
        handleFirestoreError(err, OperationType.CREATE, 'categories');
      } catch {
        // Logged
      }
    }
  }

  async function handleDeleteCategory(category: CustomCategory) {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'categories', category.id));
      if (selectedCategory === category.name) {
        setSelectedCategory('All');
      }
      if (composerCategory === category.name) {
        setComposerCategory('Work');
      }
    } catch (err) {
      setErrorBanner('Could not remove category.');
      try {
        handleFirestoreError(err, OperationType.DELETE, `categories/${category.id}`);
      } catch {
        // Logged
      }
    }
  }

  const openCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let totalOpen = 0;
    for (const item of todos) {
      if (!item.completed) {
        totalOpen += 1;
        counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
      }
    }
    counts.set('All', totalOpen);
    return counts;
  }, [todos]);

  const { activeTasks, completedTasks } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = todos.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) {
        return false;
      }
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.notes.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const active = filtered
      .filter((t) => !t.completed)
      .sort((a, b) => {
        const prioDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (prioDiff !== 0) return prioDiff;
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
          return a.dueDate.localeCompare(b.dueDate);
        }
        if (a.dueDate && !b.dueDate) return -1;
        if (!a.dueDate && b.dueDate) return 1;
        return b.createdAt - a.createdAt;
      });

    const completed = filtered
      .filter((t) => t.completed)
      .sort((a, b) => (b.completedAt || b.updatedAt) - (a.completedAt || a.updatedAt));

    return { activeTasks: active, completedTasks: completed };
  }, [todos, selectedCategory, searchQuery]);

  const showEmbeddedHint = needsExternalBrowser || (!user && isEmbeddedPreview());

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand-block">
          <h1>Ongoing</h1>
          <p className="date-subtitle">{getTodayLabel()}</p>
        </div>

        <div className="header-controls">
          <button
            id="theme-toggle-btn"
            type="button"
            className="btn-theme"
            onClick={cycleThemeMode}
            title={`Theme: ${themeMode === 'auto' ? 'Auto (system)' : themeMode === 'dark' ? 'Dark' : 'Light'}`}
            aria-label={`Switch theme (current: ${themeMode})`}
          >
            {themeMode === 'dark' ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            ) : themeMode === 'light' ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            ) : (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 3v18" />
                <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
              </svg>
            )}
          </button>

          <div className="auth-area" ref={accountMenuRef}>
            {authReady && !user && (
              <button
                id="sign-in-google-btn"
                type="button"
                className="btn-google"
                onClick={handleSignInClick}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z" />
                  <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.2 14.2c-.2-.7-.4-1.4-.4-2.2s.2-1.5.4-2.2V6.7H1.2C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l4-3.1Z" />
                  <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.1 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l4 3.1c1-2.9 3.6-5 6.8-5Z" />
                </svg>
                Sign in with Google
              </button>
            )}

            {user && (
              <>
                <button
                  id="account-menu-btn"
                  type="button"
                  className="user-chip"
                  onClick={() => setShowAccountMenu((v) => !v)}
                  aria-expanded={showAccountMenu}
                  aria-haspopup="menu"
                >
                  {user.photoURL ? (
                    <img
                      className="user-avatar"
                      src={user.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="user-avatar" aria-hidden="true">
                      {getInitials(user)}
                    </span>
                  )}
                  <span className="user-name">{user.displayName || user.email}</span>
                </button>

                {showAccountMenu && (
                  <div className="account-menu" role="menu">
                    <p className="account-menu-email">{user.email}</p>
                    <p className="account-sync-note">Synced across your devices</p>
                    <button
                      type="button"
                      className="btn-signout"
                      onClick={async () => {
                        setShowAccountMenu(false);
                        await signOutUser();
                      }}
                    >
                      Sign out
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      {errorBanner && (
        <div className="alert-banner" role="alert">
          <span>{errorBanner}</span>
          <div className="alert-actions">
            {showEmbeddedHint && (
              <a
                className="btn-link-pill"
                href={getStandaloneUrl()}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open in Browser to Sign In
              </a>
            )}
            <button
              type="button"
              className="btn-dismiss"
              onClick={() => setErrorBanner(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {!errorBanner && showEmbeddedHint && (
        <div className="alert-banner info" role="status">
          <span>Sign-in works best in a full browser window.</span>
          <a
            className="btn-link-pill"
            href={getStandaloneUrl()}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open in Browser to Sign In
          </a>
        </div>
      )}

      <nav className="category-rail-wrap" aria-label="Task categories">
        <div className="category-rail">
          <button
            type="button"
            className={`cat-pill${selectedCategory === 'All' ? ' active' : ''}`}
            onClick={() => handleSelectCategory('All')}
          >
            All
            <span className="cat-count">{openCounts.get('All') ?? 0}</span>
          </button>

          {allCategories.map((cat) => (
            <button
              key={cat.name}
              type="button"
              className={`cat-pill cat-pill-${cat.color}${selectedCategory === cat.name ? ' active' : ''}`}
              onClick={() => handleSelectCategory(cat.name)}
            >
              <span className={`cat-dot dot-${cat.color}`} />
              {cat.name}
              <span className="cat-count">{openCounts.get(cat.name) ?? 0}</span>
            </button>
          ))}
        </div>

        <button
          id="open-categories-btn"
          type="button"
          className="btn-add-cat"
          onClick={() => setShowCategoryModal(true)}
        >
          + Category
        </button>
      </nav>

      <main>
        <form className="composer-card" onSubmit={handleAddTask}>
          <div className="composer-main">
            <input
              id="new-task-input"
              className="composer-input"
              type="text"
              placeholder={
                selectedCategory === 'All'
                  ? 'Add a task…'
                  : `Add a ${selectedCategory.toLowerCase()} task…`
              }
              value={title}
              maxLength={LIMITS.TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              aria-label="New task title"
            />
            <button
              id="add-task-submit"
              type="submit"
              className="btn-primary"
              disabled={submitting || !title.trim()}
            >
              {submitting ? 'Adding…' : 'Add'}
            </button>
          </div>

          <div className="composer-toolbar">
            <select
              id="composer-category"
              className="chip-select"
              aria-label="Category"
              value={composerCategory}
              onChange={(e) => setComposerCategory(e.target.value)}
            >
              {allCategories.map((cat) => (
                <option key={cat.name} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              id="composer-priority"
              className="chip-select"
              aria-label="Priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
            >
              <option value="normal">Normal priority</option>
              <option value="high">High priority</option>
              <option value="low">Low priority</option>
            </select>

            <input
              id="composer-due-date"
              className="date-chip"
              type="date"
              aria-label="Due date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />

            {!dueDate && (
              <button
                type="button"
                className="btn-subtle-toggle"
                onClick={() => setDueDate(getRelativeIsoDate(0))}
              >
                Today
              </button>
            )}

            <button
              type="button"
              className={`btn-subtle-toggle${showNotes ? ' active' : ''}`}
              onClick={() => setShowNotes((v) => !v)}
            >
              {showNotes ? 'Hide notes' : '+ Notes'}
            </button>
          </div>

          {showNotes && (
            <textarea
              id="composer-notes"
              className="composer-notes"
              placeholder="Optional notes, context, or links…"
              value={notes}
              maxLength={LIMITS.NOTES_MAX}
              onChange={(e) => setNotes(e.target.value)}
            />
          )}

          {authReady && !user && (
            <p className="composer-hint">
              Add a task to sign in with Google and keep your list synced between your phone and computer.
            </p>
          )}
        </form>

        {(todos.length > 0 || searchQuery) && (
          <div className="list-controls">
            <h2 className="section-heading">
              {selectedCategory === 'All' ? 'Open tasks' : `${selectedCategory} tasks`} ·{' '}
              {activeTasks.length}
            </h2>
            <input
              id="search-tasks-input"
              type="search"
              className="search-input"
              placeholder="Search tasks…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search tasks"
            />
          </div>
        )}

        {activeTasks.length > 0 ? (
          <ul className="task-list">
            {activeTasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                categoryColor={categoryColorMap.get(task.category) ?? 'slate'}
                onToggle={handleToggleTask}
                onEdit={setEditingTask}
                onDelete={handleDeleteTask}
              />
            ))}
          </ul>
        ) : (
          <section className="empty-state">
            {!user && authReady ? (
              <>
                <h2>Your ongoing list, everywhere</h2>
                <p>
                  Organize Work, Personal, and custom categories in one place. Type a task above or sign in with Google to view your synced list.
                </p>
                <div className="empty-cta">
                  <button
                    type="button"
                    className="btn-google"
                    onClick={handleSignInClick}
                  >
                    Sign in with Google
                  </button>
                </div>
              </>
            ) : searchQuery ? (
              <>
                <h2>No matching tasks</h2>
                <p>Try a different search term or switch categories.</p>
              </>
            ) : (
              <>
                <h2>All clear{selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}</h2>
                <p>
                  Add your next task above whenever something comes up—it will stay synced on your phone and desktop.
                </p>
              </>
            )}
          </section>
        )}

        {completedTasks.length > 0 && (
          <section className="completed-section">
            <div className="completed-header">
              <button
                type="button"
                className="completed-toggle"
                onClick={() => setShowCompleted((v) => !v)}
                aria-expanded={showCompleted}
              >
                <span>{showCompleted ? '▾' : '▸'}</span>
                Completed · {completedTasks.length}
              </button>
              <button
                type="button"
                className="btn-clear-completed"
                onClick={handleClearCompleted}
              >
                Clear completed
              </button>
            </div>

            {showCompleted && (
              <ul className="task-list">
                {completedTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    categoryColor={categoryColorMap.get(task.category) ?? 'slate'}
                    onToggle={handleToggleTask}
                    onEdit={setEditingTask}
                    onDelete={handleDeleteTask}
                  />
                ))}
              </ul>
            )}
          </section>
        )}
      </main>

      {editingTask && (
        <EditTaskModal
          task={editingTask}
          categories={allCategories}
          onClose={() => setEditingTask(null)}
          onSave={handleSaveEdit}
          onDelete={handleDeleteTask}
        />
      )}

      {showCategoryModal && (
        <AddCategoryModal
          existingNames={allCategories.map((c) => c.name)}
          customCategories={customCategories}
          onClose={() => setShowCategoryModal(false)}
          onCreate={handleCreateCategory}
          onDelete={handleDeleteCategory}
        />
      )}
    </div>
  );
}
export default App;
