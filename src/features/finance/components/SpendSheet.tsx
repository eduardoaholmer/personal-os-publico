import { type ReactNode } from 'react'

import { Button, Select, Sheet, toast } from '@/components/ui'

import { type Finance, type FinanceActions, type MoneyFormat } from '../hooks'
import { alive, type CategorySpend, type MonthView } from '../logic'
import { merchantKey } from '../merchants'
import { monthName } from '../months'
import { type Entry } from '../types'
import { EntryList } from './EntryList'
import { Money, SHEET, SheetTop } from './parts'

/** O limite, como está e de onde saiu o gasto. */
function Status({ item, money }: { item: CategorySpend; money: MoneyFormat }) {
  const limit = item.category?.limit_cents
  const both = item.daily > 0 && item.card > 0
  return (
    <>
      {!limit ? (
        'Sem limite no mês.'
      ) : (
        <>
          O limite é {money.round(limit)}.{' '}
          {item.status === 'over' ? (
            <span className="font-semibold text-danger-fg">! Passou {money.round(item.spent - limit)}.</span>
          ) : item.status === 'near' ? (
            <span className="font-semibold text-warning-fg">
              ! No seu ritmo, chega a {money.round(item.forecast)}.
            </span>
          ) : (
            `Restam ${money.round(limit - item.spent)}.`
          )}
        </>
      )}
      {both ? ` ${money.round(item.daily)} no dia a dia e ${money.round(item.card)} no cartão.` : ''}
    </>
  )
}

/** Os lançamentos por trás de um tubo. Sem categoria, dá para organizar daqui mesmo. */
export function SpendSheet({
  category: id,
  view,
  finance,
  actions,
  onClose,
  onOpen,
  onEdit,
}: {
  category: string | null
  view: MonthView
  finance: Finance
  actions: FinanceActions
  onClose: () => void
  onOpen: (id: string) => void
  onEdit: () => void
}) {
  const { data, today } = finance
  const { money } = actions
  const item = view.categories.find((c) => (c.category?.id ?? null) === id)
  const category = data.categories.find((c) => c.id === id)
  const entries = view.counted.filter((e) => e.category_id === id)
  const name = category?.name ?? 'Sem categoria'
  const loose = id === null

  /** Escolher para um serve às outras parcelas e ao mesmo lugar neste mês. */
  function pick(entry: Entry, next: string) {
    const merchant = merchantKey(entry.description)
    const same = data.entries.filter(
      (e) =>
        !e.deleted_at &&
        !e.category_id &&
        (e.id === entry.id ||
          (e.group_id !== null && e.group_id === entry.group_id) ||
          (merchant !== '' && entries.some((x) => x.id === e.id) && merchantKey(e.description) === merchant)),
    )
    const done = same.filter((e) => actions.changeEntry(e.id, { category_id: next }))
    const chosen = data.categories.find((c) => c.id === next)
    if (!done.length) return
    toast({
      message: `${done.length === 1 ? entry.description : `${done.length} lançamentos`} em ${chosen?.name ?? 'outra categoria'}`,
      tone: 'success',
      action: {
        label: 'Desfazer',
        onClick: () => done.forEach((e) => void actions.changeEntry(e.id, { category_id: null })),
      },
    })
  }

  const extra = loose
    ? (entry: Entry): ReactNode => (
        <div className="pr-2 pb-2 pl-9">
          <Select
            label={`Categoria de ${entry.description}`}
            value=""
            onChange={(e) => pick(entry, e.target.value)}
          >
            <option value="" disabled>
              Escolher categoria
            </option>
            {alive(data.categories).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
      )
    : undefined

  return (
    <Sheet open low onClose={onClose} label={name}>
      <div className={SHEET}>
        <SheetTop onClose={onClose}>{name}</SheetTop>
        <Money cents={item?.spent ?? 0} money={money} />
        <p className="m-0 text-[14.5px] leading-normal text-fg-2">
          Em {monthName(view.month)}. {item && !loose ? <Status item={item} money={money} /> : null}
          {loose && entries.length ? 'Diga de que é cada um, e o app aprende para os próximos.' : null}
        </p>
        {entries.length ? (
          <EntryList {...{ entries, data, today, money, onOpen, extra }} month={view.month} />
        ) : (
          <p className="m-0 text-[14.5px] text-fg-2">
            {loose ? 'Tudo tem categoria neste mês.' : 'Nenhum lançamento neste mês.'}
          </p>
        )}
        {loose ? null : (
          <Button variant="glass" onClick={onEdit}>
            {category?.limit_cents ? 'Mudar o limite' : 'Pôr um limite'}
          </Button>
        )}
      </div>
    </Sheet>
  )
}
