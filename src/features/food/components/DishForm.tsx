import { useEffect, useState } from 'react'

import { FormSheet, Input, Switch } from '@/components/ui'

import { type FoodActions, type ReadyFood } from '../hooks'
import { count, mealOn } from '../labels'
import { dishTimes, type Slot } from '../logic'
import { groceryKey } from '../shopping'
import { type Dish, type OwnFood } from '../types'
import { type Line, useLines } from '../useLines'
import { capital } from '../words'
import { AddFood, FoodLines } from './FoodLines'
import { Ideas, LivePlate } from './LivePlate'
import { OwnFoodForm } from './OwnFoodForm'
import { Stepper, TextButton } from './parts'

/** Prato: os ingredientes com quantidade fazem a conta por porção e a lista de compras. */
export function DishForm({
  food,
  actions,
  row,
  name: startName = '',
  ingredients = '',
  next,
  onSaved,
  onClose,
}: {
  food: ReadyFood
  actions: FoodActions
  row: Dish | null
  name?: string
  /** Texto que já vem no campo dos ingredientes. */
  ingredients?: string
  /** A próxima vez dele no plano. */
  next: Slot | null
  onSaved: (dish: Dish) => void
  onClose: () => void
}) {
  const { book, showCounts, data, clock, pantry } = food
  const [name, setName] = useState(row?.name ?? startName)
  const [servings, setServings] = useState(row?.servings ?? 1)
  const [prep, setPrep] = useState(row?.prep_minutes ? String(row.prep_minutes) : '')
  const [freezer, setFreezer] = useState(row?.freezer ?? false)
  const [tried, setTried] = useState(false)
  const [label, setLabel] = useState<{ name: string; use: (row: OwnFood) => void } | null>(null)
  const lines = useLines(row?.items ?? [], book, ingredients)
  const items = lines.items()
  const minutes = prep.trim() ? Number(prep) : null
  const wrongPrep = minutes !== null && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440)
  const same = data.dishes.some(
    (d) => !d.deleted_at && d.id !== row?.id && d.name.trim().toLowerCase() === name.trim().toLowerCase(),
  )
  const times = row ? (dishTimes(data.entries, clock.today).get(row.id) ?? 0) : 0

  // Prato novo começa no nome, ou nos ingredientes se o nome já veio pronto.
  useEffect(() => {
    if (!row) document.getElementById(startName ? 'ingredientes' : 'nome-do-prato')?.focus()
  }, [row, startName])

  function submit() {
    setTried(true)
    if (!name.trim() || same || wrongPrep) return
    onSaved(
      actions.saveDish(row, {
        name: capital(name.trim()).slice(0, 80),
        items: items.slice(0, 60),
        servings,
        prep_minutes: minutes,
        freezer,
      }),
    )
  }

  const always = (line: Line) => {
    const buy = book.buyName(line)
    const key = groceryKey(buy)
    const on = pantry.always(key)
    return (
      <TextButton
        className={on ? 'text-fg-2' : undefined}
        onClick={() => actions.setAlways({ key, name: buy }, !on)}
      >
        <span className="sr-only">{buy}: </span>
        {on ? '✓ sempre tenho' : 'vai para a lista'}
        <span className="sr-only">. Trocar para {on ? 'vai para a lista' : 'sempre tenho'}</span>
      </TextButton>
    )
  }

  return (
    <>
      <FormSheet
        title={row ? row.name : 'Novo prato'}
        submit={row ? 'Salvar' : 'Criar prato'}
        wide
        onSubmit={submit}
        onDelete={
          row
            ? () => {
                actions.removeDish(row)
                onClose()
              }
            : undefined
        }
        onClose={onClose}
      >
        {row ? (
          <p className="m-0 text-caption text-fg-2">
            {count(times, 'vez', 'vezes')} no último mês
            {next ? `, a próxima é ${mealOn(next, clock.today)}` : ''}
          </p>
        ) : null}
        <Input
          id="nome-do-prato"
          label="Nome do prato"
          autoComplete="off"
          maxLength={80}
          placeholder="Almoço de sempre"
          value={name}
          error={
            tried && !name.trim()
              ? 'Dê um nome ao prato.'
              : tried && same
                ? 'Você já tem um prato com esse nome.'
                : undefined
          }
          onChange={(e) => setName(e.target.value)}
        />
        <section aria-label="Ingredientes" className="flex flex-col gap-2">
          <AddFood
            id="ingredientes"
            lines={lines}
            label="O que vai no prato"
            placeholder={
              lines.lines.length ? 'mais um ingrediente' : 'arroz 6 colheres, feijão 1 concha, 1 bife, alface'
            }
          />
          {row || lines.lines.length > 5 ? null : <Ideas text={lines.text} onText={lines.setText} />}
        </section>
        <LivePlate
          {...{ food, items }}
          label="Conta por porção"
          per={servings}
          unit={servings === 1 ? 'kcal' : 'kcal por porção'}
        />
        <section aria-label="Lista de ingredientes" className="flex flex-col">
          <FoodLines
            {...{ lines, book, showCounts }}
            onLabel={(n, use) => setLabel({ name: n, use })}
            extra={always}
          />
        </section>
        <div className="grid items-start gap-3 sm:grid-cols-2">
          <div className="flex min-h-[58px] items-center justify-between gap-3 rounded-card border border-line bg-field py-1.5 pr-1.5 pl-4">
            <span className="text-ui font-medium">Rende</span>
            <Stepper
              label="porções que rende"
              value={servings}
              text={count(servings, 'porção', 'porções')}
              onLess={() => setServings(Math.max(1, servings - 1))}
              onMore={() => setServings(Math.min(50, servings + 1))}
            />
          </div>
          <div className="flex min-h-[58px] items-center justify-between gap-3 rounded-card border border-line bg-field py-1.5 pr-4 pl-4">
            <label htmlFor="preparo" className="text-ui font-medium">
              Preparo
            </label>
            <span className="flex items-center gap-2 text-ui text-fg-2">
              <input
                id="preparo"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                placeholder="—"
                value={prep}
                aria-invalid={wrongPrep || undefined}
                aria-describedby={wrongPrep ? 'preparo-erro' : undefined}
                onChange={(e) => setPrep(e.target.value)}
                className="h-11 w-16 rounded-control border border-line-field bg-transparent text-center font-display text-[17px] font-semibold text-fg-1 tabular outline-none focus-visible:shadow-focus aria-invalid:border-danger/60"
              />
              min
            </span>
            {wrongPrep ? (
              <span id="preparo-erro" role="alert" className="sr-only">
                O preparo precisa ser um número de minutos.
              </span>
            ) : null}
          </div>
          <div className="rounded-card border border-line bg-field px-4 py-2 sm:col-span-2">
            <Switch
              checked={freezer}
              onCheckedChange={setFreezer}
              className="w-full flex-row-reverse justify-between"
              label={
                <span className="flex flex-col">
                  <span className="text-ui font-medium">Tirar do congelador</span>
                  <span className="text-caption text-fg-3">avisa na véspera, às 20h</span>
                </span>
              }
            />
          </div>
        </div>
        {showCounts ? (
          <p className="m-0 text-caption text-fg-3">Valores: tabela TACO, da Unicamp. Medidas: IBGE.</p>
        ) : null}
      </FormSheet>
      {label ? (
        <OwnFoodForm
          name={label.name}
          actions={actions}
          onSaved={(saved) => {
            label.use(saved)
            setLabel(null)
          }}
          onClose={() => setLabel(null)}
        />
      ) : null}
    </>
  )
}
