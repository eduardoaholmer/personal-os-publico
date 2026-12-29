import { type Tables } from '@/lib/database.types'
import { type LinkMedium } from '@/lib/web-links'

/** Para ler, na banca; ou um atalho, na fileira do alto. */
export type LinkKind = 'read' | 'shortcut'
/** `medium` só vem quando a pessoa trocou o tipo que o endereço conta. */
export type SavedLink = Omit<Tables<'saved_links'>, 'kind' | 'medium'> & {
  kind: LinkKind
  medium: LinkMedium | null
}
