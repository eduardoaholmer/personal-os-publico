import { useMemo, useState } from 'react'

import { Button, FormSheet, Input, Segmented, Select, Switch } from '@/components/ui'

import { newEntryRow } from '../api'
import { foresee } from '../foresee'
import { type Finance, type FinanceActions, type Launched, useMonth } from '../hooks'
import { alive, monthView } from '../logic'
import { habitual } from '../merchants'
import { dayNumber, monthOf } from '../months'
import { type Phrase, pickCategory } from '../phrase'
import { MoneyInput } from './fields'
import { MONEY_ERROR, moneyText, readMoney } from './labels'
import { Reading } from './Reading'

/** Os campos do lançamento, para quem prefere escolher. Vêm preenchidos com o que já foi escrito. */
export function LaunchSheet({
  start,
  finance,
  actions,
  onLaunched,
  onCard,
  onClose,
}: {
  start: Phrase | null
  finance: Finance
  actions: FinanceActions
  onLaunched: (done: Launched) => void
  onCard: () => void
  onClose: () => void
}) {
  const { data, today, online, ready } = finance
  const { money } = actions
  const [kind, setKind] = useState<Phrase['kind']>(start?.kind ?? 'out')
  const [amount, setAmount] = useState(moneyText(start?.cents ?? null))
  const [name, setName] = useState(start?.description ?? '')
  const [day, setDay] = useState(start?.day ?? today)
  // Nulo enquanto a pessoa não escolheu: vale o palpite pelo nome.
  const [picked, setPicked] = useState<string | null>(null)
  const [cardId, setCardId] = useState(start?.card?.id ?? '')
  const [times, setTimes] = useState(start?.installments ?? 1)
  const [repeat, setRepeat] = useState(Boolean(start?.monthly))
  const [repeatDay] = useState(start?.monthly?.asked ? start.monthly.day : null)
  const [tried, setTried] = useState(false)

  const { view, plan } = useMonth(finance, monthOf(today))
  const categories = alive(data.categories)
  const cards = alive(data.accounts).filter((a) => a.kind === 'card')
  const usual = useMemo(() => habitual(data.entries, today), [data.entries, today])
  const income = kind === 'in'
  const card = income || repeat ? undefined : cards.find((c) => c.id === cardId)
  const guess = income ? null : pickCategory(name.trim(), categories, data.entries)
  const categoryId = income || repeat ? null : picked === null ? (guess?.id ?? null) : picked || null
  const cents = readMoney(amount)

  const phrase: Phrase = {
    description: name.trim(),
    cents,
    kind,
    day: day || today,
    category: categoryId ? { id: categoryId, from: 'name' } : null,
    card: card ? { id: card.id } : null,
    installments: card && times > 1 ? times : null,
    // Dia que ainda não chegou só agenda; o que já passou também entra no mês.
    monthly: repeat
      ? { day: repeatDay ?? dayNumber(day || today), asked: repeatDay !== null || day > today }
      : null,
  }

  function submit() {
    setTried(true)
    if (!cents || !day) return
    const done = actions.launch(phrase, { categoryId, cardId: card?.id ?? null })
    if (!done) return
    onClose()
    onLaunched(done)
  }

  /** O limite da categoria já contando este lançamento. */
  function limit() {
    const seen = foresee(phrase, card, view, plan, today)
    if (!seen || !categoryId || income) return null
    const entry = newEntryRow({
      id: 'previa',
      kind,
      day,
      month: seen.month,
      description: name,
      amount_cents: seen.each,
      account_id: card?.id ?? null,
      category_id: categoryId,
    })
    const after = monthView({ ...data, entries: [...data.entries, entry] }, seen.month, today)
    const item = after.categories.find((c) => c.category?.id === categoryId)
    const most = item?.category?.limit_cents
    if (!item || !most || item.status === 'ok') return null
    const over = item.status === 'over'
    return `${item.category?.name} ${over ? 'passa' : 'deve passar'} ${money.round((over ? item.spent : item.forecast) - most)} do limite.`
  }
  const warning = ready ? limit() : null

  return (
    <FormSheet title="Lançar" submit="Lançar" onSubmit={submit} onClose={onClose}>
      <Segmented
        aria-label="Tipo"
        className="self-start"
        options={[
          { value: 'out', label: 'Gasto' },
          { value: 'in', label: 'Entrada' },
        ]}
        value={kind}
        onChange={setKind}
      />
      <MoneyInput
        label="Valor"
        value={amount}
        data-autofocus
        error={tried && !cents ? MONEY_ERROR : undefined}
        onChange={(e) => setAmount(e.target.value)}
      />
      <Input
        label="O que foi"
        placeholder={income ? 'Freela' : 'Mercado'}
        autoComplete="off"
        maxLength={200}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      {usual.length && !income && !name.trim() ? (
        <div role="group" aria-label="Você lança sempre" className="-mt-1.5 flex flex-wrap gap-2">
          {usual.map((entry) => (
            <Button
              key={entry.id}
              variant="outline"
              size="sm"
              onClick={() => {
                setName(entry.description)
                if (!cents) setAmount(moneyText(entry.amount_cents))
              }}
            >
              {entry.description} {money.plain(entry.amount_cents)}
            </Button>
          ))}
        </div>
      ) : null}
      <Input
        label="Dia"
        type="date"
        value={day}
        error={tried && !day ? 'Escolha o dia.' : undefined}
        onChange={(e) => setDay(e.target.value)}
      />
      {income || repeat || !categories.length ? null : (
        <Select
          label="Categoria"
          value={categoryId ?? ''}
          hint={
            picked === null && guess?.from === 'learned' ? 'Aprendida com os seus lançamentos.' : undefined
          }
          onChange={(e) => setPicked(e.target.value)}
        >
          <option value="">Sem categoria</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      )}
      {income || repeat || !cards.length ? null : (
        <Select label="Pago com" value={cardId} onChange={(e) => setCardId(e.target.value)}>
          <option value="">Pix, débito ou dinheiro</option>
          {cards.map((c) => (
            <option key={c.id} value={c.id}>
              Cartão {c.name}
            </option>
          ))}
        </Select>
      )}
      {card ? (
        <Select label="Parcelas" value={times} onChange={(e) => setTimes(Number(e.target.value))}>
          {Array.from({ length: Math.max(24, times) }, (_, i) => (
            <option key={i} value={i + 1}>
              {i ? `${i + 1} vezes` : 'À vista'}
            </option>
          ))}
        </Select>
      ) : null}
      {card ? null : <Switch checked={repeat} onCheckedChange={setRepeat} label="Repete todo mês" />}
      <p role="status" className="m-0 text-[13px] leading-[1.45] text-fg-2">
        {cents ? (
          <Reading
            {...{ phrase, finance, money, onCard }}
            seen={ready ? foresee(phrase, card, view, plan, today) : null}
            view={ready ? view : null}
          />
        ) : online ? null : (
          'Sem internet, o lançamento espera na fila e sobe depois.'
        )}
        {warning ? <span className="mt-1 block font-semibold text-warning-fg">! {warning}</span> : null}
      </p>
    </FormSheet>
  )
}
