import { Pane } from '@/components/ui'

import { BlankSheet } from './BlankSheet'

const HINTS = [
  ['[ ]', 'começa um item para marcar, que pode virar tarefa'],
  ['[[', 'liga a nota a uma tarefa, projeto ou curso'],
  ['##', 'faz um título no meio do texto'],
]

/** Nenhuma nota ainda: a folha em branco já está aberta, com os três atalhos que ajudam a escrever. */
export function FirstNote({
  space,
  onKeep,
  onOpen,
}: {
  /** O espaço do filtro em uso, quando é só nele que não há nota. */
  space?: string
  onKeep: (text: string) => void
  onOpen: (text: string) => void
}) {
  return (
    <Pane
      aria-label="Primeira nota"
      className="grid! grid-cols-[minmax(0,1fr)] gap-[18px]! py-[22px]! md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:items-stretch md:gap-7! md:px-[30px]! md:py-7!"
    >
      <div className="max-md:order-2">
        <h2 className="m-0 font-display text-[23px] leading-tight font-semibold tracking-[-0.03em] md:text-[26px]">
          {space ? `Nenhuma nota em ${space}` : 'Comece por uma linha'}
        </h2>
        <p className="m-0 mt-2 max-w-[44ch] text-[15px] text-fg-2">
          Ata, ideia, resumo de aula, lista. Escreva na folha: a primeira linha vira o título e o resto se
          ajeita depois.
        </p>
        <ul className="m-0 mt-3.5 flex list-none flex-col p-0">
          {HINTS.map(([keys, text]) => (
            <li
              key={keys}
              className="flex min-h-[50px] items-center gap-3.5 border-t border-divider text-[14.5px] text-fg-2"
            >
              <kbd className="w-[46px] shrink-0 rounded-[7px] bg-fill-strong py-1 text-center font-mono text-[13px] font-medium text-fg-1">
                {keys}
              </kbd>
              {text}
            </li>
          ))}
        </ul>
      </div>
      <BlankSheet
        hint="A primeira linha é o título"
        placeholder="Escreva aqui. A primeira linha vira o título."
        onKeep={onKeep}
        onOpen={onOpen}
        className="min-h-[190px] md:min-h-[300px]"
      />
    </Pane>
  )
}
