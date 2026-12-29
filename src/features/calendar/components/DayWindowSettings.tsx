import { Select, SettingsPane, toast } from '@/components/ui'
import { preferencesOf, useProfile, useUpdateProfile } from '@/features/profile'
import { clockText, spanText } from '@/lib/duration'

import { type DayWindow, dayWindowOf } from '../free'

const HALF_HOURS = Array.from({ length: 49 }, (_, i) => i * 30)

/** Preferências: das que horas às que horas o Calendário conta horas livres. */
export function DayWindowSettings() {
  const profile = useProfile()
  const update = useUpdateProfile()
  const window = dayWindowOf(preferencesOf(profile.data).day_window)

  const save = (patch: Partial<DayWindow>) =>
    update.mutate(
      { preferences: { day_window: { ...window, ...patch } } },
      { onError: () => toast({ message: 'Não deu para salvar o horário. Tente de novo.' }) },
    )

  return (
    <SettingsPane title="Horas livres" now={`${spanText(window.end - window.start)} por dia`}>
      <p className="m-0 max-w-[60ch] text-[14px] text-fg-2">
        O Calendário conta como livre o que sobra entre estes horários.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Select
          label="Começo do dia"
          disabled={!profile.data}
          value={window.start}
          onChange={(e) => save({ start: Number(e.target.value) })}
        >
          {HALF_HOURS.filter((m) => m <= window.end - 60).map(option)}
        </Select>
        <Select
          label="Fim do dia"
          disabled={!profile.data}
          value={window.end}
          onChange={(e) => save({ end: Number(e.target.value) })}
        >
          {HALF_HOURS.filter((m) => m >= window.start + 60).map(option)}
        </Select>
      </div>
    </SettingsPane>
  )
}

const option = (minutes: number) => (
  <option key={minutes} value={minutes}>
    {clockText(minutes)}
  </option>
)
