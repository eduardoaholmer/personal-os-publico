import { useState } from 'react'

import {
  Art,
  Button,
  fieldClass,
  FormSheet,
  IconArrowDown,
  IconArrowUp,
  IconClose,
  IconPlus,
  Input,
  Switch,
} from '@/components/ui'
import { cn } from '@/lib/cn'

import { type FoodActions, type ReadyFood } from '../hooks'
import balanca from '../img/balanca.svg'
import { whole } from '../labels'
import { alive } from '../logic'
import { toNumber } from '../numbers'
import { decimal } from '../phrase'
import { type Goal, type Meal, type MealIcon } from '../types'
import { capital } from '../words'
import { MEAL_ICONS } from './meal-icons'
import { MealGlyph } from './parts'

type Row = { key: string; row: Meal | null; name: string; at_time: string; icon: MealIcon; hidden: boolean }
const ICONS = Object.keys(MEAL_ICONS) as MealIcon[]
const GOALS = [
  { key: 'kcal', label: 'Calorias (kcal)', most: 20_000 },
  { key: 'protein', label: 'Proteína (g)', most: 2000 },
  { key: 'carbs', label: 'Carboidrato (g)', most: 2000 },
  { key: 'fat', label: 'Gordura (g)', most: 2000 },
] as const

/** Suas refeições, quantas quiser, e a meta do dia, sempre digitada. */
export function MealsForm({
  food,
  actions,
  onClose,
}: {
  food: ReadyFood
  actions: FoodActions
  onClose: () => void
}) {
  const { data, goal: saved, showCounts } = food
  const [rows, setRows] = useState<Row[]>(() =>
    alive(data.meals)
      .sort((a, b) => a.position - b.position || a.at_time.localeCompare(b.at_time))
      .map((m) => ({ key: m.id, row: m, name: m.name, at_time: m.at_time, icon: m.icon, hidden: m.hidden })),
  )
  const [goal, setGoal] = useState(() => ({
    kcal: saved.kcal === null ? '' : decimal(saved.kcal),
    protein: saved.protein === null ? '' : decimal(saved.protein),
    carbs: saved.carbs === null ? '' : decimal(saved.carbs),
    fat: saved.fat === null ? '' : decimal(saved.fat),
  }))
  const [counts, setCounts] = useState(showCounts)
  const [tried, setTried] = useState(false)

  const change = (key: string, patch: Partial<Row>) =>
    setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  function shift(index: number, by: -1 | 1) {
    const next = [...rows]
    const [row] = next.splice(index, 1)
    if (row) next.splice(index + by, 0, row)
    setRows(next)
  }

  const value = (key: keyof Goal) => (goal[key].trim() ? toNumber(goal[key]) : null)
  const wrong = (key: keyof Goal, most: number) => {
    if (!goal[key].trim()) return false
    const n = value(key)
    return n === null || n <= 0 || n > most
  }
  const macros = [value('protein'), value('carbs'), value('fat')]
  const energy = macros.every((n) => n !== null)
    ? (macros[0] ?? 0) * 4 + (macros[1] ?? 0) * 4 + (macros[2] ?? 0) * 9
    : null
  const kcal = value('kcal')
  const gap = energy !== null && kcal ? Math.round(kcal - energy) : null

  function submit() {
    setTried(true)
    if (rows.some((r) => !r.name.trim() || !r.at_time)) return
    if (counts && GOALS.some(({ key, most }) => wrong(key, most))) return
    rows.forEach((r, position) => {
      const fields = {
        name: capital(r.name.trim()).slice(0, 40),
        at_time: r.at_time.slice(0, 5),
        icon: r.icon,
        position,
        hidden: r.hidden,
      }
      const before = r.row
      const changed =
        !before || (Object.keys(fields) as Array<keyof typeof fields>).some((k) => before[k] !== fields[k])
      if (changed) actions.saveMeal(before, fields)
    })
    const next: Goal = counts
      ? { kcal, protein: macros[0] ?? null, carbs: macros[1] ?? null, fat: macros[2] ?? null }
      : saved
    const goalChanged = GOALS.some(({ key }) => next[key] !== saved[key])
    if (goalChanged || counts !== showCounts) actions.saveGoal(next, counts)
    onClose()
  }

  return (
    <FormSheet title="Refeições e meta" submit="Salvar" wide onSubmit={submit} onClose={onClose}>
      <div className="grid gap-8 md:grid-cols-2">
        <section aria-labelledby="suas-refeicoes" className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h3 id="suas-refeicoes" className="m-0 font-display text-widget">
              Suas refeições
            </h3>
            <p className="m-0 text-ui text-fg-2">Quantas quiser, na ordem do seu dia.</p>
          </div>
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((r, index) => {
              const name = r.name.trim() || 'refeição nova'
              return (
                <li key={r.key} className="flex flex-col gap-2 border-t border-divider py-3 first:border-t-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Ícone de ${name}: ${MEAL_ICONS[r.icon].name}. Trocar`}
                      onClick={() =>
                        change(r.key, { icon: ICONS[(ICONS.indexOf(r.icon) + 1) % ICONS.length] ?? 'prato' })
                      }
                      className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-item border-0 bg-accent/12 p-0 text-link focus-visible:shadow-focus"
                    >
                      <MealGlyph icon={r.icon} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <input
                        aria-label={`Nome da refeição ${index + 1}`}
                        autoComplete="off"
                        maxLength={40}
                        placeholder="Ceia"
                        value={r.name}
                        aria-invalid={(tried && !r.name.trim()) || undefined}
                        onChange={(e) => change(r.key, { name: e.target.value })}
                        className={fieldClass}
                      />
                    </div>
                    <div className="w-[128px] shrink-0">
                      <input
                        type="time"
                        aria-label={`Horário de ${name}`}
                        value={r.at_time}
                        aria-invalid={(tried && !r.at_time) || undefined}
                        onChange={(e) => change(r.key, { at_time: e.target.value })}
                        className={cn(fieldClass, 'tabular')}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1 pl-[52px]">
                    <Switch
                      checked={!r.hidden}
                      onCheckedChange={(on) => change(r.key, { hidden: !on })}
                      aria-label={`${capital(name)} no plano`}
                      label={
                        <span className="text-caption text-fg-2">{r.hidden ? 'Escondida' : 'No plano'}</span>
                      }
                      className="flex-1"
                    />
                    <Button
                      variant="text"
                      size="sm"
                      className="px-3"
                      aria-label={`Subir ${name}`}
                      disabled={index === 0}
                      onClick={() => shift(index, -1)}
                    >
                      <IconArrowUp size={16} />
                    </Button>
                    <Button
                      variant="text"
                      size="sm"
                      className="px-3"
                      aria-label={`Descer ${name}`}
                      disabled={index === rows.length - 1}
                      onClick={() => shift(index, 1)}
                    >
                      <IconArrowDown size={16} />
                    </Button>
                    {r.row ? null : (
                      <Button
                        variant="text"
                        size="sm"
                        className="px-3"
                        aria-label={`Tirar ${name}`}
                        onClick={() => setRows(rows.filter((other) => other.key !== r.key))}
                      >
                        <IconClose size={14} />
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
          {tried && rows.some((r) => !r.name.trim() || !r.at_time) ? (
            <p role="alert" className="m-0 text-caption font-medium text-danger-fg">
              ! Toda refeição precisa de nome e horário.
            </p>
          ) : null}
          <Button
            variant="glass"
            onClick={() =>
              setRows([
                ...rows,
                {
                  key: crypto.randomUUID(),
                  row: null,
                  name: '',
                  at_time: '22:00',
                  icon: 'cafe',
                  hidden: false,
                },
              ])
            }
          >
            <IconPlus size={16} />
            Nova refeição
          </Button>
          <p className="m-0 text-caption text-fg-3">
            Desligar esconde do plano e guarda o que já foi escrito.
          </p>
        </section>
        <section aria-labelledby="meta-do-dia" className="flex min-w-0 flex-col gap-4">
          <div className="flex items-start gap-3">
            <div className="flex flex-1 flex-col gap-1">
              <h3 id="meta-do-dia" className="m-0 font-display text-widget">
                Meta do dia
              </h3>
              <p className="m-0 text-ui text-fg-2">Os números são seus. O app não sugere meta.</p>
            </div>
            <Art src={balanca} size={72} className="-mt-2" />
          </div>
          {counts ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                {GOALS.map(({ key, label, most }) => (
                  <Input
                    key={key}
                    label={label}
                    inputMode="decimal"
                    autoComplete="off"
                    maxLength={6}
                    placeholder="sem meta"
                    inputClassName="tabular"
                    value={goal[key]}
                    error={tried && wrong(key, most) ? 'Confira esse número.' : undefined}
                    onChange={(e) => setGoal({ ...goal, [key]: e.target.value })}
                  />
                ))}
              </div>
              <p role="status" className="m-0 text-caption text-fg-2">
                {energy === null
                  ? 'Todos os campos são opcionais.'
                  : `Esses macros somam ${whole(energy)} kcal${
                      gap === null
                        ? ''
                        : gap === 0
                          ? ', igual à meta de calorias'
                          : `, ${whole(Math.abs(gap))} ${gap > 0 ? 'abaixo' : 'acima'} da meta de calorias`
                    }.`}
              </p>
            </>
          ) : null}
          <div className="rounded-card border border-line bg-field px-4 py-2">
            <Switch
              checked={counts}
              onCheckedChange={setCounts}
              className="w-full flex-row-reverse justify-between"
              label={
                <span className="flex flex-col">
                  <span className="text-ui font-medium">Mostrar calorias e macros</span>
                  <span className="text-caption text-fg-3">
                    desligado, a tela fica só com plano e compras
                  </span>
                </span>
              }
            />
          </div>
        </section>
      </div>
    </FormSheet>
  )
}
