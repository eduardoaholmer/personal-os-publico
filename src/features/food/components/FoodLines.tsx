import { type KeyboardEvent, type ReactNode, useId, useState } from 'react'

import { Button, fieldClass, IconChevronUpDown, IconClose, IconPlus } from '@/components/ui'
import { cn } from '@/lib/cn'

import { isSeasoning } from '../aisles'
import { countItem } from '../count'
import { whole } from '../labels'
import { toQuantity } from '../numbers'
import { decimal, gramsOf, plural } from '../phrase'
import { type Book, type Food, type OwnFood } from '../types'
import { type Line, type Lines, stepped, unitsFor, withFood } from '../useLines'
import { TextButton } from './parts'

type Props = {
  lines: Lines
  book: Book
  showCounts: boolean
  /** Abre o cadastro pelo rótulo com este nome; `use` põe o alimento novo na linha. */
  onLabel: (name: string, use: (row: OwnFood) => void) => void
  /** Algo a mais em cada linha, como "vai para a lista". */
  extra?: (line: Line) => ReactNode
}

/** A lista de alimentos com quantidade, para o prato e para o que se comeu. */
export function FoodLines({ lines, book, showCounts, onLabel, extra }: Props) {
  const [open, setOpen] = useState<number | null>(null)
  if (!lines.lines.length) return null
  return (
    <ul aria-label="Alimentos" className="m-0 flex list-none flex-col p-0">
      {lines.lines.map((line, index) => (
        // A posição é a identidade: o texto em edição refaz as linhas a cada letra.
        <li key={index} className="flex flex-col gap-2 border-t border-divider py-2.5 first:border-t-0">
          <Row
            {...{ line, lines, book, showCounts }}
            open={open === index}
            onOpen={() => setOpen(open === index ? null : index)}
            extra={extra?.(line)}
          />
          {open === index ? (
            <Choose
              {...{ line, book }}
              onPick={(food) => {
                lines.update(line.id, withFood(line, food))
                setOpen(null)
              }}
              onLabel={(name) =>
                onLabel(name, (row) => {
                  lines.update(line.id, { name: row.name, food: `own:${row.id}`, ...ownAmount(line, row) })
                  setOpen(null)
                })
              }
            />
          ) : null}
        </li>
      ))}
    </ul>
  )
}

/** Um alimento do rótulo entra com a quantidade escrita ou, sem ela, com uma porção. */
const ownAmount = (line: Line, row: OwnFood) =>
  line.grams
    ? { qty: line.grams, unit: 'g', grams: line.grams }
    : line.unit
      ? { qty: 1, unit: 'porção', grams: row.portion_g }
      : { qty: line.qty ?? 1, unit: 'porção', grams: (line.qty ?? 1) * row.portion_g }

function Row({
  line,
  lines,
  book,
  showCounts,
  open,
  onOpen,
  extra,
}: {
  line: Line
  lines: Lines
  book: Book
  showCounts: boolean
  open: boolean
  onOpen: () => void
  extra?: ReactNode
}) {
  const food = book.get(line.food)
  const nums = countItem(line, book)
  const free = isSeasoning(line.name)
  const units = unitsFor(food, line.unit)
  const set = (qty: number | null, unit: string | null) =>
    lines.update(line.id, { qty, unit, grams: gramsOf(food, qty, unit) })
  const note = nums
    ? `${whole(nums[0])} kcal${line.unit === 'g' || line.unit === 'ml' ? '' : ` · ${whole(line.grams ?? 0)} g`}`
    : free
      ? 'não entra na conta'
      : !food
        ? '? Qual alimento é?'
        : !food.per100
          ? 'a tabela não traz as calorias'
          : line.qty && line.unit
            ? `? 1 ${line.unit} tem quantos gramas?`
            : '? Falta a quantidade'
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={onOpen}
        className="flex min-h-11 min-w-[130px] flex-1 cursor-pointer flex-col justify-center rounded-tag border-0 bg-transparent p-0 text-left text-fg-1 focus-visible:shadow-focus"
      >
        <span className="text-ui font-medium break-words">{line.name}</span>{' '}
        {showCounts || !food ? (
          <span
            className={cn(
              'text-caption',
              note.startsWith('?') ? 'font-medium text-warning-fg' : 'text-fg-3 tabular',
            )}
          >
            {note}
          </span>
        ) : null}
        <span className="sr-only">. Trocar alimento</span>
      </button>
      <span className="flex items-center gap-2 max-[23.375rem]:w-full max-[23.375rem]:gap-1">
        <span className="flex min-w-0 items-center rounded-control border border-line-field bg-field max-[23.375rem]:flex-1">
          <button
            type="button"
            aria-label={`Menos ${line.name}`}
            disabled={!line.qty}
            onClick={() => set(stepped(line.qty, line.unit, false), line.unit ?? units[0] ?? 'g')}
            className="grid size-11 cursor-pointer place-items-center rounded-control border-0 bg-transparent p-0 text-[17px] text-fg-2 hover:text-fg-1 focus-visible:shadow-focus disabled:opacity-40"
          >
            −
          </button>
          <Quantity
            label={`Quantidade de ${line.name}`}
            value={line.qty}
            onChange={(qty) => set(qty, line.unit ?? units[0] ?? 'g')}
          />
          <button
            type="button"
            aria-label={`Mais ${line.name}`}
            onClick={() =>
              set(stepped(line.qty, line.unit ?? units[0] ?? 'g', true), line.unit ?? units[0] ?? 'g')
            }
            className="grid size-11 cursor-pointer place-items-center rounded-control border-0 bg-transparent p-0 text-[17px] text-fg-2 hover:text-fg-1 focus-visible:shadow-focus"
          >
            +
          </button>
          <span className="relative min-w-0 max-[23.375rem]:flex-1">
            <select
              aria-label={`Medida de ${line.name}`}
              value={line.unit ?? units[0]}
              onChange={(e) => {
                const unit = e.target.value
                // Trocar de colher para grama mantém o peso, não o número.
                if (unit === 'g') set(line.grams ? Math.round(line.grams) : null, 'g')
                else if (line.unit === 'g' && line.qty && line.qty >= 20) set(1, unit)
                else set(line.qty, unit)
              }}
              className="h-11 w-[142px] cursor-pointer appearance-none truncate rounded-r-control border-0 border-l border-solid border-line-field bg-transparent pr-7 pl-2.5 text-caption text-fg-2 focus-visible:shadow-focus max-[23.375rem]:w-full [&>option]:bg-surface-solid"
            >
              {units.map((unit) => (
                <option key={unit} value={unit}>
                  {(line.qty ?? 0) >= 2 ? plural(unit) : unit}
                </option>
              ))}
            </select>
            <IconChevronUpDown
              size={14}
              className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-fg-3"
            />
          </span>
        </span>
        <button
          type="button"
          aria-label={`Tirar ${line.name}`}
          onClick={() => lines.remove(line.id)}
          className="grid size-11 cursor-pointer place-items-center rounded-control border-0 bg-transparent p-0 text-fg-3 hover:text-fg-1 focus-visible:shadow-focus"
        >
          <IconClose size={14} />
        </button>
      </span>
      {extra ? <span className="flex w-full sm:w-[108px] sm:justify-end">{extra}</span> : null}
    </div>
  )
}

