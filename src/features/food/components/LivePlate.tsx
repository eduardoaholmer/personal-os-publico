import { cn } from '@/lib/cn'

import { countItems } from '../count'
import { type ReadyFood } from '../hooks'
import { macroText, whole } from '../labels'
import { amountText } from '../phrase'
import { groupIn, slicesOf } from '../plate'
import { type Ingredient, type Nums } from '../types'
import { GROUPS } from './groups'
import { Big, Idea } from './parts'
import { Plate } from './Plate'

const IDEAS = [
  'arroz 6 colheres',
  'feijão 1 concha',
  '2 ovos',
  'frango 120 g',
  '4 folhas de alface',
  '1 banana',
]

/** Exemplos de como escrever; cada toque põe mais um no texto. */
export const Ideas = ({ text, onText }: { text: string; onText: (text: string) => void }) => (
  <div className="flex flex-wrap gap-2">
    {IDEAS.filter((idea) => !text.includes(idea)).map((idea) => (
      <Idea
        key={idea}
        onPick={() => onText(text.trim() ? `${text.trim().replace(/,$/, '')}, ${idea}` : idea)}
      >
        {idea}
      </Idea>
    ))}
  </div>
)

/** O prato que vai se enchendo enquanto a pessoa escreve, com a conta ao lado. */
export function LivePlate({
  food,
  items,
  label,
  per = 1,
  unit = 'kcal',
  noun = 'ingrediente',
  list,
}: {
  food: ReadyFood
  items: Ingredient[]
  label: string
  /** Em quantas porções a conta se divide. */
  per?: number
  unit?: string
  noun?: 'ingrediente' | 'alimento'
  /** Escrever também o que foi entendido, quando não há uma lista para mexer. */
  list?: boolean
}) {
  const { book, showCounts } = food
  const slices = slicesOf(items, book)
  const counted = showCounts ? countItems(items, book) : null
  const nums = counted?.nums.map((n) => n / per) as Nums | undefined
  return (
    <section aria-label={label} className="flex flex-wrap items-center gap-x-6 gap-y-3.5">
      <div className="mx-auto w-[180px] shrink-0 dish-shadow">
        <Plate big all look={{ kind: slices.length ? 'full' : 'empty', slices, scale: 1 }} />
      </div>
      <div className="flex min-w-[190px] flex-1 flex-col gap-1.5 text-[14.5px] leading-normal text-fg-2">
        {!items.length ? (
          <p className="m-0">
            O prato vai se enchendo enquanto você escreve. Sem quantidade, o ingrediente entra sem conta.
          </p>
        ) : !showCounts ? null : nums && counted ? (
          <>
            <Big size={28} of={unit}>
              {whole(nums[0])}
            </Big>
            <p className="m-0 text-[13.5px] tabular">{macroText(nums)}</p>
            {counted.missing ? (
              <p className="m-0 text-[13.5px] text-warning-fg">
                ! {counted.missing === 1 ? `Um ${noun} ficou` : `${counted.missing} ${noun}s ficaram`} fora da
                conta. O total é um mínimo.
              </p>
            ) : null}
          </>
        ) : (
          <p className="m-0">Sem conta ainda: falta dizer o alimento ou a quantidade.</p>
        )}
        {list && items.length ? (
          <ul aria-label="O que foi entendido" className="m-0 flex list-none flex-col p-0">
            {items.map((item, index) => (
              <li
                key={index}
                className="flex min-h-10 items-center gap-3 border-t border-divider text-[14px] first:border-t-0"
              >
                <i
                  aria-hidden="true"
                  className={cn('size-3 shrink-0 rounded-full', GROUPS[groupIn(item, book)].dot)}
                />
                <span className="min-w-0 break-words">
                  <span className="font-semibold text-fg-1">{item.name}</span>{' '}
                  {item.food ? (
                    <span className="ml-1 text-[13px]">{amountText(item)}</span>
                  ) : (
                    <span className="ml-1 text-[13px] text-warning-fg">? não reconheci, fica sem conta</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  )
}
