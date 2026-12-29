import { type FormEvent, useEffect, useId, useRef, useState } from 'react'

import { Button, clearToasts, ErrorState, fieldClass, IconClose, Skeleton, useGlide } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useFocusKeeper } from '@/lib/useFocusKeeper'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { type Marked } from '../columns'
import {
  type Decision,
  decidedOnes,
  decisionsIn,
  limitText,
  MAX_OPTION,
  MAX_OPTIONS,
  MAX_QUESTION,
  MAX_REASON,
  openOnes,
  passedOver,
  untilText,
  whenText,
} from '../decisions'
import { type Clock } from '../overview'
import { type Milestone } from '../types'
import { useDecisionActions } from '../useDecisions'
import { count } from '../words'
import { DecisionCard } from './DecisionCard'
import { Branches, ForkGlyph, MiniFork } from './forks'
import { MilestoneName, TextLink } from './parts'

type Props = {
  projectId: string
  /** `null` enquanto carrega. */
  decisions: Decision[] | null
  failed: boolean
  onRetry: () => void
  milestones: Milestone[]
  marked: Marked
  clock: Clock
}

/** Uma decisão que acabou de ser aberta: nova, escolhida na lista ou reaberta com a escolha de antes. */
type Current = { id: string; pick?: string | null; fresh?: boolean }

const LOG_SHOWN = 8
const TITLE = '[data-decision-title]'

/** O que falta decidir, com as opções lado a lado, e o que já foi, com o porquê. */
export function Decisions({ projectId, decisions, failed, onRetry, milestones, marked, clock }: Props) {
  const actions = useDecisionActions()
  const phone = !useMediaQuery('(min-width: 768px)')
  const refocus = useFocusKeeper()
  const [current, setCurrent] = useState<Current | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const anchor = useRef<HTMLElement | null>(null)
  const log = useRef<HTMLUListElement>(null)

  const ids = new Set(milestones.map((m) => m.id))
  const names = new Map(milestones.map((m) => [m.id, m.name]))
  const shown = decisionsIn(decisions ?? [], marked, ids)
  const open = openOnes(shown)
  const decided = decidedOnes(shown)
  const main = open.find((d) => d.id === current?.id) ?? open[0]
  const chosen = milestones.find((m) => m.id === marked && !m.completed_at)
  useGlide(log, decided.map((d) => d.id).join(), { item: 'decided' })

  if (!decisions)
    return failed ? (
      <div className="px-5 py-8">
        <ErrorState
          title="Não deu para carregar as decisões"
          description="Confira a conexão e tente de novo."
          onRetry={onRetry}
        />
      </div>
    ) : (
      <div aria-busy="true" className="flex flex-col gap-5 px-[18px] py-6 md:px-[26px]">
        <span className="sr-only">Carregando as decisões</span>
        <Skeleton className="h-12 rounded-full!" />
        <Skeleton className="h-7 w-2/5" />
        <Skeleton className="h-[62px] rounded-card" />
        <Skeleton className="h-[62px] rounded-card" />
      </div>
    )

  const nameOf = (d: Decision) => (d.milestone_id ? names.get(d.milestone_id) : undefined)
  const editTarget = (decisions ?? []).find((d) => d.id === editing)

  return (
    <>
      <NewDecision
        onAdd={(question) => {
          const id = actions.ask(projectId, question, chosen?.id ?? null)
          setCurrent({ id, fresh: true })
        }}
      />
      {main ? (
        <OpenDecision
          key={main.id}
          decision={main}
          milestone={nameOf(main)}
          clock={clock}
          phone={phone}
          start={current?.id === main.id ? current : null}
          onAddOption={(text) => actions.addOption(main, text)}
          onDropOption={(option) => actions.dropOption(main, option)}
          onDecide={(option, reason) => {
            refocus(`${TITLE}, [data-new-decision]`)
            setCurrent(null)
            actions.decide(main, option, reason)
          }}
          onEdit={(from) => {
            clearToasts()
            anchor.current = from
            setEditing(main.id)
          }}
          onRemove={() => {
            refocus(`${TITLE}, [data-new-decision]`)
            actions.remove(main)
          }}
        />
      ) : null}
      {open
        .filter((d) => d !== main)
        .map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => {
              refocus(TITLE)
              setCurrent({ id: d.id })
            }}
            className="flex min-h-16 w-full cursor-pointer flex-wrap items-center gap-x-3.5 border-0 border-t border-solid border-divider bg-transparent px-[18px] py-2 text-left text-[14.5px] text-fg-1 hover:bg-hover focus-visible:shadow-none focus-visible:inset-ring-2 focus-visible:inset-ring-accent md:flex-nowrap md:px-[26px]"
          >
            <ForkGlyph open />
            <b className="min-w-0 flex-1 font-semibold wrap-anywhere">{d.question}</b>{' '}
            <span className="text-[13px] text-fg-3 max-md:w-full max-md:pl-[34px] md:whitespace-nowrap">
              {d.options.length ? count(d.options.length, 'opção', 'opções') : 'Sem opções ainda'}
              <Until due={d.due_on} today={clock.today} />
            </span>
          </button>
        ))}

      {decided.length ? (
        <section
          aria-label="Decididas"
          className="border-t border-divider px-[18px] pt-[18px] pb-2 md:px-[26px] md:pt-5 md:pb-3"
        >
          <h3 className="m-0 mb-1 flex items-baseline gap-[9px] font-display text-[15.5px] font-semibold tracking-[-0.015em]">
            Decididas{' '}
            <span className="font-sans text-[13px] font-medium tracking-normal text-fg-3 tabular">
              {decided.length}
            </span>
          </h3>
          <ul ref={log} className="m-0 list-none p-0">
            {(all ? decided : decided.slice(0, LOG_SHOWN)).map((d) => (
              <Decided
                key={d.id}
                decision={d}
                milestone={nameOf(d)}
                clock={clock}
                phone={phone}
                onReview={() => {
                  refocus(TITLE)
                  setCurrent({ id: d.id, pick: d.choice })
                  actions.reopen(d)
                }}
              />
            ))}
          </ul>
          {!all && decided.length > LOG_SHOWN ? (
            <TextLink onClick={() => setAll(true)}>
              Ver mais {decided.length - LOG_SHOWN}
              <span className="sr-only"> decisões</span>
            </TextLink>
          ) : null}
        </section>
      ) : null}

      {shown.length ? null : <NoDecisions filtered={marked !== 'all'} />}

      <DecisionCard
        decision={editTarget}
        milestones={milestones}
        anchor={anchor}
        onEdit={(patch) => editTarget && actions.edit(editTarget, patch)}
        onClose={() => setEditing(null)}
      />
    </>
  )
}

