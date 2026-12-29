import { useEffect, useState } from 'react'

import { Button, Input, Sheet } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type FoodActions, type ReadyFood } from '../hooks'
import { inMeal, mealName, mealOn } from '../labels'
import { type Slot } from '../logic'
import { toNumber } from '../numbers'
import { type OwnFood } from '../types'
import { useLines } from '../useLines'
import { capital, itemNames } from '../words'
import { AddFood, FoodLines } from './FoodLines'
import { Ideas, LivePlate } from './LivePlate'
import { SheetTop } from './MealDetail'
import { OwnFoodForm } from './OwnFoodForm'
import { Pill, SHEET } from './parts'

type Mode = 'foods' | 'kcal' | 'none'

/** O que se comeu, em texto livre: cada alimento vira uma linha com quantidade. */
export function OutSheet({
  food,
  actions,
  slot,
  onClose,
}: {
  food: ReadyFood
  actions: FoodActions
  slot: Slot
  onClose: () => void
}) {
  const { book, clock, showCounts } = food
  const { entry } = slot
  // Trocar o prato de casa por outra coisa começa do zero; refeição sem prato continua de onde estava.
  const keep = entry && !entry.dish_id && entry.place !== 'skipped' ? entry : null
  const away = !entry?.eaten_at || entry.place === 'out'
  const [out, setOut] = useState(away)
  const [name, setName] = useState(keep?.name ?? '')
  const lines = useLines(keep?.items ?? [], book)
  const [mode, setMode] = useState<Mode>(
    keep?.eaten_at && !keep.items ? (keep.kcal === null ? 'none' : 'kcal') : 'foods',
  )
  const [kcal, setKcal] = useState(keep?.eaten_at && keep.kcal !== null ? String(Math.round(keep.kcal)) : '')
  const [label, setLabel] = useState<{ name: string; use: (row: OwnFood) => void } | null>(null)
  const [tried, setTried] = useState(false)
  const items = lines.items()
  const typed = name.trim() || itemNames(items)
  const known = toNumber(kcal)
  const wrong = mode === 'kcal' && (known === null || known > 20_000)

  useEffect(() => {
    document.getElementById('comi')?.focus()
  }, [])

  function submit() {
    setTried(true)
    if (!typed) {
      document.getElementById('comi')?.focus()
      return
    }
    if (wrong) return
    actions.eat(
      slot,
      { place: out ? 'out' : 'home', name: typed, items: mode === 'none' ? null : items },
      mode === 'kcal' && known !== null ? { kcal: known } : mode === 'none' ? { kcal: null } : undefined,
    )
    onClose()
  }

  return (
    <>
      <Sheet low open onClose={onClose} label="O que você comeu">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
          className={cn(SHEET, 'gap-4! max-md:min-h-[70dvh]')}
        >
          <SheetTop onClose={onClose}>
            <h2 className="m-0 font-display text-[20px] leading-tight font-semibold tracking-[-0.03em]">
              O que teve {inMeal(slot)}?
            </h2>
            <p className="m-0 mt-0.5 text-[13.5px] text-fg-2">{capital(mealOn(slot, clock.today))}</p>
          </SheetTop>
          <div role="group" aria-label="Onde" className="flex gap-2">
            <Pill on={out} onClick={() => setOut(true)}>
              Fora
            </Pill>
            <Pill on={!out} onClick={() => setOut(false)}>
              Em casa
            </Pill>
          </div>
          {keep ? (
            <Input label="Nome" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          ) : null}
          <div className="flex flex-col gap-1.5">
            <AddFood
              id="comi"
              lines={lines}
              large
              label={showCounts ? 'O que e quanto' : 'O que você comeu'}
              placeholder={lines.lines.length ? 'mais um alimento' : 'arroz 6 colheres, bife 1'}
            />
            {tried && !typed ? (
              <p role="alert" className="m-0 text-caption font-medium text-danger-fg">
                ! Escreva o que você comeu.
              </p>
            ) : null}
          </div>
          {lines.lines.length > 5 ? null : <Ideas text={lines.text} onText={lines.setText} />}
          {mode === 'foods' && (showCounts || items.length) ? (
            <>
              <LivePlate {...{ food, items }} label="Conta da refeição" noun="alimento" />
              {showCounts ? (
                <FoodLines
                  {...{ lines, book, showCounts }}
                  onLabel={(n, use) => setLabel({ name: n, use })}
                />
              ) : null}
            </>
          ) : null}
          {showCounts ? (
            <div className="flex flex-col gap-2">
              <h3 className="m-0 font-sans text-[13px] font-medium text-fg-3">Se não souber</h3>
              <div className="flex flex-wrap gap-2">
                <Pill on={mode === 'kcal'} onClick={() => setMode(mode === 'kcal' ? 'foods' : 'kcal')}>
                  Sei só as calorias
                </Pill>
                <Pill on={mode === 'none'} onClick={() => setMode(mode === 'none' ? 'foods' : 'none')}>
                  Deixar sem conta
                </Pill>
              </div>
              {mode === 'kcal' ? (
                <Input
                  label="Calorias da refeição"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={6}
                  placeholder="650"
                  inputClassName="tabular"
                  value={kcal}
                  error={tried && wrong ? 'Escreva um número, como 650.' : undefined}
                  hint="Os macros deste dia ficam sem esta refeição."
                  onChange={(e) => setKcal(e.target.value)}
                />
              ) : (
                <p className="m-0 text-caption text-fg-3">
                  Sem conta, o dia aparece como incompleto e fica fora da média.
                </p>
              )}
            </div>
          ) : null}
          <Button type="submit">Marcar {mealName(slot)}</Button>
        </form>
      </Sheet>
      {label ? (
        <OwnFoodForm
          name={label.name}
          actions={actions}
          onSaved={(row) => {
            label.use(row)
            setLabel(null)
          }}
          onClose={() => setLabel(null)}
        />
      ) : null}
    </>
  )
}