/** Aceita "1,5" e "1/2" enquanto a pessoa digita; o número volta arrumado ao sair do campo. */
function Quantity({
  label,
  value,
  onChange,
}: {
  label: string
  value: number | null
  onChange: (value: number | null) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      autoComplete="off"
      maxLength={6}
      placeholder="?"
      value={draft ?? (value ? decimal(value, 2) : '')}
      onChange={(e) => {
        setDraft(e.target.value)
        onChange(toQuantity(e.target.value))
      }}
      onBlur={() => setDraft(null)}
      className="h-11 w-[52px] border-0 bg-transparent p-0 text-center text-ui font-semibold text-fg-1 tabular outline-none placeholder:text-warning-fg focus-visible:shadow-focus"
    />
  )
}

function Choose({
  line,
  book,
  onPick,
  onLabel,
}: {
  line: Line
  book: Book
  onPick: (food: Food) => void
  onLabel: (name: string) => void
}) {
  const [query, setQuery] = useState('')
  const id = useId()
  const found = query.trim() ? book.search(query, 8) : book.match(line.name).options
  const options = found.filter((f) => f.id !== line.food)
  const name = query.trim() || line.name
  return (
    <div className="flex flex-col gap-2 rounded-card border border-line bg-field p-3">
      <label htmlFor={id} className="text-caption text-fg-2">
        Trocar por
      </label>
      <input
        id={id}
        autoComplete="off"
        placeholder="Procurar na tabela"
        maxLength={60}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          if (query.trim() && options[0]) onPick(options[0])
        }}
        className={fieldClass}
      />
      <ul aria-label="Alimentos parecidos" className="m-0 flex list-none flex-col p-0">
        {options.map((food) => (
          <li key={food.id} className="border-t border-divider first:border-t-0">
            <button
              type="button"
              onClick={() => onPick(food)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-3 border-0 bg-transparent p-0 text-left text-ui text-fg-1 hover:text-link focus-visible:shadow-focus"
            >
              <span className="min-w-0 flex-1 break-words">{food.name}</span>
              <span className="text-caption whitespace-nowrap text-fg-3 tabular">
                {food.own ? 'do rótulo · ' : ''}
                {food.per100 ? `${whole(food.per100[0])} kcal em 100 g` : 'sem calorias'}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {options.length ? null : (
        <p className="m-0 text-caption text-fg-2">Nenhum outro na tabela com esse nome.</p>
      )}
      <TextButton className="self-start py-1 text-left whitespace-normal!" onClick={() => onLabel(name)}>
        Cadastrar “{name}” pelo rótulo
      </TextButton>
    </div>
  )
}

/** O campo de texto livre: lê enquanto se escreve e o Enter passa para a lista. */
export function AddFood({
  lines,
  label,
  placeholder,
  large,
  id,
}: {
  lines: Lines
  label: string
  placeholder: string
  large?: boolean
  id?: string
}) {
  const auto = useId()
  const field = id ?? auto
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || !lines.text.trim()) return
    event.preventDefault()
    lines.absorb()
  }
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={field} className="text-caption text-fg-2">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={field}
          autoComplete="off"
          enterKeyHint="done"
          maxLength={300}
          placeholder={placeholder}
          value={lines.text}
          onChange={(e) => lines.setText(e.target.value)}
          onKeyDown={onKeyDown}
          className={cn(fieldClass, 'min-w-0 flex-1', large && 'min-h-14 text-[17px]')}
        />
        <Button
          variant="icon"
          aria-label="Pôr na lista"
          disabled={!lines.text.trim()}
          className={large ? 'size-14' : undefined}
          onClick={lines.absorb}
        >
          <IconPlus size={16} />
        </Button>
      </div>
    </div>
  )
}
