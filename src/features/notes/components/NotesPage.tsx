import { useIsMutating } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'

import { Button, ErrorState, Pane, Skeleton } from '@/components/ui'

import { useNoteMutations } from '../hooks'
import { useNotesData } from '../useNotesData'
import { createWallMemory } from '../wall-memory'
import { nameOf } from '../wall'
import { BackToWall } from './parts'
import { Wall } from './Wall'

// O editor (TipTap) é pesado: só carrega depois que o mural já está na tela.
const loadNotePage = () => import('./NotePage')
const NotePage = lazy(() => loadNotePage().then((module) => ({ default: module.NotePage })))

/** Anotações: o mural de folhas ou, com uma nota no endereço, a página dela. */
export function NotesPage() {
  const { noteId } = useParams()
  const [params] = useSearchParams()
  const { failed, loading, matches, homeSpace, retry, ...data } = useNotesData()
  const { restore } = useNoteMutations()
  const creating = useIsMutating({ mutationKey: ['notes', 'create'] }) > 0
  // A busca e o lugar no mural continuam quando se volta de uma nota.
  const [query, setQuery] = useState('')
  const [memory] = useState(createWallMemory)
  useEffect(() => {
    if (noteId) memory.open(noteId)
  }, [memory, noteId])
  useEffect(() => {
    // Sem conexão, tudo bem: ela é buscada de novo quando a nota abrir.
    const timer = setTimeout(() => void loadNotePage().catch(() => {}), 300)
    return () => clearTimeout(timer)
  }, [])

  const wall = `/anotacoes${params.size ? `?${params.toString()}` : ''}`

  if (failed)
    return (
      <>
        <Title />
        <Pane>
          <ErrorState
            title="Não deu para carregar suas anotações"
            description="Confira a conexão e tente de novo."
            onRetry={retry}
          />
        </Pane>
      </>
    )
  const note = data.notes.find((n) => n.id === noteId)
  if (noteId && !note && (loading || creating)) return <LoadingNote wall={wall} />
  if (loading) return <LoadingWall />
  if (!noteId)
    return (
      <Wall
        data={data}
        matches={matches}
        homeSpace={homeSpace}
        query={query}
        onQuery={setQuery}
        memory={memory}
      />
    )
  if (!note || note.deleted_at)
    return (
      <>
        <BackToWall to={wall} />
        <Pane className="items-center! gap-3! px-6! py-16! text-center">
          <h1 className="m-0 font-display text-[22px] font-semibold tracking-[-0.02em]">
            {note ? nameOf(note) : 'Anotação não encontrada'}
          </h1>
          <p className="m-0 text-[15px] text-fg-2">
            {note
              ? 'Esta anotação está na lixeira.'
              : 'Ela pode ser de um espaço arquivado, ou o link está incompleto.'}
          </p>
          {note ? (
            <Button onClick={() => restore(note)}>Restaurar</Button>
          ) : (
            <Link
              to="/anotacoes"
              className="flex min-h-11 items-center rounded-item px-2 text-[14px] font-medium text-link focus-visible:shadow-focus"
            >
              Ver o mural
            </Link>
          )}
        </Pane>
      </>
    )
  return (
    <Suspense fallback={<LoadingNote wall={wall} />}>
      <NotePage key={note.id} note={note} data={data} wall={wall} />
    </Suspense>
  )
}

const Title = () => (
  <header className="flex min-h-[46px] items-center px-1 pt-1.5">
    <h1 className="m-0 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] md:text-[36px]">
      Anotações
    </h1>
  </header>
)

/** As folhas no lugar em que vão ficar. */
const LoadingWall = () => (
  <>
    <Title />
    <div
      role="group"
      aria-label="Carregando anotações"
      aria-busy="true"
      className="grid grid-cols-2 gap-2.5 md:auto-rows-[236px] md:grid-cols-3 md:gap-4 min-[83.25rem]:grid-cols-4"
    >
      <Skeleton className="h-full rounded-[20px] max-md:hidden" />
      <Skeleton className="col-span-2 h-full rounded-[20px] max-md:h-[216px]" />
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-full rounded-[20px] max-md:h-[204px]" />
      ))}
    </div>
  </>
)

const LoadingNote = ({ wall }: { wall: string }) => (
  <>
    <BackToWall to={wall} />
    <div role="group" aria-label="Abrindo anotação" aria-busy="true">
      <Pane
        as="div"
        style={{ viewTransitionName: 'folha' }}
        className="min-h-[420px] gap-5! p-6! md:min-h-[740px] md:p-14!"
      >
        <h1 className="sr-only">Anotação</h1>
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </Pane>
    </div>
  </>
)
