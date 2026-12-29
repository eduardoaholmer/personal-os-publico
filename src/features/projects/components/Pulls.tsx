import { type RefObject, useRef, useState } from 'react'

import { Button, ButtonLink, clearToasts, Popover, Select } from '@/components/ui'
import { type Task } from '@/features/tasks'
import { cn } from '@/lib/cn'
import { useFocusKeeper } from '@/lib/useFocusKeeper'
import { useMediaQuery } from '@/lib/useMediaQuery'

import {
  type Check,
  inLine,
  openedText,
  type Pull,
  type PullLook,
  pullUrl,
  questionOf,
  type Repo,
  shelve,
} from '../code'
import { type Clock } from '../overview'
import { usePullTasks } from '../usePullTasks'
import { count } from '../words'
import { Cassette } from './Cassette'

type Entry = { pull: Pull; look: PullLook }

const TONE: Partial<Record<PullLook['kind'], string>> = {
  ready: 'text-success-soft',
  idle: 'text-warning-fg',
  failed: 'text-danger-soft',
}

/** Os PRs abertos: os da frente como cassetes, o resto em pé, só com a lombada. */
export function Pulls({ repo, tasks, clock }: { repo: Repo; tasks: Task[]; clock: Clock }) {
  const roomy = useMediaQuery('(min-width: 48rem)')
  const refocus = useFocusKeeper()
  const { link, finish, notYet } = usePullTasks(tasks, clock.timeZone)
  const [opened, setOpened] = useState<number | null>(null)
  const anchor = useRef<HTMLElement | null>(null)
  const line = inLine(repo.pulls, clock)
  const { front, rest } = shelve(line, roomy ? 2 : 1)
  const question = questionOf(repo, tasks, clock)
  const taskOf = (number: number) => tasks.find((one) => one.pull_number === number)

  const open = (number: number, from: HTMLElement) => {
    clearToasts()
    anchor.current = from
    setOpened(number)
  }
  const answer = (act: (task: Task) => void, task: Task) => {
    // A pergunta some com a resposta: quem usa teclado segue no que vem depois dela.
    refocus('[data-pull]')
    act(task)
  }

  const spines = rest.length ? (
    <ul className="m-0 flex list-none flex-col gap-[7px] p-0">
      {rest.map((entry) => (
        <Spine key={entry.pull.number} {...entry} onOpen={open} />
      ))}
    </ul>
  ) : null
  const alone = front.length === 1 && spines !== null

  return (
    <section
      aria-labelledby="prs-abertos"
      className="flex min-w-0 flex-col gap-4 p-[18px] md:px-7 md:pt-[22px] md:pb-6"
    >
      <div className="flex items-baseline gap-2">
        <h3 id="prs-abertos" className="m-0 font-display text-widget">
          Esperando para entrar
        </h3>
        {line.length ? (
          <span className="text-[13px] text-fg-3 tabular">{count(line.length, 'PR', 'PRs')}</span>
        ) : null}
      </div>
      {question ? (
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-[18px] bg-code-tint py-2.5 pr-2.5 pl-[18px] text-[14px] text-fg-2 inset-ring inset-ring-code-tint-line">
          <p role="status" className="m-0 min-w-0 flex-[1_1_230px]">
            {question.words}{' '}
            <strong className="font-semibold wrap-anywhere text-fg-1">{question.task.title}</strong> está
            pronta?
          </p>
          <Button size="sm" onClick={() => answer(finish, question.task)}>
            Concluir
          </Button>
          <Button size="sm" variant="glass" onClick={() => answer(notYet, question.task)}>
            Ainda não
          </Button>
        </div>
      ) : null}
      {line.length ? (
        <div
          className={cn(
            'grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5',
            alone && 'items-start md:grid-cols-[minmax(0,332px)_minmax(0,1fr)]',
          )}
        >
          {front.length ? (
            <div className={cn('grid gap-5', !alone && 'md:grid-cols-2')}>
              {front.map((entry) => (
                <Tape
                  key={entry.pull.number}
                  {...entry}
                  task={taskOf(entry.pull.number)}
                  clock={clock}
                  onOpen={open}
                />
              ))}
            </div>
          ) : null}
          {spines}
        </div>
      ) : (
        <p className="m-0 text-[14.5px] text-fg-2">Nenhum PR aberto.</p>
      )}
      <PullCard
        entry={line.find((one) => one.pull.number === opened)}
        repo={repo}
        tasks={tasks}
        clock={clock}
        anchor={anchor}
        onLink={link}
        onClose={() => setOpened(null)}
      />
    </section>
  )
}

type Openable = Entry & { onOpen: (number: number, from: HTMLElement) => void }

