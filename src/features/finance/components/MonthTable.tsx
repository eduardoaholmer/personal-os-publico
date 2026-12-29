import { useCallback, useEffect, useRef, useState } from 'react'

import { Pane } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type DayPlan } from '../days'
import { foresee } from '../foresee'
import { type Finance, type FinanceActions, type Launched, usePhrase } from '../hooks'
import { type MonthView } from '../logic'
import { monthName } from '../months'
import { type Phrase } from '../phrase'
import { type Lit } from './cash'
import { capital } from './labels'
import { LaunchField } from './LaunchField'
import { Reading } from './Reading'
import { Roll } from './Roll'
import { Score } from './Score'
import { Stage } from './Stage'

/** O mês inteiro numa mesa: quanto dá hoje, o campo de lançar, o rolo e as pilhas de cada dia. */
export function MonthTable({
  finance,
  actions,
  view,
  plan,
  phone,
  launched,
  onLaunched,
  lit,
  onLit,
  onAim,
  onDue,
  onFields,
  onCard,
}: {
  finance: Finance
  actions: FinanceActions
  view: MonthView
  plan: DayPlan
  phone: boolean
  /** O último lançamento, daqui ou dos campos: o que estava escrito já foi. */
  launched: Launched | null
  onLaunched: (done: Launched) => void
  lit: Lit
  onLit: (lit: Lit) => void
  /** A categoria do que está sendo escrito: o tubo dela acende. */
  onAim: (category: string | null) => void
  onDue: (id: string) => void
  /** Abre os campos com o que já foi escrito. */
  onFields: (phrase: Phrase) => void
  onCard: () => void
}) {
  const { data, today } = finance
  const { money } = actions
  const now = view.phase === 'now'
  const field = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [last, setLast] = useState(launched)
  if (last !== launched) {
    setLast(launched)
    setText('')
  }
  const phrase = usePhrase(text, finance)
  const card = data.accounts.find((a) => a.id === phrase.card?.id)
  const seen = now ? foresee(phrase, card, view, plan, today) : null
  const spending = seen && (seen.to === 'day' || seen.to === 'today' || seen.to === 'card')
  const aim = spending ? (phrase.category?.id ?? null) : null
  useEffect(() => onAim(aim), [aim, onAim])

  function submit() {
    const done = actions.launch(phrase, {
      categoryId: phrase.category?.id ?? null,
      cardId: card?.id ?? null,
    })
    if (!done) return false
    onLaunched(done)
    return true
  }
  const askIncome = useCallback(() => {
    setText('+ ')
    field.current?.focus()
  }, [])

  const preview = seen && view.income > 0 && seen.to !== 'month' ? seen.left : null
  return (
    <Pane
      as="section"
      aria-label={capital(monthName(view.month))}
      className="gap-0! px-4! py-5! md:p-[26px]!"
    >
      <div
        className={cn(
          'grid items-start gap-x-10 gap-y-[18px]',
          now && 'md:grid-cols-[minmax(0,1.25fr)_minmax(300px,1fr)]',
        )}
      >
        <Score {...{ view, plan, money }} shown={preview} onIncome={askIncome} />
        {now ? (
          <LaunchField
            value={text}
            field={field}
            onChange={setText}
            onSubmit={submit}
            onFields={() => onFields(phrase)}
          >
            <Reading {...{ phrase, seen, finance, view, money, onCard }} />
          </LaunchField>
        ) : null}
      </div>
      <Roll {...{ view, money, phone }} lit={typeof lit === 'string' ? lit : null} onLit={onLit} />
      <Stage
        {...{ view, plan, money, phone, lit, onDue }}
        todayKey={today}
        leaving={seen?.to === 'today' ? (phrase.cents ?? 0) : 0}
      />
    </Pane>
  )
}
