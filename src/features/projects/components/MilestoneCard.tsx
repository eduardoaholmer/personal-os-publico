import { type FormEvent, type ReactNode, useId, useState } from 'react'
import { Link } from 'react-router'

import { type Anchor, Button, fieldClass, IconCheck, Popover, SaveIndicator } from '@/components/ui'
import { cn } from '@/lib/cn'
import { addDays, localDateKey } from '@/lib/dates'

import { useMilestoneMutations, useMilestoneSaveState } from '../hooks'
import { type Clock, type ProjectView } from '../overview'
import { type Milestone } from '../types'
import { awayText, dateText, remainingText } from '../words'
import { DateBox, Dot, NameField, RemainingText } from './parts'

/** Um marco que existe ou um novo no projeto. */
export type MilestoneTarget = { view: ProjectView; milestone?: Milestone; dotClass?: string }

type Props = {
  target: MilestoneTarget | null
  anchor: Anchor
  clock: Clock
  /** Na lista, o cartão leva ao quadro já filtrado por ele. */
  linked?: boolean
  onClose: () => void
}

const capital = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)

/** O cartão do marco: ver o que falta, mudar a data, concluir. Também é onde se cria um. */
export function MilestoneCard({ target, anchor, clock, linked = false, onClose }: Props) {
  const { view, milestone, dotClass } = target ?? {}
  return (
    <Popover
      open={target !== null}
      onClose={onClose}
      anchor={anchor}
      beside
      quiet
      title={
        <span className="flex min-w-0 items-center gap-2">
          <Dot className={dotClass ?? 'bg-fg-3'} />
          <span className="truncate">{milestone || !view ? view?.project.name : 'Novo marco'}</span>
        </span>
      }
    >
      {view && milestone ? (
        <Existing
          key={milestone.id}
          view={view}
          milestone={milestone}
          clock={clock}
          linked={linked}
          onClose={onClose}
        />
      ) : view ? (
        <Fresh projectId={view.project.id} clock={clock} onClose={onClose} />
      ) : null}
    </Popover>
  )
}

function Existing({
  view,
  milestone,
  clock,
  linked,
  onClose,
}: {
  view: ProjectView
  milestone: Milestone
  clock: Clock
  linked: boolean
  onClose: () => void
}) {
  const { update, finish, reopen, remove } = useMilestoneMutations()
  const save = useMilestoneSaveState(milestone.id)
  const tasks = view.tasks.filter((t) => t.milestone_id === milestone.id)
  const open = tasks.filter((t) => !t.completed_at).length
  const patch = (changes: Parameters<typeof update.mutate>[0]['patch']) =>
    update.mutate({ id: milestone.id, patch: changes })
  /** Muda e fecha: o aviso com "Desfazer" fica à vista. */
  const leave = (change: () => void) => () => {
    onClose()
    change()
  }

  return (
    <>
      <NameField label="Nome do marco" value={milestone.name} onSave={(name) => patch({ name })} />
      <p className="m-0 -mt-1.5 text-[13.5px] text-fg-2">
        {milestone.completed_at ? (
          `Feito em ${dateText(localDateKey(new Date(milestone.completed_at), clock.timeZone), clock.today)}.`
        ) : (
          <>
            {milestone.due_on ? (
              milestone.due_on < clock.today ? (
                <span className="font-semibold text-danger-soft">
                  ! {capital(awayText(milestone.due_on, clock.today))}.
                </span>
              ) : (
                `${capital(awayText(milestone.due_on, clock.today))}.`
              )
            ) : (
              'Sem data.'
            )}{' '}
            <RemainingText left={remainingText(tasks, clock)} />
          </>
        )}
      </p>
      <DateBox label="Data" value={milestone.due_on} onSave={(due_on) => patch({ due_on })} />
      <div className="flex flex-wrap gap-2">
        {milestone.completed_at ? (
          <Button variant="glass" onClick={leave(() => reopen(milestone))}>
            Reabrir marco
          </Button>
        ) : (
          <Button onClick={leave(() => finish(milestone, open))}>
            <IconCheck size={16} />
            Concluir marco
          </Button>
        )}
        {linked ? (
          <Link
            to={`/projetos/${view.project.id}?marco=${milestone.id}`}
            className="inline-flex min-h-[46px] items-center rounded-full px-[18px] text-[14px] font-medium text-fg-1 no-underline glass hover:border-line-strong focus-visible:shadow-focus"
          >
            Ver no quadro
          </Link>
        ) : null}
      </div>
      <Foot>
        <SaveIndicator
          saving={save.saving}
          failed={Boolean(save.lastFailed)}
          onRetry={() => save.lastFailed && update.mutate(save.lastFailed)}
        />
        <button
          type="button"
          onClick={leave(() => remove(milestone))}
          className="-mr-2 ml-auto min-h-11 cursor-pointer rounded-item border-0 bg-transparent px-2 text-[13px] font-medium text-danger-fg hover:bg-hover focus-visible:shadow-focus"
        >
          Excluir <span className="sr-only">marco</span>
        </button>
      </Foot>
    </>
  )
}

const Foot = ({ children }: { children: ReactNode }) => (
  <div className="-mb-1.5 flex min-h-11 items-center gap-3 border-t border-divider pt-2 text-[13px]">
    {children}
  </div>
)

/** O que fica pronto e quando. Duas semanas é um palpite: a data se muda ali mesmo. */
function Fresh({ projectId, clock, onClose }: { projectId: string; clock: Clock; onClose: () => void }) {
  const { add } = useMilestoneMutations()
  const [name, setName] = useState('')
  const [day, setDay] = useState<string | null>(() => addDays(clock.today, 14))
  const [missing, setMissing] = useState(false)
  const id = useId()

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      setMissing(true)
      document.getElementById(id)?.focus()
      return
    }
    onClose()
    add(projectId, name.trim(), day)
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      <div>
        <label htmlFor={id} className="sr-only">
          Nome do marco
        </label>
        <input
          id={id}
          data-autofocus=""
          autoComplete="off"
          enterKeyHint="done"
          maxLength={120}
          value={name}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? `${id}-erro` : undefined}
          placeholder="O que fica pronto?"
          onChange={(event) => {
            setName(event.target.value)
            setMissing(false)
          }}
          className={cn(fieldClass, 'min-h-[50px] rounded-card! px-4! text-[16px]!')}
        />
        {missing ? (
          <p id={`${id}-erro`} className="m-0 pt-1.5 text-caption font-medium text-danger-fg">
            ! Dê um nome ao marco
          </p>
        ) : null}
      </div>
      <DateBox label="Data" value={day} onSave={setDay} />
      <Button type="submit" className="self-start">
        Criar marco
      </Button>
    </form>
  )
}
