import { addDays } from '@/lib/dates'

import { count, mealOn, weekday } from './labels'
import { type Clock, isOpen, type Slot } from './logic'
import { type ShopItem } from './shopping'
import { capital, listText } from './words'

export type InsightAction =
  { to: 'thawed'; slot: Slot } | { to: 'list' } | { to: 'fill' } | { to: 'mark'; slots: Slot[] }
export type Insight = {
  key: string
  mark: '!' | '?' | '✓'
  text: string
  detail: string
  action?: { label: string; does: InsightAction }
}

type Context = {
  /** Da semana na tela. */
  slots: Slot[]
  /** Hoje e amanhã, mesmo que a semana vire. */
  soon: Slot[]
  shopping: ShopItem[]
  /** Nenhum ingrediente da próxima refeição falta; com as calorias, se houver conta. */
  ready: { slot: Slot; kcal: string } | null
  clock: Clock
}

/** "Vale olhar": o que pede uma decisão antes da hora, do mais urgente para o que já está resolvido. */
export function insights({ slots, soon, shopping, ready, clock }: Context): Insight[] {
  const { today } = clock
  const tomorrow = addDays(today, 1)
  const list: Insight[] = []

  for (const slot of soon) {
    const { entry, dish } = slot
    if (!entry || !dish?.freezer || entry.place !== 'home' || entry.thawed_at || slot.status === 'done')
      continue
    if (slot.status === 'late') continue
    list.push({
      key: `thaw:${entry.id}`,
      mark: '!',
      text: `Tire do congelador: ${dish.name}`,
      detail: capital(mealOn(slot, today)),
      action: { label: 'Feito', does: { to: 'thawed', slot } },
    })
  }

  for (const [day, name] of [
    [today, 'hoje'],
    [tomorrow, 'amanhã'],
  ] as const) {
    const lacking = shopping.filter((i) => !i.got && i.day === day)
    if (!lacking.length) continue
    list.push({
      key: `list:${day}`,
      mark: '!',
      text: `${lacking.length === 1 ? 'Falta' : 'Faltam'} ${count(lacking.length, 'item', 'itens')} para ${name}`,
      detail: listText([...new Set(lacking.flatMap((i) => i.uses.slice(0, 1)))].slice(0, 2)),
      action: { label: 'Ver lista', does: { to: 'list' } },
    })
  }

  const late = slots.filter((s) => s.status === 'late')
  if (late.length)
    list.push({
      key: 'late',
      mark: '?',
      text: `${count(late.length, 'refeição', 'refeições')} do plano sem marcar`,
      detail: listText([...new Set(late.map((s) => (s.day === today ? 'hoje' : weekday(s.day))))]),
      action: { label: 'Comi tudo', does: { to: 'mark', slots: late } },
    })

  const open = slots.filter((s) => isOpen(s, clock))
  if (open.length) {
    const days = [...new Set(open.map((s) => (s.day === today ? 'hoje' : weekday(s.day))))]
    list.push({
      key: 'open',
      mark: '?',
      text: `${count(open.length, 'refeição', 'refeições')} sem plano`,
      detail: days.length > 3 ? `${days.length} dias desta semana` : listText(days),
      action: { label: 'Preencher', does: { to: 'fill' } },
    })
  }

  if (ready)
    list.push({
      key: 'ready',
      mark: '✓',
      text: `${ready.slot.name}: tudo pronto`,
      detail: `${capital(mealOn(ready.slot, today))}${ready.kcal ? `, ${ready.kcal} kcal` : ''}`,
    })
  return list.slice(0, 5)
}
