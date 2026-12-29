import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useNavigate } from 'react-router'

import { toast } from '@/components/ui'
import { useNoteMutations } from '@/features/notes'
import { useTimeZone } from '@/features/profile'
import { useSpaces } from '@/features/workspaces'
import { localDateKey } from '@/lib/dates'
import { useRows } from '@/lib/sync/useRows'
import { useNow } from '@/lib/useNow'

import {
  fetchSavedLinks,
  insertSavedLink,
  libraryKey,
  newLinkRow,
  type NewSavedLink,
  patchSavedLink,
  type SavedLinkPatch,
} from './api'
import { sameLink } from './links'
import { mediumIn, pileOf, positionAt, shelfOf, shortcutsOf, suggestionsOf } from './pile'
import { type LinkKind, type SavedLink } from './types'
import { MEDIA } from './words'

/** Uma cópia guardada no aparelho antes de "O que ficou?" existir ainda não traz a linha. */
const withLine = (links: SavedLink[]) =>
  links.map((link) =>
    (link.takeaway as string | undefined) === undefined ? { ...link, takeaway: '' } : link,
  )
export const useSavedLinks = () =>
  useQuery({ queryKey: libraryKey, queryFn: fetchSavedLinks, select: withLine })

/** A biblioteca do espaço escolhido, pronta para a tela e para o dashboard. */
export function useLibraryOverview() {
  const timeZone = useTimeZone()
  const today = localDateKey(useNow(), timeZone)
  const query = useSavedLinks()
  const { spaces, inScope, filtered, home } = useSpaces()

  const lists = useMemo(() => {
    const links = (query.data ?? []).filter((link) => !link.deleted_at && inScope(link))
    const pile = pileOf(links)
    return {
      links,
      pile,
      /** As sugestões de hoje, na ordem: a primeira é a do dia. */
      suggestions: suggestionsOf(pile, today, timeZone),
      shortcuts: shortcutsOf(links),
      shelf: shelfOf(links, timeZone),
    }
  }, [inScope, query.data, timeZone, today])

  return {
    ...lists,
    spaces,
    home,
    filtered,
    today,
    timeZone,
    isPending: query.isPending,
    isError: query.isError && !query.data,
    refetch: () => void query.refetch(),
  }
}
export type LibraryOverview = ReturnType<typeof useLibraryOverview>

export type LinkDraft = Pick<SavedLink, 'url' | 'title' | 'workspace_id' | 'kind'> &
  Partial<Pick<SavedLink, 'notes'>>

/** O link como o editor de notas o escreve. */
const asMarkdown = ({ title, url }: SavedLink) =>
  `[${title.replace(/[[\]\\]/g, '\\$&')}](${url.replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'))})`

/** O que se faz com um link. Tudo aparece na hora e volta com "Desfazer". */
export function useLibraryActions() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const notes = useNoteMutations()
  const { create, update } = useRows<SavedLink, NewSavedLink, SavedLinkPatch>({
    key: libraryKey,
    toRow: newLinkRow,
    insert: insertSavedLink,
    patch: patchSavedLink,
  })
  const now = () => new Date().toISOString()
  const patch = (id: string, change: SavedLinkPatch) => update.mutate({ id, patch: change })
  const all = () => (queryClient.getQueryData<SavedLink[]>(libraryKey) ?? []).filter((l) => !l.deleted_at)

  /** Guarda. O que já existe não se repete: a pessoa é avisada, e `undo` só vem no que é novo. */
  function add(draft: LinkDraft): { id: string; undo?: () => void } {
    const twin = all().find((l) => l.kind === draft.kind && sameLink(l.url, draft.url))
    if (twin) {
      if (twin.read_at) {
        patch(twin.id, { read_at: null })
        toast({
          message: 'Você já leu esse. Voltou para a banca',
          detail: twin.title,
          action: { label: 'Desfazer', onClick: () => patch(twin.id, { read_at: twin.read_at }) },
        })
      } else
        toast({
          message: twin.kind === 'read' ? 'Esse link já está na banca' : 'Esse atalho já existe',
          detail: twin.title,
        })
      return { id: twin.id }
    }
    const id = crypto.randomUUID()
    // O atalho novo vai para o fim da fila.
    const position = draft.kind === 'shortcut' ? (shortcutsOf(all()).at(-1)?.position ?? 0) + 1 : 0
    create.mutate({ id, ...draft, position })
    return { id, undo: () => patch(id, { deleted_at: now() }) }
  }

  return {
    add,
    edit: (link: SavedLink, change: SavedLinkPatch) => patch(link.id, change),
    /** Mudar de jeito: o atalho não tem data de leitura e entra no fim da fila. */
    turnInto: (kind: LinkKind): SavedLinkPatch =>
      kind === 'shortcut'
        ? { kind, read_at: null, position: (shortcutsOf(all()).at(-1)?.position ?? 0) + 1 }
        : { kind },
    /** `among` são os atalhos à vista: com um espaço escolhido, a posição vale entre eles. */
    move: (link: SavedLink, among: SavedLink[], index: number) =>
      patch(link.id, { position: positionAt(among, link.id, index) }),
    /** Já li, já vi ou já ouvi: vai para a estante sem aviso, porque a tela ainda pergunta o que ficou. */
    finish: (link: SavedLink) => patch(link.id, { read_at: now() }),
    unfinish: (link: SavedLink) => patch(link.id, { read_at: null }),
    /** Guarda a linha sem dizer nada; quem avisa é a tela. */
    note: (link: SavedLink, takeaway: string) => patch(link.id, { takeaway: takeaway.trim() }),
    /** `link` é como ele estava antes de ir para a estante. */
    shelved(link: SavedLink) {
      toast({
        tone: 'success',
        message: 'Na estante',
        detail: link.title,
        action: {
          label: 'Desfazer',
          onClick: () => patch(link.id, { read_at: null, takeaway: link.takeaway }),
        },
      })
    },
    /** Marcar como lido fora da Biblioteca: o aviso oferece escrever o que ficou. */
    read(link: SavedLink) {
      patch(link.id, { read_at: now() })
      toast({
        tone: 'success',
        message: MEDIA[mediumIn(link)].done,
        detail: link.title,
        actions: [
          { label: 'Desfazer', onClick: () => patch(link.id, { read_at: null }) },
          { label: 'O que ficou?', onClick: () => void navigate(`/biblioteca?linha=${link.id}`) },
        ],
      })
    },
    /** Uma linha não basta: abre uma nota com o link dentro. */
    openNote(link: SavedLink, line: string) {
      const id = crypto.randomUUID()
      const text = line.trim()
      notes.create.mutate({
        id,
        workspace_id: link.workspace_id,
        title: link.title,
        content: `${asMarkdown(link)}\n\n${text ? `${text}\n\n` : ''}`,
      })
      void navigate(`/anotacoes/${id}`)
    },
    back(link: SavedLink) {
      patch(link.id, { read_at: null })
      toast({
        message: 'De volta à banca',
        detail: link.title,
        action: { label: 'Desfazer', onClick: () => patch(link.id, { read_at: link.read_at }) },
      })
    },
    discard(link: SavedLink) {
      patch(link.id, { deleted_at: now() })
      toast({
        message: 'Na lixeira por 30 dias',
        detail: link.title,
        action: { label: 'Desfazer', onClick: () => patch(link.id, { deleted_at: null }) },
      })
    },
  }
}
export type LibraryActions = ReturnType<typeof useLibraryActions>
