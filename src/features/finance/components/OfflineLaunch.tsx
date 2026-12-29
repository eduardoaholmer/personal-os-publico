import { useRef, useState } from 'react'

import { Pane } from '@/components/ui'

import { type Finance, type FinanceActions, usePhrase } from '../hooks'
import { type Phrase } from '../phrase'
import { LaunchField } from './LaunchField'
import { Reading } from './Reading'

/** Sem conexão não há o que mostrar, mas lançar continua: o gasto espera na fila. */
export function OfflineLaunch({
  finance,
  actions,
  onFields,
}: {
  finance: Finance
  actions: FinanceActions
  onFields: (phrase: Phrase) => void
}) {
  const field = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const phrase = usePhrase(text, finance)
  return (
    <Pane as="section" aria-label="Sem conexão" className="items-start md:p-[26px]!">
      <div className="flex max-w-[560px] flex-col gap-2">
        <h2 className="m-0 font-display text-[22px] leading-tight font-semibold tracking-[-0.02em]">
          Nada fica guardado no aparelho
        </h2>
        <p className="m-0 text-[15px] leading-normal text-fg-2">
          Por isso a tela não abre sem conexão. O campo de lançar continua aqui: o gasto espera na fila e sobe
          depois.
        </p>
      </div>
      <div className="w-full max-w-[560px]">
        <LaunchField
          value={text}
          field={field}
          onChange={setText}
          onSubmit={() => {
            const done = actions.launch(phrase, { categoryId: phrase.category?.id ?? null, cardId: null })
            if (done) setText('')
            return Boolean(done)
          }}
          onFields={() => onFields(phrase)}
        >
          <Reading {...{ phrase, finance }} seen={null} view={null} money={actions.money} onCard={() => {}} />
        </LaunchField>
      </div>
    </Pane>
  )
}
