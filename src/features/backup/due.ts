import { type BackupMemory } from '@/features/profile'

/** Depois disso, a revisão da semana lembra. */
export const REMIND_AFTER = 30
const DAY = 86_400_000

/**
 * Há quantos dias está a última cópia, quando já passou do prazo. Sem cópia nenhuma, `never`, mas só
 * depois de um mês de uso: antes disso não há o que cobrar.
 */
export function overdue(memory: BackupMemory, since: string | undefined, now: Date): number | 'never' | null {
  const from = memory.at ?? since
  if (!from) return null
  const days = Math.floor((now.getTime() - Date.parse(from)) / DAY)
  if (!(days > REMIND_AFTER)) return null
  return memory.at ? days : 'never'
}
