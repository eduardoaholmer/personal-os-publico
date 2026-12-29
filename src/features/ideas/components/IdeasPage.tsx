import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import { Button, Chip, ErrorState, IconClose, Pane, Sheet, toast } from '@/components/ui'
import { WorkspaceFilter } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { useFocusKeeper } from '@/lib/useFocusKeeper'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useStickyTop } from '@/lib/useStickyTop'

import { type IdeaOverview, useIdeaActions, useIdeaOverview } from '../hooks'
import { type Filter, filtersOf, QUIET_DAYS } from '../line'
import { type Idea } from '../types'
import { quietText } from '../words'
import { Camera } from './Camera'
import { Clothesline, EmptyLine } from './Clothesline'
import { Film } from './Film'
import { type Drafts, Hand } from './Hand'
import { IdeaSheet } from './IdeaSheet'
import { Photo } from './parts'

/** Ideias: a câmera guarda, o varal mostra, e a foto na mão se revela com três respostas. */
export function IdeasPage() {
  const overview = useIdeaOverview()
  const actions = useIdeaActions()
  const wide = useMediaQuery('(min-width: 1024px)')
  const refocus = useFocusKeeper()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>('all')
  const [fresh, setFresh] = useState<string | null>(null)
  const [shots, setShots] = useState(0)
  const [editing, setEditing] = useState(false)
  const [drafts, setDrafts] = useState<Drafts>({})
  const field = useRef<HTMLInputElement>(null)
  const slot = useRef<HTMLSpanElement>(null)
  const { open, stuck, became, home, filtered } = overview
  const chosen = open.find((idea) => idea.id === params.get('ideia'))
  // No computador há sempre uma foto na mão; no celular, só a que a pessoa abriu.
  const hand = chosen ?? (wide ? overview.next : undefined)
  const close = () => setParams({}, { replace: true })
  const keep = () => {
    if (hand && !chosen) setParams({ ideia: hand.id }, { replace: true })
  }

  // "Nova ideia" no ⌘K abre com o cursor no campo.
  const wanted = params.get('nova') === '1'
  useEffect(() => {
    if (!wanted) return
    field.current?.focus()
    setParams({}, { replace: true })
  }, [wanted, setParams])

  function add(title: string) {
    if (!home) return
    // A foto nova vai para o varal sem tirar da mão a que está sendo pensada.
    keep()
    setFilter('all')
    setFresh(actions.add(title, home.id))
    setShots((n) => n + 1)
    toast({ message: 'Guardada no varal', detail: home.name })
  }

  const filters = filtersOf(open, stuck, filter)
  const inHand = (idea: Idea) => (
    <Hand
      key={idea.id}
      idea={idea}
      overview={overview}
      actions={actions}
      drafts={drafts}
      onDraft={(key, text) => setDrafts((all) => ({ ...all, [key]: text }))}
      onTouch={keep}
      onLeave={() => {
        refocus('[data-print]')
        close()
      }}
      onEdit={() => setEditing(true)}
    />
  )

  return (
    <>
      <header className="flex min-h-[46px] items-center px-1 pt-1.5">
        <h1 className="m-0 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] md:text-[36px]">
          Ideias
        </h1>
      </header>
      <WorkspaceFilter className="lg:hidden" />
      <div
        className={cn(
          'grid items-start gap-5',
          wide && hand && 'grid-cols-[minmax(0,1fr)_340px] min-[83.2rem]:grid-cols-[minmax(0,1fr)_372px]',
        )}
      >
        <div className="flex min-w-0 flex-col gap-4">
          <Camera overview={overview} shots={shots} field={field} slot={slot} onAdd={add} />
          {overview.isError ? (
            <Pane>
              <ErrorState
                title="Não deu para carregar as ideias"
                description="O que você já anotou está salvo. Confira a conexão e tente de novo."
                onRetry={overview.refetch}
              />
            </Pane>
          ) : overview.isPending ? (
            <div role="group" aria-label="Carregando ideias" aria-busy="true">
              <EmptyLine />
            </div>
          ) : open.length ? (
            <>
              {!wide && stuck[0] ? (
                <Now idea={stuck[0]} overview={overview} onOpen={(id) => setParams({ ideia: id })} />
              ) : null}
              <div
                role="group"
                aria-label="Quais ideias"
                className="-mx-4 no-scrollbar flex gap-2 overflow-x-auto px-4 py-1 md:-mx-1 md:flex-wrap md:px-1"
              >
                {filters.map(({ id, label, ideas }) => (
                  <Chip key={id} pressed={filter === id} onClick={() => setFilter(id)}>
                    {label}
                    <span className="font-normal text-fg-3 tabular">{ideas.length}</span>
                  </Chip>
                ))}
              </div>
              <Clothesline
                key={filter}
                ideas={filters.find(({ id }) => id === filter)?.ideas ?? open}
                picked={wide ? hand?.id : undefined}
                overview={overview}
                limit={wide ? 12 : 8}
                fresh={fresh}
                slot={slot}
                empty={
                  filter === 'stuck'
                    ? `Nenhuma parada. Depois de ${QUIET_DAYS} dias sem mexer, ela aparece aqui.`
                    : 'Nenhuma nesta etapa.'
                }
                onOpen={(id) => setParams({ ideia: id }, { replace: wide })}
              />
            </>
          ) : (
            <EmptyLine>
              <div className="relative mx-auto flex max-w-[480px] flex-col gap-2.5 px-5 pt-[84px] text-center">
                <h2 className="m-0 font-display text-[24px] leading-tight font-semibold tracking-[-0.03em] text-balance md:text-[27px]">
                  {filtered
                    ? `Nenhuma ideia em ${filtered.name}`
                    : became.length
                      ? 'O varal está livre'
                      : 'A primeira cabe em uma linha'}
                </h2>
                <p className="m-0 text-[15.5px] leading-normal text-fg-2">
                  Escreva na câmera e aperte Enter. A foto sai escura e vai se revelando conforme você pensa
                  nela.
                </p>
              </div>
            </EmptyLine>
          )}
        </div>
        {wide && hand ? <Beside>{inHand(hand)}</Beside> : null}
      </div>
      <Film overview={overview} actions={actions} />
      {editing && hand ? (
        <IdeaSheet
          key={hand.id}
          idea={hand}
          overview={overview}
          actions={actions}
          onClose={() => setEditing(false)}
        />
      ) : !wide && hand ? (
        <Sheet open low onClose={close} label="Ideia">
          <div className="relative w-full overflow-y-auto rounded-t-[16px] md:rounded-widget">
            {inHand(hand)}
            <Button
              variant="icon"
              aria-label="Fechar"
              onClick={close}
              className="absolute! top-5 right-5 bg-cam-viewer/80!"
            >
              <IconClose />
            </Button>
          </div>
        </Sheet>
      ) : null}
    </>
  )
}

