import { Input, type InputProps, Select, type SelectProps } from '@/components/ui'

import { type Choice } from '../match'
import { choiceValue } from '../choices'
import { type Account, type Bill, type Category } from '../types'

export const MoneyInput = (props: Omit<InputProps, 'inputMode'>) => (
  <Input inputMode="decimal" autoComplete="off" placeholder="0,00" inputClassName="tabular" {...props} />
)

export function RemindSelect({
  value,
  onChange,
}: {
  value: number | null
  onChange: (value: number | null) => void
}) {
  const options = [0, 1, 2, 3, 5, 7]
  if (value !== null && !options.includes(value)) options.push(value)
  return (
    <Select
      label="Avisar"
      hint="Às 9h, só enquanto estiver em aberto. O aviso não mostra o valor."
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
    >
      <option value="">Não avisar</option>
      {options.map((n) => (
        <option key={n} value={n}>
          {n === 0 ? 'No dia do vencimento' : n === 1 ? '1 dia antes' : `${n} dias antes`}
        </option>
      ))}
    </Select>
  )
}

/** Dia do mês, de 1 a 31. */
export function DaySelect({
  value,
  onChange,
  ...props
}: Omit<SelectProps, 'children' | 'onChange' | 'value'> & {
  value: number | null
  onChange: (value: number) => void
}) {
  return (
    <Select value={value ?? ''} onChange={(e) => onChange(Number(e.target.value))} {...props}>
      {value === null ? <option value="">Escolher</option> : null}
      {Array.from({ length: 31 }, (_, i) => (
        <option key={i} value={i + 1}>
          Dia {i + 1}
        </option>
      ))}
    </Select>
  )
}

/** As opções de "para onde vai": categorias, contas do mês e o que não conta como gasto. */
export function ChoiceOptions({
  choice,
  income,
  onCard,
  categories,
  bills,
  cards,
  none,
}: {
  choice: Choice
  income: boolean
  onCard: boolean
  categories: Category[]
  bills: Bill[]
  cards: Account[]
  /** Como chamar o que ainda não tem categoria. */
  none?: string
}) {
  const current = choiceValue(choice)
  // Apagadas só aparecem se já são a escolha.
  const keep = <T extends { id: string; deleted_at: string | null }>(list: T[], to: string) =>
    list.filter((x) => !x.deleted_at || current === `${to}:${x.id}`)
  const showCategories = !income || onCard
  const mine = keep(bills, 'bill').filter((b) => (b.kind === 'in') === income)
  const payable = keep(cards, 'payment')
  return (
    <>
      <option value="none">{showCategories ? (none ?? 'Sem categoria') : 'Entrada'}</option>
      {showCategories ? (
        <optgroup label="Categorias">
          {keep(categories, 'category').map((c) => (
            <option key={c.id} value={`category:${c.id}`}>
              {c.name}
            </option>
          ))}
        </optgroup>
      ) : null}
      {mine.length ? (
        <optgroup label={income ? 'Entradas esperadas' : 'Contas'}>
          {mine.map((b) => (
            <option key={b.id} value={`bill:${b.id}`}>
              {b.name}
            </option>
          ))}
        </optgroup>
      ) : null}
      {onCard ? null : (
        <optgroup label="Não conta como gasto">
          {income
            ? null
            : payable.map((c) => (
                <option key={c.id} value={`payment:${c.id}`}>
                  Fatura {c.name}
                </option>
              ))}
          {!income && (!payable.length || current === 'payment:') ? (
            <option value="payment:">Pagamento de fatura</option>
          ) : null}
          <option value="transfer">Entre contas minhas</option>
        </optgroup>
      )}
    </>
  )
}
