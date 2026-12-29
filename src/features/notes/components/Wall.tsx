import { useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { Button, clearToasts, IconChevronRight, IconPlus, isCalm, quietButton, toast } from '@/components/ui'
import { WorkspaceFilter } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { readSheet } from '../blocks'
import { tagsOf, useFolderMutations, useNoteMutations } from '../hooks'
import { type Note, type NoteFolder } from '../types'
import { type NotesData } from '../useNotesData'
import { useNoteTasks } from '../useNoteTasks'
import { finds, isBlank, looseNotes, nameOf, passes, upperFirst, type WallFilter } from '../wall'
import { type WallMemory } from '../wall-memory'
import { BlankSheet } from './BlankSheet'
import { FirstNote } from './FirstNote'
import { FolderCard } from './FolderCard'
import { LooseHero } from './LooseHero'
import { NoteSheet } from './NoteSheet'
import { Dot } from './parts'
import { WallFilters } from './WallFilters'
import { WhenCard } from './WhenCard'

type Props = {
  data: NotesData
  matches: (workspaceId: string) => boolean
  homeSpace: string | undefined
  query: string
  onQuery: (query: string) => void
  memory: WallMemory
}

/** O mural: o que ficou só nas notas, a folha em branco e as notas mexidas por último primeiro. */
export function Wall({ data, matches, homeSpace, query, onQuery, memory }: Props) {
  const { spaces, folders, find, clock } = data
  const wide = useMediaQuery('(min-width: 768px)')
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { create, update, restore, star } = useNoteMutations()
  const folderMutations = useFolderMutations()
  const { turnClosed } = useNoteTasks(clock)
  const [fresh, setFresh] = useState<string | null>(null)
  const [when, setWhen] = useState<string | null>(null)
  const [folderCard, setFolderCard] = useState<{ folder: NoteFolder | null } | null>(null)
  const folderAnchor = useRef<HTMLElement | null>(null)

  // De volta de uma nota: o mural está onde ficou, com o foco na folha dela.
  useLayoutEffect(() => {
    const page = document.documentElement
    const place = memory.back()
    if (place) {
      page.scrollTop = place.top
      const sheet = document.querySelector<HTMLElement>(`[data-sheet="${place.noteId}"] h2 a`)
      sheet?.focus({ preventScroll: true })
    }
    return () => memory.leave(page.scrollTop)
  }, [memory])

  const all = data.notes.filter((n) => matches(n.workspace_id))
  const alive = all.filter((n) => !n.deleted_at)
  const trashed = all.filter((n) => n.deleted_at && !isBlank(n))
  const here = [...folders.values()].filter((f) => matches(f.workspace_id))
  const tags = tagsOf(alive)

  const folder = here.find((f) => f.id === params.get('pasta'))
  const tag = params.get('etiqueta')
  const filter: WallFilter = folder
    ? { kind: 'folder', id: folder.id }
    : tag
      ? { kind: 'tag', tag }
      : params.get('ver') === 'favoritas'
        ? { kind: 'favorites' }
        : { kind: 'all' }
  const searching = query.trim() !== ''
  const listed = alive.filter((n) => passes(n, filter) && finds(n, query))

  const search = params.size ? `?${params.toString()}` : ''
  const linkTo = (note: Pick<Note, 'id'>) => `/anotacoes/${note.id}${search}`

  function show(next: WallFilter) {
    setParams(
      next.kind === 'folder'
        ? { pasta: next.id }
        : next.kind === 'tag'
          ? { etiqueta: next.tag }
          : next.kind === 'favorites'
            ? { ver: 'favoritas' }
            : {},
    )
  }

  /** Nasce onde o filtro está: na pasta, com a etiqueta ou entre as favoritas. */
  function add(note: { title: string; content: string }): string | undefined {
    const workspace_id = folder?.workspace_id ?? homeSpace
    if (!workspace_id) return undefined
    const id = crypto.randomUUID()
    create.mutate({
      id,
      workspace_id,
      ...note,
      folder_id: folder?.id ?? null,
      tags: filter.kind === 'tag' ? [filter.tag] : [],
      favorite: filter.kind === 'favorites',
    })
    return id
  }

  function open(text: string) {
    clearToasts()
    const id = add(readSheet(text))
    if (id) void navigate(linkTo({ id }), { viewTransition: !isCalm() })
  }

  function keep(text: string) {
    const id = add(readSheet(text))
    if (!id) return
    setFresh(id)
    toast({
      message: 'Nota guardada.',
      action: {
        label: 'Desfazer',
        onClick: () => update.mutate({ id, patch: { deleted_at: new Date().toISOString() } }),
      },
    })
  }

  const header = (
    <header className="flex min-h-[46px] items-center gap-3 px-1 pt-1.5">
      <h1 className="m-0 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] md:text-[36px]">
        Anotações{' '}
        {alive.length ? <span className="font-medium text-fg-3 tabular">{alive.length}</span> : null}
      </h1>
      {alive.length ? (
        <Button variant="glass" className="ml-auto" onClick={() => open('')}>
          <IconPlus size={16} />
          Nota
        </Button>
      ) : null}
    </header>
  )
  const trash = searching ? null : (
    <Trash
      notes={trashed}
      data={data}
      startOpen={params.get('ver') === 'lixeira'}
      onRestore={(note) => restore(note)}
    />
  )

  if (!alive.length)
    return (
      <>
        {header}
        <WorkspaceFilter className="lg:hidden" />
        <FirstNote
          key={homeSpace}
          space={data.notes.some((n) => !n.deleted_at) ? spaces.get(homeSpace ?? '')?.name : undefined}
          onKeep={keep}
          onOpen={open}
        />
        {trash}
      </>
    )

  const blank = (
    <BlankSheet
      low={!wide}
      hint={folder ? `Vai para ${folder.name}` : wide ? 'Salva sozinha' : 'A primeira linha é o título'}
      placeholder={wide ? 'Escreva aqui. A primeira linha vira o título.' : 'Escreva uma nota'}
      onKeep={keep}
      onOpen={open}
    />
  )
  const title = query.trim()
  return (
    <>
      {header}
      <WorkspaceFilter className="lg:hidden" />
      {wide ? null : blank}
      <LooseHero
        notes={looseNotes(alive, find, clock)}
        linkTo={linkTo}
        onTurn={(note, item) => turnClosed(note, [item], setWhen)}
      />
      <WallFilters
        query={query}
        onQuery={onQuery}
        filter={filter}
        onFilter={show}
        counts={{
          all: alive.length,
          favorites: alive.filter((n) => n.favorite).length,
          folder: (id) => alive.filter((n) => n.folder_id === id).length,
        }}
        folders={here}
        spaces={spaces}
        tags={tags}
        onFolderCard={(target, from) => {
          clearToasts()
          folderAnchor.current = from
          setFolderCard({ folder: target })
        }}
      />
      <p role="status" className="sr-only">
        {searching ? (listed.length === 1 ? '1 nota' : `${listed.length} notas`) : ''}
      </p>
      {searching && !listed.length ? (
        <div className="flex flex-col items-center gap-1 px-4 py-14 text-center text-[15px] text-fg-2">
          <p className="m-0 font-semibold text-fg-1">Nada com “{title}”</p>
          <p className="m-0">A busca olha o título, o texto e as etiquetas.</p>
          {title.startsWith('#') ? null : (
            <Button
              variant="glass"
              className="mt-3"
              onClick={() => {
                onQuery('')
                open(upperFirst(title))
              }}
            >
              <IconPlus size={16} />
              Criar uma nota com esse título
            </Button>
          )}
        </div>
      ) : (
        <section
          aria-label="Mural"
          className="grid grid-cols-2 gap-2.5 md:auto-rows-[236px] md:grid-cols-3 md:gap-4 min-[83.25rem]:grid-cols-4"
        >
          {wide && !searching ? blank : null}
          {listed.map((note, i) => (
            <NoteSheet
              key={note.id}
              note={note}
              data={data}
              to={linkTo(note)}
              query={query}
              big={i === 0 && filter.kind === 'all' && !searching}
              fresh={note.id === fresh}
              onStar={() => star(note)}
            />
          ))}
          {listed.length ? null : (
            <p className="col-span-full m-0 px-1 py-6 text-[15px] text-fg-2 md:col-span-2 md:self-center md:px-4">
              Nenhuma nota aqui ainda. O que você escrever na folha entra{' '}
              {folder ? `em ${folder.name}` : filter.kind === 'tag' ? `com #${filter.tag}` : 'nas favoritas'}.
            </p>
          )}
        </section>
      )}
      {trash}

      <FolderCard
        target={folderCard}
        anchor={folderAnchor}
        spaces={[...spaces.values()]}
        space={homeSpace}
        onClose={() => setFolderCard(null)}
        onSave={(target, name, workspace_id) => {
          setFolderCard(null)
          if (target) return folderMutations.rename(target, name)
          const id = crypto.randomUUID()
          folderMutations.create.mutate({ id, workspace_id, name, position: Date.now() })
          show({ kind: 'folder', id })
        }}
        onRemove={(target) => {
          setFolderCard(null)
          show({ kind: 'all' })
          folderMutations.remove(target)
        }}
      />
      <WhenCard taskId={when} clock={clock} onClose={() => setWhen(null)} />
    </>
  )
}

/** O que foi para a lixeira. Fica recolhido no fim, e volta com um toque. */
function Trash({
  notes,
  data,
  startOpen,
  onRestore,
}: {
  notes: Note[]
  data: NotesData
  startOpen: boolean
  onRestore: (note: Note) => void
}) {
  const [open, setOpen] = useState(startOpen)
  if (!notes.length) return null
  return (
    <section aria-label="Lixeira" className="mt-3 flex flex-col gap-1 px-1 md:px-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-item border-0 bg-transparent pr-2.5 text-[14px] font-medium text-fg-2 hover:text-fg-1 focus-visible:shadow-focus"
      >
        <IconChevronRight size={16} className={cn('transition-transform', open && 'rotate-90')} />
        Na lixeira <span className="font-normal text-fg-3 tabular">{notes.length}</span>
      </button>
      {open ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {notes.map((note) => (
            <li
              key={note.id}
              className="flex min-h-12 items-center gap-3 border-t border-divider text-[14.5px] md:px-2"
            >
              <Dot className={data.spaces.get(note.workspace_id)?.dotClass ?? 'bg-fg-3'} />
              <span className="min-w-0 truncate">{nameOf(note)}</span>
              <Button variant="text" size="sm" className="ml-auto" onClick={() => onRestore(note)}>
                Restaurar <span className="sr-only">{nameOf(note)}</span>
              </Button>
            </li>
          ))}
          <li className="border-t border-divider pt-1">
            <Link to="/lixeira" className={quietButton}>
              Ver a lixeira inteira
            </Link>
          </li>
        </ul>
      ) : null}
    </section>
  )
}
