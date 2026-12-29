import { type ComponentProps, type CSSProperties } from 'react'

import { Pane } from '@/components/ui'

import { NewHabit } from './NewHabit'

const IDEAS = ['Ler 20 minutos todo dia às 22h', 'Treinar 3 vezes por semana', 'Meditar seg, qua e sex às 7h']
const GROWTH = [
  { width: 5, glow: 0, label: '1 dia' },
  { width: 30, glow: 33, label: '1 semana' },
  { width: 100, glow: 100, label: '3 semanas' },
]

/** Nenhum hábito ainda: a corda crescendo e a frase para criar o primeiro. */
export function FirstHabit({
  space,
  ...props
}: Omit<ComponentProps<typeof NewHabit>, 'ideas'> & {
  /** O espaço escolhido, quando há hábitos em outros. */
  space?: string
}) {
  return (
    <Pane aria-label="Primeiro hábito" className="gap-5! overflow-hidden px-4! py-5! md:p-[26px]!">
      {space ? null : (
        <ul aria-label="Como a corda cresce" className="m-0 mb-1 flex list-none flex-col gap-3 p-0">
          {GROWTH.map(({ width, glow, label }, i) => (
            <li key={label} className="flex items-center gap-3.5">
              <i
                aria-hidden="true"
                className="block h-6 min-w-3.5 animate-unroll rounded-full rope"
                style={
                  {
                    flex: `0 1 ${width}%`,
                    animationDelay: `${i * 120}ms`,
                    '--a': '0%',
                    '--b': `${glow}%`,
                  } as CSSProperties
                }
              />
              <span className="shrink-0 text-[13.5px] whitespace-nowrap text-fg-2">{label}</span>
            </li>
          ))}
        </ul>
      )}
      <div>
        <h2 className="m-0 font-display text-[22px] leading-[1.15] font-semibold tracking-[-0.03em] md:text-[24px]">
          {space ? `Nenhum hábito em ${space}` : 'Comece com um só'}
        </h2>
        <p className="m-0 mt-1 text-[14.5px] leading-normal text-fg-2">
          {space
            ? 'O que você criar aqui já nasce neste espaço.'
            : 'Escreva como falaria. Cada dia feito aumenta a corda, e o número do lado conta sozinho.'}
        </p>
      </div>
      <NewHabit {...props} ideas={space ? undefined : IDEAS} />
    </Pane>
  )
}