function Until({ due, today }: { due: string | null; today: string }) {
  const limit = limitText(due, today)
  if (!limit || !due) return null
  return (
    <>
      {' '}
      ·{' '}
      {limit.late ? (
        <span className="font-semibold text-danger-soft">
          ! era para {limit.text.replace(/^! Era para /, '')}
        </span>
      ) : (
        `até ${untilText(due, today)}`
      )}
    </>
  )
}

function NewDecision({ onAdd }: { onAdd: (question: string) => void }) {
  const [text, setText] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    const question = text.trim().replace(/\s+/g, ' ')
    if (!question) return
    setText('')
    onAdd(question)
  }
  return (
    <form noValidate onSubmit={submit} className="flex gap-2.5 px-3.5 py-3.5 md:px-[22px] md:py-4">
      <input
        data-new-decision=""
        aria-label="Nova decisão"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={MAX_QUESTION}
        placeholder="O que precisa ser decidido?"
        value={text}
        onChange={(event) => setText(event.target.value)}
        className={cn(
          fieldClass,
          'min-h-12 min-w-0 flex-1 rounded-full! px-5! text-[15px]! max-md:text-[16px]!',
        )}
      />
      {text.trim() ? (
        <Button type="submit" variant="glass" className="min-h-12!">
          Criar
        </Button>
      ) : null}
    </form>
  )
}

const GAP = 10

