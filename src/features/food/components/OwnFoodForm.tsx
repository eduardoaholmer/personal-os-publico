import { useState } from 'react'

import { FormSheet, Input } from '@/components/ui'

import { newOwnRow } from '../api'
import { type FoodActions } from '../hooks'
import { toNumber } from '../numbers'
import { decimal } from '../phrase'
import { type OwnFood } from '../types'
import { capital } from '../words'

const FIELDS = [
  { key: 'kcal', label: 'Calorias', unit: 'kcal', most: 10_000 },
  { key: 'protein', label: 'Proteína', unit: 'g', most: 2000 },
  { key: 'carbs', label: 'Carboidrato', unit: 'g', most: 2000 },
  { key: 'fat', label: 'Gordura', unit: 'g', most: 2000 },
] as const
type Key = (typeof FIELDS)[number]['key'] | 'portion_g'

/** Alimento do rótulo: o que a tabela não tem, copiado da embalagem uma vez. */
export function OwnFoodForm({
  row,
  name: startName,
  actions,
  onSaved,
  onClose,
}: {
  row?: OwnFood | null
  name: string
  actions: FoodActions
  onSaved: (row: OwnFood) => void
  onClose: () => void
}) {
  const [name, setName] = useState(row?.name ?? capital(startName))
  const [values, setValues] = useState<Record<Key, string>>(() => ({
    portion_g: row ? decimal(row.portion_g) : '',
    kcal: row ? decimal(row.kcal) : '',
    protein: row ? decimal(row.protein) : '',
    carbs: row ? decimal(row.carbs) : '',
    fat: row ? decimal(row.fat) : '',
  }))
  const [tried, setTried] = useState(false)
  const read = (key: Key) => toNumber(values[key])
  const portion = read('portion_g')
  const problem = (key: Key, most: number) => {
    if (!tried) return undefined
    const value = read(key)
    if (value === null) return 'Copie o número do rótulo.'
    if (key === 'portion_g' && !value) return 'A porção precisa ser maior que zero.'
    return value > most ? 'Esse número parece alto demais.' : undefined
  }
  const bind = (key: Key) => ({
    inputMode: 'decimal' as const,
    autoComplete: 'off',
    maxLength: 9,
    inputClassName: 'tabular',
    value: values[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setValues({ ...values, [key]: e.target.value }),
  })

  function submit() {
    setTried(true)
    const [kcal, protein, carbs, fat] = FIELDS.map(({ key, most }) => {
      const value = read(key)
      return value !== null && value <= most ? value : null
    })
    if (!name.trim() || !portion || portion > 5000) return
    if (kcal == null || protein == null || carbs == null || fat == null) return
    const fields = { name: name.trim().slice(0, 80), portion_g: portion, kcal, protein, carbs, fat }
    const id = actions.saveOwn(row ?? null, fields)
    onSaved(newOwnRow({ id, ...fields }))
  }

  return (
    <FormSheet title="Alimento do rótulo" submit="Salvar alimento" onSubmit={submit} onClose={onClose}>
      <p className="m-0 text-ui text-fg-2">
        Para o que não está na tabela. Copie da embalagem uma vez, com os números da porção.
      </p>
      <Input
        label="Nome"
        autoComplete="off"
        maxLength={80}
        value={name}
        error={tried && !name.trim() ? 'Dê um nome ao alimento.' : undefined}
        onChange={(e) => setName(e.target.value)}
      />
      <Input
        label="Porção do rótulo, em gramas"
        placeholder="40"
        hint="Se a embalagem disser ml, use o mesmo número."
        error={problem('portion_g', 5000)}
        {...bind('portion_g')}
      />
      <div className="grid grid-cols-2 gap-3">
        {FIELDS.map(({ key, label, unit, most }) => (
          <Input
            key={key}
            label={`${label} (${unit})`}
            placeholder="0"
            error={problem(key, most)}
            {...bind(key)}
          />
        ))}
      </div>
    </FormSheet>
  )
}
