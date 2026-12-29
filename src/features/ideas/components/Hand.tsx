import { type FormEvent, useEffect, useId, useRef, useState } from 'react'

import { Button, fieldClass, IconArrowRight, IconCheck, quietButton } from '@/components/ui'
import { cn } from '@/lib/cn'
import { answerOf, type IdeaAnswer, MAX_ANSWER, stageOf } from '@/lib/idea-rules'

import { type IdeaActions, type IdeaOverview } from '../hooks'
import { stepOf } from '../line'
import { type Idea } from '../types'
import { bornText, projectText, QUESTIONS, quietText } from '../words'
import { Photo } from './parts'

/** O que está sendo escrito em cada pergunta, para trocar de foto sem perder. */
export type Drafts = Record<string, string | undefined>

/** A foto na mão: três perguntas, uma aberta por vez. Cada resposta revela mais um pouco. */
export function Hand({
  idea,
  overview,
  actions,
  drafts,
  onDraft,
  onTouch,
  onLeave,
  onEdit,
}: {
  idea: Idea
  overview: IdeaOverview
  actions: IdeaActions
  drafts: Drafts
  onDraft: (key: string, text: string | undefined) => void
  /** Mexeu nesta: ela continua na mão, mesmo que outra passe a ser a sugerida. */
  onTouch: () => void
  /** Saiu da mão: virou outra coisa, foi descartada ou ficou para depois. */
  onLeave: () => void
  onEdit: () => void
}) {
  const id = useId()
  const box = useRef<HTMLElement>(null)
  const next = useRef<{ question: IdeaAnswer; text?: string } | null>(null)
  const [wanted, setWanted] = useState<IdeaAnswer | null>(null)
  const { spaces, stuck } = overview
  const space = spaces.get(idea.workspace_id)
  const planned = stageOf(idea) === 'planned'
  const active = wanted ?? QUESTIONS.find((question) => !answerOf(idea, question.id))?.id

  // Depois de responder, o cursor já está na próxima pergunta; depois da última, no que fazer com a ideia.
  // A resposta entra um instante depois do Enter: até lá, a pergunta de antes ainda está na tela.
  useEffect(() => {
    const wait = next.current
    if (!wait || (wait.text !== undefined && answerOf(idea, wait.question) !== wait.text)) return
    next.current = null
    const field = box.current?.querySelector('textarea')
    if (field && wait.text === undefined) field.setSelectionRange(field.value.length, field.value.length)
    ;(field ?? box.current?.querySelector<HTMLElement>('[data-become]'))?.focus({ preventScroll: true })
  })

  function answer(question: IdeaAnswer, text: string) {
    if (!text && !answerOf(idea, question)) return
    onDraft(`${idea.id} ${question}`, undefined)
    next.current = { question, text }
    setWanted(null)
    onTouch()
    actions.answer(idea, question, text)
  }
  const leave = (act: () => void) => () => {
    onLeave()
    act()
  }

  return (
    <article
      ref={box}
      aria-label="Ideia na mão"
      className={cn(
        'flex flex-col gap-3.5 rounded-[10px] p-3.5 pb-[18px] text-fg-1 print-open',
        planned && 'print-light',
      )}
    >
      <Developing idea={idea} space={space} />
      <div className="flex flex-col gap-3.5 px-2">
        <div className="flex flex-col gap-1 text-[13.5px] text-fg-2">
          <p className="m-0 flex items-center gap-2">
            <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-[3px]', space?.dot)} />
            <span className="min-w-0 truncate">
              {space?.name}, anotada {bornText(idea, overview)}
            </span>
          </p>
          <h2 className="m-0 font-display text-[23px] leading-[1.16] font-semibold tracking-[-0.03em] wrap-anywhere text-fg-1">
            {idea.title}
          </h2>
          {stuck.includes(idea) ? (
            <p className="m-0">
              <span className="font-semibold text-warning-fg">! Parada há {quietText(idea, overview)}.</span>{' '}
              Ainda vale a pena?
            </p>
          ) : planned ? (
            <p className="m-0">✓ Planejada. Já dá para começar.</p>
          ) : null}
          {idea.notes ? (
            <p className="m-0 max-h-40 overflow-y-auto wrap-anywhere whitespace-pre-line">{idea.notes}</p>
          ) : null}
        </div>
        <ol className="m-0 flex list-none flex-col border-t border-divider p-0 *:border-b *:border-divider">
          {QUESTIONS.map((question) => {
            const said = answerOf(idea, question.id)
            const key = `${idea.id} ${question.id}`
            return question.id === active ? (
              <Question
                key={question.id}
                id={`${id}${question.id}`}
                question={question}
                text={drafts[key] ?? said}
                onChange={(text) => onDraft(key, text)}
                onSave={(text) => answer(question.id, text)}
              />
            ) : (
              <li key={question.id}>
                <button
                  type="button"
                  onClick={() => {
                    next.current = { question: question.id }
                    setWanted(question.id)
                  }}
                  className={cn(
                    'grid min-h-12 w-full cursor-pointer grid-cols-[20px_minmax(0,1fr)] items-center gap-x-[11px] gap-y-0.5 rounded-[10px] border-0 bg-transparent px-0 py-2 text-left hover:bg-hover focus-visible:shadow-focus',
                    said ? 'text-[13px] text-fg-3' : 'text-[14.5px] font-medium text-fg-2',
                  )}
                >
                  <Mark done={Boolean(said)} />
                  <span>{question.text}</span>
                  {said ? (
                    <span className="col-start-2 text-[14.5px] leading-[1.4] font-medium wrap-anywhere text-fg-1">
                      {said}
                    </span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ol>
        <div className="grid grid-cols-2 gap-2.5">
          <Button
            data-become=""
            variant={planned ? 'primary' : 'outline'}
            className="px-2.5!"
            onClick={leave(() => actions.become(idea, 'project'))}
          >
            Virar projeto
          </Button>
          <Button variant="outline" className="px-2.5!" onClick={leave(() => actions.become(idea, 'task'))}>
            Virar tarefa
          </Button>
        </div>
        <p className="m-0 text-[13px] leading-[1.45] text-fg-2">{projectText(idea)}</p>
        <div className="-mx-2 -mt-1 -mb-2 flex flex-wrap justify-between">
          <button type="button" className={quietButton} onClick={leave(() => actions.later(idea))}>
            Deixar para depois
          </button>
          <button type="button" className={quietButton} onClick={onEdit}>
            Editar
          </button>
          <button type="button" className={quietButton} onClick={leave(() => actions.discard(idea))}>
            Descartar
          </button>
        </div>
      </div>
    </article>
  )
}

const Mark = ({ done, now }: { done?: boolean; now?: boolean }) => (
  <span
    aria-hidden="true"
    className={cn(
      'grid size-[18px] place-items-center rounded-full',
      done
        ? 'bg-print-mark text-on-print-mark'
        : now
          ? 'shadow-lume inset-ring-[1.6px] inset-ring-lume'
          : 'inset-ring-[1.6px] inset-ring-line-strong',
    )}
  >
    {done ? <IconCheck size={12} /> : null}
  </span>
)

function Question({
  id,
  question,
  text,
  onChange,
  onSave,
}: {
  id: string
  question: (typeof QUESTIONS)[number]
  text: string
  onChange: (text: string) => void
  onSave: (text: string) => void
}) {
  function submit(event: FormEvent) {
    event.preventDefault()
    onSave(text.replace(/\s+/g, ' ').trim())
  }
  return (
    <li className="flex flex-col gap-[9px] pt-3 pb-3.5">
      <label
        htmlFor={id}
        className="grid grid-cols-[20px_minmax(0,1fr)] items-center gap-x-[11px] font-display text-[16px] leading-tight font-semibold tracking-[-0.015em]"
      >
        <Mark now />
        {question.text}
      </label>
      <form noValidate onSubmit={submit} className="flex items-end gap-2">
        <textarea
          id={id}
          rows={1}
          maxLength={MAX_ANSWER}
          enterKeyHint="done"
          placeholder={question.example}
          aria-describedby={`${id}-vira`}
          value={text}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }}
          className={cn(
            fieldClass,
            'field-sizing-content max-h-[140px] min-h-12 min-w-0 flex-1 resize-none rounded-[18px]! px-4! py-3! text-[16px]! leading-[1.35]!',
          )}
        />
        <Button type="submit" variant="outline" className="size-12 p-0!" aria-label="Guardar a resposta">
          <IconArrowRight size={18} />
        </Button>
      </form>
      <p id={`${id}-vira`} className="m-0 pl-[31px] text-[13px] text-fg-3">
        {question.becomes}
      </p>
    </li>
  )
}

/** A foto grande. Quando uma resposta entra, a nova luz sobe por cima da foto de antes. */
function Developing({ idea, space }: { idea: Idea; space: Parameters<typeof Photo>[0]['space'] }) {
  const step = stepOf(idea)
  const [seen, setSeen] = useState({ step, before: step })
  if (seen.step !== step) setSeen({ step, before: seen.step })
  const full = 'absolute inset-0 size-full'
  return (
    <div className="relative aspect-[344/224] overflow-hidden rounded-[4px] bg-photo-blank">
      {seen.before === seen.step ? null : (
        <Photo idea={idea} space={space} size="big" step={seen.before} className={full} />
      )}
      <Photo
        key={seen.step}
        idea={idea}
        space={space}
        size="big"
        step={seen.step}
        className={cn(full, seen.before !== seen.step && 'animate-reveal')}
      />
    </div>
  )
}