/** A pergunta de um lado, um ramo por opção do outro. Escolher acende o caminho; decidir é outro toque. */
function OpenDecision({
  decision,
  milestone,
  clock,
  phone,
  start,
  onAddOption,
  onDropOption,
  onDecide,
  onEdit,
  onRemove,
}: {
  decision: Decision
  milestone?: string
  clock: Clock
  phone: boolean
  start: Current | null
  onAddOption: (text: string) => boolean
  onDropOption: (option: string) => void
  onDecide: (option: string, reason: string) => void
  onEdit: (from: HTMLElement) => void
  onRemove: () => void
}) {
  const { question, options } = decision
  const id = useId()
  const [pick, setPick] = useState(start?.pick ?? null)
  const [reason, setReason] = useState(decision.reason)
  const [text, setText] = useState('')
  const [repeated, setRepeated] = useState(false)
  const optionField = useRef<HTMLInputElement>(null)
  const fresh = start?.fresh
  // Pergunta nova: o próximo passo é escrever a primeira opção.
  useEffect(() => {
    if (fresh) optionField.current?.focus()
  }, [fresh])
  const picked = pick === null ? -1 : options.indexOf(pick)
  const chosen = picked < 0 ? null : (options[picked] as string)
  const canAdd = options.length < MAX_OPTIONS
  const size = phone ? 58 : 62
  const limit = limitText(decision.due_on, clock.today)

  function add(event: FormEvent) {
    event.preventDefault()
    if (!text.trim()) return
    const added = onAddOption(text)
    setRepeated(!added)
    if (added) setText('')
  }

  return (
    <section
      aria-labelledby={`${id}-pergunta`}
      className="grid grid-cols-[30px_minmax(0,1fr)] items-center border-t border-divider px-[18px] py-5 fork-wash md:grid-cols-[minmax(0,1fr)_72px_minmax(0,1.2fr)] md:px-[26px] md:pt-[30px] md:pb-7 min-[73.75rem]:grid-cols-[minmax(0,1fr)_118px_minmax(0,1.2fr)]"
    >
      <div className="max-md:col-span-2 max-md:mb-3.5">
        <h3
          id={`${id}-pergunta`}
          data-decision-title=""
          tabIndex={-1}
          className="m-0 font-display text-[21px] leading-[1.18] font-semibold tracking-[-0.03em] text-balance wrap-anywhere focus-visible:shadow-none md:text-[26px]"
        >
          {question}
        </h3>
        {limit || milestone ? (
          <p className="m-0 mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px] text-fg-2">
            {limit ? (
              <span className={cn('font-semibold', limit.late ? 'text-danger-soft' : 'text-violet-soft')}>
                {limit.text}
              </span>
            ) : null}
            {milestone ? <MilestoneName>{milestone}</MilestoneName> : null}
          </p>
        ) : null}
        <div className="mt-1.5 -mb-3 flex flex-wrap gap-x-5">
          <TextLink
            aria-haspopup="dialog"
            className="mx-0! -ml-2! text-[13px]! text-fg-2!"
            onClick={(event) => onEdit(event.currentTarget)}
          >
            {decision.due_on || milestone ? 'Editar' : 'Pôr prazo'}
          </TextLink>
          <TextLink className="mx-0! text-[13px]! text-fg-2!" onClick={onRemove}>
            Não precisa mais
          </TextLink>
        </div>
      </div>

      <Branches
        rows={options.length + (canAdd ? 1 : 0)}
        picked={picked < 0 ? null : picked}
        size={size}
        gap={GAP}
        phone={phone}
      />
      <ul aria-label="Opções" className="m-0 flex list-none flex-col p-0" style={{ gap: GAP }}>
        {options.map((option) => (
          <li key={option} className="relative" style={{ height: size }}>
            <button
              type="button"
              aria-pressed={option === chosen}
              onClick={() => setPick(option === chosen ? null : option)}
              className={cn(
                'flex size-full cursor-pointer items-center gap-3 rounded-[18px] border-0 px-4 text-left leading-tight font-semibold text-fg-1 transition-[background-color,opacity] duration-(--dur-hover) focus-visible:shadow-focus md:gap-3.5 md:px-5',
                option.length > 40 ? 'text-[13.5px]' : 'text-[15px] md:text-[15.5px]',
                option === chosen
                  ? 'option-on'
                  : 'bg-option inset-ring inset-ring-line-strong hover:bg-option-hover',
                chosen === null ? 'pr-12!' : option !== chosen && 'opacity-75',
              )}
            >
              <i
                aria-hidden="true"
                className={cn(
                  'size-[18px] shrink-0 rounded-full',
                  option === chosen
                    ? 'inset-ring-[5.5px] inset-ring-blue-soft'
                    : 'inset-ring-[1.8px] inset-ring-white/50',
                )}
              />
              <span className="line-clamp-3 wrap-anywhere">{option}</span>
            </button>
            {chosen === null ? (
              <button
                type="button"
                aria-label={`Tirar a opção ${option}`}
                onClick={() => onDropOption(option)}
                className="absolute inset-y-0 right-1.5 my-auto grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-fg-3 hover:bg-hover hover:text-fg-1 focus-visible:shadow-focus"
              >
                <IconClose size={14} />
              </button>
            ) : null}
          </li>
        ))}
        {canAdd ? (
          <li style={{ height: size }}>
            <form noValidate onSubmit={add} className="h-full">
              <input
                aria-label="Nova opção"
                autoComplete="off"
                enterKeyHint="done"
                ref={optionField}
                maxLength={MAX_OPTION}
                placeholder={options.length ? 'Outra opção' : 'Primeira opção'}
                value={text}
                aria-invalid={repeated || undefined}
                aria-describedby={repeated ? `${id}-repetida` : undefined}
                onChange={(event) => {
                  setText(event.target.value)
                  setRepeated(false)
                }}
                className="size-full rounded-[18px] border-[1.5px] border-dashed border-[var(--blank-line)] bg-transparent px-5 text-[15px] text-fg-1 outline-none placeholder:text-fg-3 focus:border-lume-line focus-visible:shadow-focus max-md:text-[16px]"
              />
            </form>
          </li>
        ) : null}
      </ul>
      {repeated ? (
        <p
          id={`${id}-repetida`}
          role="alert"
          className="col-start-2 m-0 pt-2 pl-1 text-caption font-medium text-danger-fg md:col-start-3"
        >
          ! Essa opção já está na lista
        </p>
      ) : null}
      {chosen === null ? null : (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            onDecide(chosen, reason)
          }}
          className="col-span-2 mt-3.5 flex gap-2.5 max-md:flex-col md:col-span-1 md:col-start-3"
        >
          <input
            aria-label="Por quê? Opcional"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={MAX_REASON}
            placeholder="Por quê? Opcional"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className={cn(
              fieldClass,
              'min-w-0 flex-1 rounded-full! px-[18px]! text-[15px]! max-md:flex-none max-md:text-[16px]!',
            )}
          />
          <Button type="submit">Decidir</Button>
        </form>
      )}
    </section>
  )
}

