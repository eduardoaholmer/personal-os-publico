import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'

import { type ModuleId, MODULES } from '@/components/modules'
import {
  Button,
  Chip,
  ErrorState,
  IconLock,
  IconTrash,
  Led,
  Pane,
  Popover,
  quietButton,
  Skeleton,
  SlideButton,
} from '@/components/ui'
import { useSweep } from '@/features/projects'
import { colorOf, useWorkspaces } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { useFocusKeeper } from '@/lib/useFocusKeeper'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { KEEP_DAYS } from '../describe'
import { useTrash, useTrashActions } from '../hooks'
import { leave } from '../leave'
import { type Spaces } from '../spaces'
import { type TrashItem } from '../types'
import { Creases } from './parts'
import { Ramp } from './Ramp'
import { Scrap, ScrapKind } from './Scrap'
import { TrashList } from './TrashList'

type Filter = 'all' | ModuleId

/** A lixeira: tudo o que foi excluído, em qualquer tela, espera aqui por 30 dias. */
export function TrashPage() {
  const trash = useTrash()
  const actions = useTrashActions()
  const workspaces = useWorkspaces()
  useSweep()
  const wide = useMediaQuery('(min-width: 1024px)')
  const refocus = useFocusKeeper()
  const [wanted, setFilter] = useState<Filter>('all')
  const [chosen, setChosen] = useState<string | null>(null)
  const [emptying, setEmptying] = useState(false)
  const picked = useRef<HTMLButtonElement | null>(null)
  const from = useRef<HTMLElement | null>(null)
  const empty = useRef<HTMLButtonElement>(null)
  const stage = useRef<HTMLDivElement>(null)

  // Todos os espaços, com os arquivados: a lixeira mostra o app inteiro, sem o filtro.
  const spaces: Spaces = useMemo(
    () => new Map(workspaces.data?.map((w) => [w.id, { name: w.name, ...colorOf(w.color) }])),
    [workspaces.data],
  )
  const { items, money } = trash
  const parts = (Object.keys(MODULES) as ModuleId[]).filter((id) => items.some((item) => item.module === id))
  // O filtro que ficou sem nada volta para "Tudo".
  const filter =
    wanted === 'finance'
      ? money.length
        ? wanted
        : 'all'
      : parts.includes(wanted as ModuleId)
        ? wanted
        : 'all'
  const shown = useMemo(
    () =>
      filter === 'finance'
        ? money
        : filter === 'all'
          ? items
          : items.filter((item) => item.module === filter),
    [filter, items, money],
  )
  // No computador há sempre uma folha aberta: a que some antes.
  const open = shown.find((item) => item.key === chosen) ?? (wide ? shown[0] : undefined)
  const year = new Date().getFullYear()

  function restore(item: TrashItem) {
    if (!actions.restore(item)) return
    leave([item.key], 'up')
    refocus('[data-line]')
    setChosen(null)
  }
  function drop(list: TrashItem[], message: string) {
    if (!actions.drop(list, message)) return
    leave(
      list.map((item) => item.key),
      'down',
    )
    refocus('[data-line]')
    setChosen(null)
  }
  const scrap = open ? (
    <Scrap
      key={open.key}
      item={open}
      year={year}
      onRestore={() => restore(open)}
      onDrop={() => drop([open], `${open.title}: ${open.gone.toLocaleLowerCase('pt-BR')} de vez`)}
    />
  ) : null

  const total = items.length + money.length
  return (
    <>
      <header className="flex min-h-[46px] items-center justify-between gap-4 px-1 pt-1.5">
        <h1 className="m-0 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] md:text-[36px]">
          Lixeira
        </h1>
        {shown.length ? (
          <Button ref={empty} variant="glass" onClick={() => setEmptying(true)}>
            <IconTrash size={16} />
            Esvaziar
          </Button>
        ) : null}
      </header>
      {trash.isError ? (
        <Pane>
          <ErrorState
            title="Não deu para abrir a lixeira"
            description="Nada foi perdido. Confira a conexão e tente de novo."
            onRetry={trash.refetch}
          />
        </Pane>
      ) : trash.isPending ? (
        <Loading />
      ) : (
        <>
          {total ? (
            <Filters
              filter={filter}
              parts={parts}
              items={items}
              money={money.length}
              onPick={(next) => {
                setFilter(next)
                setChosen(null)
              }}
            />
          ) : null}
          <Pane aria-label={`Rampa dos ${KEEP_DAYS} dias`} className="relative gap-0! overflow-clip p-0!">
            <div
              ref={stage}
              className="absolute inset-x-[18px] top-[18px] z-2 md:inset-x-7 md:top-[26px] lg:right-[410px]"
            >
              {shown[0] ? <Headline item={shown[0]} /> : <Empty finance={money.length > 0} />}
            </div>
            <Ramp
              items={shown}
              spaces={spaces}
              open={open?.key}
              beside={wide}
              picked={picked}
              onOpen={(key) => {
                from.current = null
                setChosen(key)
              }}
            />
            {wide && open ? (
              <article
                aria-label="Item aberto"
                className="absolute top-[22px] right-[22px] isolate z-3 flex w-[352px] flex-col gap-2.5 overflow-hidden rounded-widget bg-scrap px-[22px] pt-5 pb-4 shadow-scrap"
              >
                <Creases />
                <ScrapKind item={open} spaces={spaces} />
                <h2 className="m-0 line-clamp-3 font-display text-[21px] leading-tight font-semibold tracking-[-0.02em] break-words">
                  {open.title}
                </h2>
                {scrap}
              </article>
            ) : null}
          </Pane>
          {shown.length ? (
            <TrashList
              items={shown}
              spaces={spaces}
              onOpen={(key, line) => {
                from.current = line
                setChosen(key)
                if (wide) stage.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
              }}
              onRestore={restore}
            />
          ) : null}
        </>
      )}
      <Popover
        open={!wide && Boolean(open)}
        onClose={() => setChosen(null)}
        title={open ? <ScrapKind item={open} spaces={spaces} /> : ''}
        quiet
        anchor={{
          get current() {
            return from.current ?? picked.current
          },
        }}
      >
        {open ? (
          <h3 className="m-0 font-display text-[21px] leading-tight font-semibold tracking-[-0.02em] break-words">
            {open.title}
          </h3>
        ) : null}
        {scrap}
      </Popover>
      <Popover
        open={emptying && shown.length > 0}
        onClose={() => setEmptying(false)}
        title={filter === 'all' ? 'Esvaziar a lixeira' : `Esvaziar ${MODULES[filter].label}`}
        anchor={empty}
      >
        <p className="m-0 font-display text-[20px] leading-tight font-semibold tracking-[-0.02em]">
          {shown.length === 1 ? '1 item some' : `${shown.length} itens somem`} de vez
        </p>
        <p className="m-0 text-[13.5px] leading-normal text-fg-2">
          Não tem volta, nem pela lixeira. Só uma cópia de segurança traz de novo.
          {filter === 'all' && money.length ? ' As Finanças ficam.' : ''}
        </p>
        <SlideButton
          onDone={() => {
            setEmptying(false)
            drop(shown, filter === 'all' ? 'Lixeira vazia' : `${MODULES[filter].label}: lixeira vazia`)
          }}
        >
          Deslize para esvaziar
        </SlideButton>
        <Link to="/preferencias#copia" className={cn(quietButton, 'justify-center')}>
          Baixar uma cópia antes
        </Link>
      </Popover>
    </>
  )
}

