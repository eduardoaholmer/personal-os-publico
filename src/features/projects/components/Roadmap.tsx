import { Button, IconPlus } from '@/components/ui'

import { Ladder } from './Ladder'
import { Road, type RoadmapProps } from './Road'

/** Os marcos no tempo, com as tarefas e as decisões no dia delas. */
export function Roadmap({ wide, ...props }: RoadmapProps & { wide: boolean }) {
  if (props.view.milestones.length) return wide ? <Road {...props} /> : <Ladder {...props} />
  return (
    <div className="flex flex-col items-center gap-3 px-5 pt-10 pb-11 text-center md:px-6 md:pt-14 md:pb-[60px]">
      <svg aria-hidden="true" viewBox="0 0 220 84" fill="none" className="mb-1 h-[84px] w-[220px]">
        <path
          d="M4 36C40 34 52 14 92 14s56 20 84 21 28-3 40-3v20c-12 0-12-3-40-3s-44 21-84 21S40 50 4 48z"
          strokeWidth="1.3"
          strokeDasharray="4 4"
          style={{ fill: 'var(--road-ahead)', stroke: 'var(--road-line)' }}
        />
        <path
          d="m176 32 10 10-10 10-10-10z"
          strokeWidth="2.2"
          strokeLinejoin="round"
          style={{ fill: 'var(--road-ring)', stroke: 'var(--violet-soft)' }}
        />
      </svg>
      <p className="m-0 font-display text-[19px] leading-tight font-semibold tracking-[-0.02em]">
        A estrada começa no primeiro marco
      </p>
      <p className="m-0 max-w-[44ch] text-[14.5px] text-fg-2">
        Um marco é uma entrega com data. Com ele, dá para ver o que falta, quando e se cabe no seu ritmo.
      </p>
      <Button onClick={(event) => props.onAdd(event.currentTarget)}>
        <IconPlus size={16} />
        Criar marco
      </Button>
    </div>
  )
}
