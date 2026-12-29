import { useMemo } from 'react'

import { colorOf, useActiveWorkspaces } from '@/features/workspaces'

import { type DayItems } from '../items'
import { ChipButton, TimedItemButton } from './parts'
import { useOpenItem } from './useOpenItem'

type Props = { day: DayItems; today: string; timeZone: string; googleEnabled: boolean }

/** Itens de um dia em ordem de horário. Abre cada item onde ele se edita. */
export function DayList({ day, today, timeZone, googleEnabled }: Props) {
  const { active } = useActiveWorkspaces()
  const { open, details } = useOpenItem({ today, timeZone, googleEnabled })
  const dot = useMemo(() => {
    const byId = new Map(active.map((w) => [w.id, colorOf(w.color).dot]))
    return (id: string | null) => (id ? byId.get(id) : undefined) ?? 'bg-fg-3'
  }, [active])

  return (
    <>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {day.chips.map((chip) => (
          <li key={chip.key}>
            <ChipButton chip={chip} dot={dot} onClick={() => open(chip)} />
          </li>
        ))}
        {day.timed.map((item) => (
          <li key={item.key}>
            <TimedItemButton
              item={item}
              dot={dot}
              timeZone={timeZone}
              onClick={() => open(item)}
              className="min-h-11 rounded-item px-2 hover:bg-hover"
            />
          </li>
        ))}
      </ul>
      {details}
    </>
  )
}