/** A foto na mão acompanha a rolagem ao lado do varal. */
function Beside({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLElement>(null)
  const top = useStickyTop(box)
  return (
    <aside ref={box} aria-label="Ideia aberta" className="sticky min-w-0" style={{ top }}>
      {children}
    </aside>
  )
}

/** Onde a mão não cabe ao lado: a que está parada há mais tempo, para pensar agora. */
function Now({
  idea,
  overview,
  onOpen,
}: {
  idea: Idea
  overview: IdeaOverview
  onOpen: (id: string) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(idea.id)}
      className="pane flex cursor-pointer items-center gap-4 border-0 px-4 py-3.5 text-left focus-visible:shadow-focus"
    >
      <span className="shrink-0 -rotate-2 rounded-[4px] p-[5px] print">
        <Photo
          idea={idea}
          space={overview.spaces.get(idea.workspace_id)}
          className="h-[78px] w-[97px] rounded-[2px]"
        />
      </span>
      <span className="flex min-w-0 flex-col gap-[3px] text-[13.5px] text-fg-2">
        <span className="line-clamp-3 font-display text-[17px] leading-[1.22] font-semibold tracking-[-0.02em] wrap-anywhere text-fg-1">
          {idea.title}
        </span>
        <span>
          <span className="font-semibold text-warning-fg">! Parada há {quietText(idea, overview)}.</span>{' '}
          Ainda vale a pena?
        </span>
      </span>
    </button>
  )
}
