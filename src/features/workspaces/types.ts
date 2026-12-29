import { type Tables } from '@/lib/database.types'

export type Workspace = Tables<'workspaces'>

/** Cores da identidade (tokens.css). O banco só aceita estas. */
export const WORKSPACE_COLORS = ['cyan', 'blue', 'violet', 'magenta'] as const
export type WorkspaceColor = (typeof WORKSPACE_COLORS)[number]

export const WORKSPACE_ICONS = ['home', 'briefcase', 'code', 'book', 'heart', 'star'] as const
export type WorkspaceIcon = (typeof WORKSPACE_ICONS)[number]

/** "Todos" ou o id de um espaço. */
export type WorkspaceFilter = 'all' | string

/** O que um espaço tem dentro: tarefas abertas, projetos em uso e notas. */
export type WorkspaceContents = { tasks: number; projects: number; notes: number }
