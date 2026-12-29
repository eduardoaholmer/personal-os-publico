import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import { Button, ErrorState, IconClose, Pane, Sheet, Skeleton, toast } from '@/components/ui'
import { WorkspaceFilter } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { mediumOf } from '@/lib/web-links'
import { useFocusKeeper } from '@/lib/useFocusKeeper'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useOnLeave } from '@/lib/useOnLeave'
import { useStickyTop } from '@/lib/useStickyTop'

import { type LibraryOverview, useLibraryActions, useLibraryOverview, useSavedLinks } from '../hooks'
import { domainOf } from '../links'
import { suggestionFrom } from '../pile'
import { type SavedLink } from '../types'
import { MEDIA } from '../words'
import { Bookcase } from './Bookcase'
import { Cover } from './Cover'
import { Hand, Stamped } from './Hand'
import { LineSheet } from './LineSheet'
import { LinkSheet } from './LinkSheet'
import { Shortcuts } from './Shortcuts'
import { BareShelves, EmptyStand, Shelves, Stand, type StandFilter } from './Stand'

/** O link que acabou de ser lido, como ele era antes, e a linha que está sendo escrita. */
type Reading = { before: SavedLink; line: string }

/** Para onde vai o foco quando o link sai da mão: o próximo, a sugestão do celular ou o campo. */
const NEXT = ['[data-hand-open]', '[data-suggested]', '[aria-label="O que está na banca"] input']

