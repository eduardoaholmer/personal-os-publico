import { type ReactNode } from 'react'

import { IconPencil, IconPlus, IconSearch } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type NoteFolder } from '../types'
import { type Space } from '../useNotesData'
import { type WallFilter } from '../wall'
import { Dot } from './parts'

type Props = {
  query: string
  onQuery: (query: string) => void
  filter: WallFilter
  onFilter: (filter: WallFilter) => void
  counts: { all: number; favorites: number; folder: (id: string) => number }
  folders: NoteFolder[]
  spaces: Map<string, Space>
  tags: string[]
  /** Sem pasta, é uma nova. */
  onFolderCard: (folder: NoteFolder | null, from: HTMLElement) => void
}

const same = (a: WallFilter, b: WallFilter) => JSON.stringify(a) === JSON.stringify(b)

/** A busca e, na mesma linha, o que mostrar: todas, favoritas, uma pasta ou uma etiqueta. */
export function WallFilters({
  query,
  onQuery,
  filter,
  onFilter,
  counts,
  folders,
  spaces,
  tags,
  onFolderCard,
}: Props) {
  const choice = (value: WallFilter, children: ReactNode, n?: number) => (
    <Choice
      key={JSON.stringify(value)}
      pressed={same(filter, value)}
      narrow={value.kind === 'tag'}
      onClick={() => onFilter(same(filter, value) ? { kind: 'all' } : value)}
    >
      {children}
      {/* O espaço é para o leitor de tela: "Casa 2", e não "Casa2". */ ' '}
      {n === undefined ? null : <span className="text-[12.5px] text-fg-3 tabular">{n}</span>}
    </Choice>
  )
  return (
    <div className="flex gap-2 max-md:flex-col md:items-center md:gap-2.5">
      <label className="relative block shrink-0 md:w-[220px] min-[83.25rem]:w-[266px]">
        <span className="sr-only">Buscar nas anotações</span>
        <IconSearch
          size={18}
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-fg-3"
        />
        <input
          type="search"
          value={query}
          placeholder="Buscar no texto"
          autoComplete="off"
          enterKeyHint="search"
          onChange={(event) => onQuery(event.target.value)}
          className="min-h-[46px] w-full rounded-full border border-line-field bg-field pr-4 pl-11 text-[16px] text-fg-1 [color-scheme:dark] outline-none placeholder:text-fg-3 focus-visible:border-accent/60 focus-visible:shadow-focus md:text-[14.5px]"
        />
      </label>
      <div
        role="group"
        aria-label="Mostrar"
        className="-my-1 no-scrollbar flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto py-1 pr-7 pl-1 fade-end max-md:-mx-4 max-md:pl-2.5"
      >
        {choice({ kind: 'all' }, 'Todas', counts.all)}
        {choice(
          { kind: 'favorites' },
          <>
            <span aria-hidden="true" className="text-warning-fg">
              ★
            </span>
            Favoritas
          </>,
          counts.favorites,
        )}
        <Rule />
        {folders.map((folder) => {
          const value: WallFilter = { kind: 'folder', id: folder.id }
          return [
            choice(
              value,
              <>
                <Dot className={spaces.get(folder.workspace_id)?.dotClass ?? 'bg-fg-3'} />
                {folder.name}
              </>,
              counts.folder(folder.id),
            ),
            same(filter, value) ? (
              <IconChoice
                key={`${folder.id}:editar`}
                label={`Editar a pasta ${folder.name}`}
                onClick={(from) => onFolderCard(folder, from)}
              >
                <IconPencil size={16} />
              </IconChoice>
            ) : null,
          ]
        })}
        <IconChoice label="Nova pasta" onClick={(from) => onFolderCard(null, from)}>
          <IconPlus size={17} />
        </IconChoice>
        {tags.length ? <Rule /> : null}
        {tags.map((tag) => choice({ kind: 'tag', tag }, `#${tag}`))}
      </div>
    </div>
  )
}

const Rule = () => <i aria-hidden="true" className="mx-2 h-[22px] w-px shrink-0 bg-line-strong" />

const Choice = ({
  pressed,
  narrow,
  onClick,
  children,
}: {
  pressed: boolean
  narrow: boolean
  onClick: () => void
  children: ReactNode
}) => (
  <button
    type="button"
    aria-pressed={pressed}
    onClick={onClick}
    className={cn(
      'flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border text-[13.5px] font-medium whitespace-nowrap focus-visible:shadow-focus',
      narrow ? 'px-[9px]' : 'px-3',
      pressed
        ? 'border-line-strong bg-fill-active text-fg-1'
        : 'border-transparent bg-transparent text-fg-2 hover:text-fg-1',
    )}
  >
    {children}
  </button>
)

const IconChoice = ({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: (from: HTMLElement) => void
  children: ReactNode
}) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={(event) => onClick(event.currentTarget)}
    className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-fg-2 hover:text-fg-1 focus-visible:shadow-focus"
  >
    {children}
  </button>
)
