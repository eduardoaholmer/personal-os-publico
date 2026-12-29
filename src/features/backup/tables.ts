import { type ModuleId } from '@/components/modules'

/** Tudo o que vai na cópia, com quem é citado antes de quem cita: a volta grava nesta ordem. */
export const TABLES = [
  { name: 'workspaces', module: 'spaces' },
  { name: 'study_courses', module: 'studies' },
  { name: 'projects', module: 'projects' },
  { name: 'milestones', module: 'projects' },
  { name: 'project_decisions', module: 'projects' },
  { name: 'tasks', module: 'tasks' },
  { name: 'saved_views', module: 'tasks' },
  { name: 'events', module: 'calendar' },
  { name: 'note_folders', module: 'notes' },
  { name: 'notes', module: 'notes' },
  { name: 'ideas', module: 'ideas' },
  { name: 'saved_links', module: 'library' },
  { name: 'habits', module: 'habits' },
  { name: 'habit_logs', module: 'habits' },
  { name: 'goals', module: 'habits' },
  { name: 'workouts', module: 'workouts' },
  { name: 'workout_sessions', module: 'workouts' },
  { name: 'food_meals', module: 'food' },
  { name: 'food_dishes', module: 'food' },
  { name: 'food_items', module: 'food' },
  { name: 'food_entries', module: 'food' },
  { name: 'food_groceries', module: 'food' },
  { name: 'study_sessions', module: 'studies' },
  { name: 'project_files', module: 'files' },
  { name: 'entity_links', module: 'notes' },
  { name: 'widget_layouts', module: 'spaces' },
  { name: 'finance_accounts', module: 'finance' },
  { name: 'finance_categories', module: 'finance' },
  { name: 'finance_bills', module: 'finance' },
  { name: 'finance_entries', module: 'finance' },
] as const satisfies readonly { name: string; module: ModuleId }[]

export type TableName = (typeof TABLES)[number]['name']
export type Row = { id: string; [column: string]: unknown }
export type Rows = Partial<Record<TableName, Row[]>>

export const tablesOf = (module: ModuleId): TableName[] =>
  TABLES.filter((table) => table.module === module).map((table) => table.name)

/** Os doze ferrolhos da porta, na ordem do relógio. Os espaços vão sempre, com as tarefas. */
export const BOLTS = [
  'tasks',
  'calendar',
  'projects',
  'notes',
  'ideas',
  'library',
  'habits',
  'workouts',
  'food',
  'studies',
  'finance',
  'files',
] as const satisfies readonly ModuleId[]
export type Bolt = (typeof BOLTS)[number]