/** Biblioteca: os atalhos no alto, a banca com uma capa por link, a sugestão do dia na mão e a estante. */
export function LibraryPage() {
  const overview = useLibraryOverview()
  const actions = useLibraryActions()
  const wide = useMediaQuery('(min-width: 1024px)')
  const refocus = useFocusKeeper()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<StandFilter>('all')
  const [skipped, setSkipped] = useState<string[]>([])
  const [reading, setReading] = useState<Reading | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  const [arrived, setArrived] = useState<string | null>(null)
  const [spine, setSpine] = useState<string | null>(null)
  const [turned, setTurned] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const saved = useSavedLinks()
  const { pile, links, suggestions, shelf, filtered } = overview

  const wantedId = params.get('livro')
  const suggested = suggestionFrom(suggestions, skipped)
  const chosen = pile.find((link) => link.id === wantedId)
  const stamped = reading ? links.find((link) => link.id === reading.before.id && link.read_at) : undefined
  // No computador há sempre uma capa na mão; no celular, só a que a pessoa abriu.
  const hand = stamped ?? chosen ?? (wide ? suggested : undefined)

  const sheet = params.get('editar')
  const edited = links.find((link) => link.id === sheet)
  const lined = saved.data?.find((link) => link.id === params.get('linha') && !link.deleted_at)
  const show = (id?: string) => setParams(id ? { livro: id } : {}, { replace: true })
  const open = (extra: Record<string, string>) =>
    setParams({ ...(chosen ? { livro: chosen.id } : {}), ...extra }, { replace: true })

  // "Salvar link" no ⌘K abre com o cursor no campo.
  const wanted = params.get('novo') === '1' && !overview.isPending
  useEffect(() => {
    if (!wanted) return
    field.current?.focus()
    setParams({}, { replace: true })
  }, [wanted, setParams])

  /** Fechar no meio da frase também guarda o que foi escrito. */
  function settle() {
    if (!reading) return
    const { before, line } = reading
    if (line.trim() !== before.takeaway) actions.note(before, line)
    setReading(null)
  }
  useOnLeave(() => {
    if (reading && reading.line.trim() !== reading.before.takeaway) actions.note(reading.before, reading.line)
  })

  function pick(id: string) {
    settle()
    setTurned(true)
    show(id)
  }
  function finish(link: SavedLink) {
    actions.finish(link)
    setReading({ before: link, line: link.takeaway })
  }
  /** Termina a pergunta: o link fica na estante, aberto nela, e a mão recebe a próxima sugestão. */
  function shelve(line: string) {
    if (!reading) return
    const { before } = reading
    if (line.trim() !== before.takeaway) actions.note(before, line)
    actions.shelved(before)
    setReading(null)
    setArrived(before.id)
    setSpine(before.id)
    setTurned(true)
    refocus(...NEXT)
    show(wide ? before.id : undefined)
  }

  const inHand = !hand ? null : stamped && reading ? (
    <Stamped
      key={`${hand.id}-lido`}
      link={stamped}
      line={reading.line}
      overview={overview}
      focus={wide}
      onLine={(line) => setReading({ ...reading, line })}
      onKeep={() => shelve(reading.line)}
      onSkip={() => shelve(reading.before.takeaway)}
      onNote={() => {
        settle()
        actions.openNote(stamped, reading.line)
      }}
      onNotYet={() => {
        actions.unfinish(stamped)
        setReading(null)
        refocus('[data-hand-open]')
        show(stamped.id)
      }}
    />
  ) : (
    <Hand
      key={hand.id}
      link={hand}
      suggested={hand.id === suggested?.id}
      turned={turned}
      overview={overview}
      onRead={() => finish(hand)}
      onDraw={
        pile.length > 1
          ? () => {
              const passed = [...skipped.filter((id) => id !== hand.id), hand.id]
              // Depois do último, a roda recomeça.
              const next = passed.length >= pile.length ? [hand.id] : passed
              setSkipped(next)
              setTurned(true)
              refocus('[data-hand-draw]')
              show(wide ? undefined : suggestionFrom(suggestions, next)?.id)
            }
          : undefined
      }
      onEdit={() => open({ editar: hand.id })}
      onDiscard={() => {
        actions.discard(hand)
        setTurned(true)
        refocus(...NEXT)
        show()
      }}
    />
  )

  return (
    <>
      <header className="flex min-h-[46px] items-center px-1 pt-1.5">
        <h1 className="m-0 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] md:text-[36px]">
          Biblioteca
        </h1>
      </header>
      <WorkspaceFilter className="lg:hidden" />
      {overview.isError ? null : overview.isPending ? (
        <div aria-hidden="true" className="flex gap-2.5 overflow-hidden pt-1 pb-3">
          {['w-32', 'w-40', 'w-28', 'w-36'].map((width) => (
            <Skeleton key={width} className={cn('h-[50px] shrink-0 rounded-[14px]', width)} />
          ))}
        </div>
      ) : (
        <Shortcuts
          overview={overview}
          onNew={() => open({ editar: 'atalho' })}
          onEdit={(id) => open({ editar: id })}
        />
      )}
      <div
        className={cn(
          'grid items-start gap-5',
          wide && hand && 'grid-cols-[minmax(0,1fr)_340px] min-[83.2rem]:grid-cols-[minmax(0,1fr)_372px]',
        )}
      >
        <div className="flex min-w-0 flex-col gap-4">
          {!wide && suggested ? <Today link={suggested} overview={overview} onOpen={pick} /> : null}
          <Stand
            overview={overview}
            field={field}
            onAdded={({ id, url, isNew }) => {
              settle()
              setFilter('all')
              setFresh(id)
              if (wide) pick(id)
              if (isNew) toast({ message: `Salvo ${MEDIA[mediumOf(url)].to}`, detail: overview.home?.name })
            }}
          >
            {overview.isError ? (
              <ErrorState
                title="Não deu para carregar a biblioteca"
                description="O que você já guardou está salvo. Confira a conexão e tente de novo."
                onRetry={overview.refetch}
              />
            ) : overview.isPending ? (
              <BareShelves />
            ) : pile.length ? (
              <Shelves
                key={filter}
                overview={overview}
                filter={filter}
                picked={wide ? hand?.id : undefined}
                fresh={fresh}
                limit={wide ? 3 : 4}
                onFilter={setFilter}
                onOpen={pick}
              />
            ) : (
              <EmptyStand
                title={
                  filtered
                    ? `Nada na banca em ${filtered.name}`
                    : shelf.length
                      ? 'Tudo lido'
                      : 'A banca abre com o primeiro link'
                }
                text={
                  shelf.length
                    ? 'Cole um link novo quando aparecer algo bom, ou releia um da estante.'
                    : 'Cole um endereço aqui em cima. No Android, dá para usar Compartilhar e escolher o Personal OS.'
                }
              />
            )}
          </Stand>
        </div>
        {wide && inHand ? <Beside>{inHand}</Beside> : null}
      </div>
      {overview.isPending || overview.isError ? null : (
        <Bookcase
          overview={overview}
          picked={spine ?? wantedId ?? undefined}
          jump={!spine && Boolean(wantedId)}
          arrived={arrived}
          onPick={setSpine}
          onWrite={(link) => open({ linha: link.id })}
          onBack={(link) => {
            actions.back(link)
            setFilter('all')
            setFresh(link.id)
            setTurned(true)
            if (wide) show(link.id)
            else show()
          }}
        />
      )}
      {lined ? (
        <LineSheet
          key={lined.id}
          link={lined}
          onSave={(line) => {
            if (line.trim() === lined.takeaway) return
            actions.note(lined, line)
            toast({
              message: 'Salvo',
              detail: lined.title,
              action: { label: 'Desfazer', onClick: () => actions.note(lined, lined.takeaway) },
            })
          }}
          onClose={() => {
            setSpine(lined.id)
            show(chosen?.id)
          }}
        />
      ) : edited || (sheet === 'atalho' && !overview.isPending) ? (
        <LinkSheet
          key={edited?.id ?? 'atalho'}
          link={edited}
          overview={overview}
          actions={actions}
          onClose={() => show(edited?.kind === 'read' ? edited.id : chosen?.id)}
        />
      ) : !wide && inHand ? (
        <Sheet
          open
          low
          label="Link"
          onClose={() => {
            settle()
            show()
          }}
        >
          <div className="relative w-full overflow-y-auto rounded-t-widget glass-strong md:rounded-widget">
            {inHand}
            <Button
              variant="icon"
              aria-label="Fechar"
              onClick={() => {
                settle()
                show()
              }}
              className="absolute! top-3 right-3"
            >
              <IconClose />
            </Button>
          </div>
        </Sheet>
      ) : null}
    </>
  )
}

