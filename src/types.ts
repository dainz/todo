export type Priority = 'high' | 'normal' | 'low';

export type CategoryColor =
  | 'terracotta'
  | 'sage'
  | 'slate'
  | 'amber'
  | 'cobalt'
  | 'plum';

export interface TodoItem {
  id: string;
  title: string;
  notes: string;
  category: string;
  priority: Priority;
  completed: boolean;
  dueDate: string;
  ownerId: string;
  createdAt: number;
  updatedAt: number;
  completedAt: number;
}

export interface CustomCategory {
  id: string;
  name: string;
  color: CategoryColor;
  ownerId: string;
  createdAt: number;
}

export interface CategoryOption {
  name: string;
  color: CategoryColor;
  builtIn: boolean;
  id?: string;
}

export const BUILT_IN_CATEGORIES: CategoryOption[] = [
  { name: 'Work', color: 'cobalt', builtIn: true },
  { name: 'Personal', color: 'sage', builtIn: true },
];

export const CATEGORY_COLORS: { value: CategoryColor; label: string }[] = [
  { value: 'cobalt', label: 'Cobalt' },
  { value: 'sage', label: 'Sage' },
  { value: 'terracotta', label: 'Terracotta' },
  { value: 'amber', label: 'Amber' },
  { value: 'plum', label: 'Plum' },
  { value: 'slate', label: 'Slate' },
];

export const LIMITS = {
  TITLE_MAX: 200,
  NOTES_MAX: 1000,
  CATEGORY_MAX: 40,
} as const;

export const DUE_DATE_PATTERN = /^([0-9]{4}-[0-9]{2}-[0-9]{2})?$/;