function Decided({
  decision,
  milestone,
  clock,
  phone,
  onReview,
}: {
  decision: Decision
  milestone?: string
  clock: Clock
  phone: boolean
  onReview: () => void
}) {
  const { question, options, choice, reason, decided_at } = decision
  const others = passedOver(decision)
  return (
    <li
      data-decided={decision.id}
      className="grid grid-cols-[36px_minmax(0,1fr)] items-start gap-x-3.5 gap-y-1 py-[18px] not-first:border-t not-first:border-divider md:grid-cols-[72px_minmax(0,1fr)_auto] md:gap-5 min-[62.5rem]:items-center"
    >
      <MiniFork options={options} choice={choice} phone={phone} />
      <div className="min-w-0 wrap-anywhere">
        <p className="m-0 text-[13.5px] text-fg-3">{question}</p>
        <p className="m-0 mt-0.5 mb-1 font-display text-[16.5px] leading-snug font-semibold tracking-[-0.02em] md:text-[17.5px]">
          {choice}
        </p>
        {reason ? <p className="m-0 max-w-[64ch] text-[14.5px] text-fg-2">{reason}</p> : null}
        {others.length ? (
          <p className="m-0 mt-[3px] text-[13px] text-fg-3">Em vez de: {others.join(', ')}</p>
        ) : null}
      </div>
      <div className="col-start-2 flex min-w-0 items-center gap-3.5 text-[13px] text-fg-3 md:col-start-3 md:flex-col md:items-end md:gap-[3px] md:text-right">
        <span className="shrink-0 tabular">{decided_at ? whenText(decided_at, clock) : ''}</span>
        {milestone ? <MilestoneName short>{milestone}</MilestoneName> : null}
        <TextLink className="mr-0! ml-auto! md:-mr-2! md:-mb-2" onClick={onReview}>
          Rever<span className="sr-only">: {question}</span>
        </TextLink>
      </div>
    </li>
  )
}

const NoDecisions = ({ filtered }: { filtered: boolean }) => (
  <div className="flex flex-col items-center gap-3 px-5 pt-6 pb-11 text-center md:px-6 md:pt-10 md:pb-[60px]">
    <svg
      aria-hidden="true"
      viewBox="0 0 220 84"
      fill="none"
      strokeLinecap="round"
      className="mb-1 h-[84px] w-[220px]"
    >
      <path d="M20 42h50c30 0 30-26 66-26h50" strokeWidth="4" style={{ stroke: 'var(--agenda-bar)' }} />
      <path d="M70 42c30 0 30 26 62 26h20" strokeWidth="2.5" style={{ stroke: 'var(--branch-off)' }} />
      <circle cx="190" cy="16" r="6" style={{ fill: 'var(--led-cool)' }} />
      <circle cx="156" cy="68" r="3" style={{ fill: 'var(--branch-off)' }} />
    </svg>
    <p className="m-0 font-display text-[19px] leading-tight font-semibold tracking-[-0.02em]">
      {filtered ? 'Nenhuma decisão aqui' : 'Nenhuma decisão ainda'}
    </p>
    <p className="m-0 max-w-[44ch] text-[14.5px] text-fg-2">
      Escreva a dúvida acima e as opções. Depois fica guardado o que você escolheu e o porquê.
    </p>
  </div>
)
