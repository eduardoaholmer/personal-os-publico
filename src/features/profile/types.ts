import { type Tables } from '@/lib/database.types'

export type Profile = Tables<'profiles'>

/** Preferências guardadas em profiles.preferences (jsonb). */
export type ProfilePreferences = {
  /** "system" segue o sistema; "reduced" força superfícies opacas e sem luz ambiente. */
  transparency?: 'system' | 'reduced'
  /** Quando o card de primeiro acesso foi dispensado. */
  onboarding_dismissed_at?: string
  /** Marcado pelo banco ao criar os espaços padrão. */
  workspaces_seeded_at?: string
  /** Agendas do Google escondidas no app. */
  gcal_hidden_calendar_ids?: string[]
  /** Agenda do Google onde o app cria eventos e tarefas (padrão: Família ou a principal). */
  gcal_target_calendar_id?: string
  /** Toda tarefa com horário vai para a agenda, salvo exceção na própria tarefa. */
  gcal_tasks_default?: boolean
  /** Meta do dia em Alimentação, digitada pela pessoa. */
  food_goal?: { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null }
  /** Alimentação sem calorias e macros: só plano e compras. */
  food_counts_hidden?: boolean
  /** Meta de estudo por semana, em minutos. */
  study_goal?: number | null
  /** De que horas a que horas o Calendário conta tempo livre, em minutos do dia. */
  day_window?: { start: number; end: number }
  /** A última cópia de segurança, pelo relógio do servidor, e o que ela leva além do resto. */
  backup?: BackupMemory
}

export type BackupMemory = {
  at?: string
  finance_at?: string
  files_at?: string
  finance?: boolean
  files?: boolean
}

export function preferencesOf(profile: Profile | undefined): ProfilePreferences {
  const value = profile?.preferences
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as ProfilePreferences) : {}
}
