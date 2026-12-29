import { type FormEvent, useId, useState } from 'react'

import { Button, fieldClass, IconCheck, Pane } from '@/components/ui'
import { useCaptureTask } from '@/features/capture'
import { cn } from '@/lib/cn'

export type GuideStep = {
  title: string
  meta: string
  done: boolean
  /** Botão do passo (ex.: "Instalar", só quando o navegador oferece). */
  action?: { label: string; onClick: () => void }
}
export type Guide = { steps: GuideStep[]; onDismiss: () => void }

/** Primeiro dia: no lugar do "Agora", um campo só e três passos curtos. */
export function FirstDay({ steps, onDismiss }: Guide) {
  const id = useId()
  const capture = useCaptureTask()
  const [text, setText] = useState('')
  const current = steps.findIndex((step) => !step.done)
  function save(event: FormEvent) {
    event.preventDefault()
    if (capture.save(capture.parse(text))) setText('')
  }
  return (
    <Pane aria-labelledby={id} className="grid gap-7 md:grid-cols-2 md:gap-9 md:p-6 xl:p-7">
      <form onSubmit={save} className="flex min-w-0 flex-col justify-center gap-3">
        <h2
          id={id}
          className="m-0 font-display text-[26px] leading-[1.08] font-semibold tracking-[-0.035em] text-balance md:text-[30px] xl:text-[34px]"
        >
          O que está na sua cabeça?
        </h2>
        <p className="m-0 text-[14.5px] text-fg-2">
          Escreva do seu jeito. O app entende a data, a hora e o espaço.
        </p>
        <div className="flex gap-2.5">
          <label htmlFor={`${id}-campo`} className="sr-only">
            Primeira tarefa
          </label>
          <input
            id={`${id}-campo`}
            value={text}
            maxLength={500}
            autoComplete="off"
            placeholder="Pagar o condomínio amanhã às 10h"
            onChange={(event) => setText(event.target.value)}
            className={cn(fieldClass, 'min-w-0 rounded-full px-[18px]')}
          />
          <Button type="submit">Guardar</Button>
        </div>
      </form>
      <div className="flex min-w-0 flex-col">
        <ol aria-label="Primeiros passos" className="m-0 flex list-none flex-col p-0">
          {steps.map((step, i) => (
            <li
              key={step.title}
              className="flex min-h-[58px] items-center gap-3.5 border-t border-divider py-1.5 text-[15px] first:border-t-0"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold',
                  step.done
                    ? 'text-on-step step-up'
                    : i === current
                      ? 'text-lume shadow-lume inset-ring-2 inset-ring-lume'
                      : 'inset-ring-[1.5px] inset-ring-line-strong',
                )}
              >
                {step.done ? <IconCheck size={14} /> : i + 1}
              </span>
              <p className="m-0 min-w-0 flex-1 leading-snug font-medium">
                {step.title}
                <span className="sr-only">{step.done ? ' (feito)' : ' (a fazer)'}</span>
                <span className="block text-[13px] font-normal break-words text-fg-3">{step.meta}</span>
              </p>
              {step.action && !step.done ? (
                <Button size="sm" variant="glass" onClick={step.action.onClick}>
                  {step.action.label}
                </Button>
              ) : null}
            </li>
          ))}
        </ol>
        <Button variant="text" size="sm" className="-ml-3.5 self-start" onClick={onDismiss}>
          Dispensar guia
        </Button>
      </div>
    </Pane>
  )
}