function Tape({ pull, look, task, clock, onOpen }: Openable & { task: Task | undefined; clock: Clock }) {
  return (
    <button
      type="button"
      data-pull={pull.number}
      onClick={(event) => onOpen(pull.number, event.currentTarget)}
      className="group flex min-w-0 cursor-pointer flex-col gap-[11px] rounded-[18px] border-0 bg-transparent p-0 text-left focus-visible:shadow-focus"
    >
      <span className="block w-full transition-transform duration-(--dur-control) ease-glass group-hover:-translate-y-[3px]">
        <Cassette number={pull.number} title={pull.title} look={look} />
      </span>
      <span className="block max-w-full px-1 text-[13.5px] leading-[1.45] text-fg-2 *:block">
        <strong className={cn('text-[14.5px] font-semibold', TONE[look.kind] ?? 'text-fg-1')}>
          {look.text}
        </strong>
        <span>{look.kind === 'idle' && look.total ? 'Os testes passaram' : openedText(pull, clock)}</span>
        {task ? <span className="wrap-anywhere">Tarefa: {task.title}</span> : null}
      </span>
    </button>
  )
}

function Spine({ pull, look, onOpen }: Openable) {
  return (
    <li>
      <button
        type="button"
        data-pull={pull.number}
        onClick={(event) => onOpen(pull.number, event.currentTarget)}
        className="grid min-h-[60px] w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)] content-center items-baseline gap-x-2.5 gap-y-px rounded-[10px] border-0 py-[9px] pr-4 pl-6 text-left text-[14px] text-fg-1 spine hover:brightness-[1.14] focus-visible:shadow-focus md:flex md:min-h-[50px] md:items-center md:gap-3 md:py-0"
      >
        <span className="text-[13px] text-fg-3 tabular">
          <span className="sr-only">PR</span> {pull.number}
        </span>{' '}
        <b className="min-w-0 font-medium wrap-anywhere md:truncate">{pull.title}</b>{' '}
        <span
          className={cn(
            'text-[13px] tabular max-md:col-start-2 md:ml-auto md:shrink-0',
            TONE[look.kind] ?? 'text-fg-2',
          )}
        >
          {look.text}
        </span>
      </button>
    </li>
  )
}

const RESULT: Record<Check['state'], [sign: string, word: string, tone: string]> = {
  ok: ['✓', 'Passou', 'text-success-soft'],
  fail: ['!', 'Falhou', 'text-danger-soft'],
  run: ['○', 'Rodando', 'text-blue-soft'],
}

/** O PR de perto: os testes, a tarefa ligada e o caminho para o GitHub, onde ele é aceito. */
function PullCard({
  entry,
  repo,
  tasks,
  clock,
  anchor,
  onLink,
  onClose,
}: {
  entry: Entry | undefined
  repo: Repo
  tasks: Task[]
  clock: Clock
  anchor: RefObject<HTMLElement | null>
  onLink: (number: number, taskId: string | null) => void
  onClose: () => void
}) {
  const { pull } = entry ?? {}
  const linked = tasks.find((one) => pull && one.pull_number === pull.number)
  const choices = tasks.filter((one) => !one.completed_at || one === linked)
  return (
    <Popover
      open={pull !== undefined}
      onClose={onClose}
      anchor={anchor}
      beside
      quiet
      title={pull ? `PR ${pull.number} · ${openedText(pull, clock).toLocaleLowerCase('pt-BR')}` : ''}
    >
      {pull ? (
        <>
          <div>
            <p className="m-0 font-display text-[21px] leading-tight font-semibold tracking-[-0.02em] wrap-anywhere">
              {pull.title}
            </p>
            <p className="m-0 mt-1 text-[13px] text-fg-3 tabular">
              {count(pull.commits, 'commit', 'commits')} em {count(pull.files, 'arquivo', 'arquivos')}.
              {pull.draft ? ' Ainda é rascunho.' : ''}
              {pull.conflict ? (
                <span className="text-danger-soft">
                  {' '}
                  ! Mexe em linhas que já mudaram no {repo.branch ?? 'ramo principal'}.
                </span>
              ) : null}
            </p>
          </div>
          {pull.checks.length ? (
            <ul aria-label="Testes" className="m-0 flex list-none flex-col p-0">
              {pull.checks.map(({ name, state }) => {
                const [sign, word, tone] = RESULT[state]
                return (
                  <li
                    key={name}
                    className="flex min-h-10 items-center gap-3 border-t border-divider text-[14px] first:border-0"
                  >
                    <span aria-hidden="true" className={cn('w-[18px] shrink-0 text-center font-bold', tone)}>
                      {sign}
                    </span>
                    <span className="min-w-0 wrap-anywhere">{name}</span>{' '}
                    <span
                      className={cn(
                        'ml-auto shrink-0 text-[13px]',
                        state === 'fail' ? 'text-danger-soft' : 'text-fg-3',
                      )}
                    >
                      {word}
                    </span>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="m-0 text-[14px] text-fg-2">Este repositório não roda testes nos PRs.</p>
          )}
          <Select
            label="Tarefa ligada"
            hint="Quando o PR for ao ar, o app pergunta se ela está pronta."
            value={linked?.id ?? ''}
            onChange={(event) => onLink(pull.number, event.target.value || null)}
            className="border-t border-divider pt-3"
          >
            <option value="">Nenhuma</option>
            {choices.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title}
                {task.pull_number && task !== linked ? ` (hoje no PR ${task.pull_number})` : ''}
              </option>
            ))}
          </Select>
          <ButtonLink href={pullUrl(repo, pull.number)}>
            Abrir no GitHub<span aria-hidden="true">↗</span>
          </ButtonLink>
        </>
      ) : null}
    </Popover>
  )
}