/** A capa na mão acompanha a rolagem ao lado da banca. */
function Beside({ children }: { children: ReactNode }) {
  const box = useRef<HTMLElement>(null)
  const top = useStickyTop(box)
  return (
    <aside ref={box} aria-label="Link aberto" className="sticky min-w-0" style={{ top }}>
      <Pane className="gap-0! p-0!">{children}</Pane>
    </aside>
  )
}

/** Onde a mão não cabe ao lado: a sugestão do dia, para abrir com um toque. */
function Today({
  link,
  overview,
  onOpen,
}: {
  link: SavedLink
  overview: LibraryOverview
  onOpen: (id: string) => void
}) {
  return (
    <button
      type="button"
      data-suggested=""
      onClick={() => onOpen(link.id)}
      className="group pane flex w-full cursor-pointer items-center gap-[18px] border-0 px-4 py-3.5 text-left focus-visible:shadow-focus"
    >
      <Cover
        link={link}
        space={overview.spaces.get(link.workspace_id)}
        size="small"
        hidden
        className="shrink-0"
      />
      <span className="flex min-w-0 flex-col gap-1 text-[14px] text-fg-2">
        <span>Sugestão de hoje</span>
        <span className="line-clamp-3 font-display text-[18px] leading-[1.22] font-semibold tracking-[-0.02em] wrap-anywhere text-fg-1">
          {link.title}
        </span>
        <span className="truncate">{domainOf(link.url)}</span>
      </span>
    </button>
  )
}