/** O número da tela: quanto falta para o próximo sumir. */
function Headline({ item: { left, title } }: { item: TrashItem }) {
  return (
    <div className="flex items-start gap-[18px] md:gap-[22px]">
      <Led text={String(left)} tone={left <= 1 ? 'late' : 'lume'} className="h-[46px] md:h-[64px]" />
      <p className="m-0 max-w-[24ch] min-w-0 pt-1 font-display text-[17px] leading-[1.25] font-medium tracking-[-0.02em] text-fg-2 md:pt-1.5 md:text-[20px]">
        <span className="sr-only">{left} </span>
        {left === 1 ? 'dia' : 'dias'} até o próximo sumir:{' '}
        <strong className="line-clamp-1 font-semibold text-fg-1">{title}</strong>
      </p>
    </div>
  )
}

const Empty = ({ finance }: { finance: boolean }) => (
  <div className="flex max-w-[42ch] flex-col gap-2">
    <h2 className="m-0 font-display text-[24px] leading-tight font-semibold tracking-[-0.03em] md:text-[26px]">
      {finance ? 'Só há itens de Finanças' : 'Nada na lixeira'}
    </h2>
    <p className="m-0 text-[14.5px] leading-normal text-fg-2">
      O que você excluir, em qualquer tela, espera aqui por {KEEP_DAYS} dias. Depois some de vez.
    </p>
  </div>
)

/** "Tudo" nunca inclui Finanças: elas ficam no filtro delas. */
function Filters({
  filter,
  parts,
  items,
  money,
  onPick,
}: {
  filter: Filter
  parts: ModuleId[]
  items: TrashItem[]
  money: number
  onPick: (filter: Filter) => void
}) {
  const chip = (id: Filter, label: string, n: number) => (
    <Chip key={id} pressed={filter === id} onClick={() => onPick(id)}>
      {id === 'finance' ? <IconLock size={15} /> : null}
      {label}
      <span className="font-normal text-fg-3 tabular">{n}</span>
    </Chip>
  )
  return (
    <div
      role="group"
      aria-label="Mostrar"
      className="-mx-4 no-scrollbar flex gap-2 overflow-x-auto px-4 py-1 md:-mx-1 md:flex-wrap md:px-1"
    >
      {chip('all', 'Tudo', items.length)}
      {parts.map((id) => chip(id, MODULES[id].label, items.filter((item) => item.module === id).length))}
      {money ? chip('finance', MODULES.finance.label, money) : null}
    </div>
  )
}

const Loading = () => (
  <div role="status" aria-label="Carregando a lixeira" className="flex flex-col gap-5">
    <Skeleton className="h-[330px] rounded-widget md:h-[430px]" />
    <Skeleton className="h-[220px] rounded-widget" />
  </div>
)
